// Benchmark baseline, not a product feature: the same search as src/retrieval/run.js with no Teamwork
// Graph, written the way a Jira admin would with REST alone. Pure: the caller passes the three calls.
//   d.searchJql(body)    POST /rest/api/3/search/jql            -> { ok, status, json: { issues, nextPageToken } }
//   d.remoteLinks(key)   GET  /rest/api/3/issue/{key}/remotelink -> { ok, status, json: [ { object: { url }, globalId, relationship } ] }
//   d.getPages(ids)      GET  /wiki/api/v2/pages/{id}            -> { ok, status, json: page }            (one id, the default)
//                        GET  /wiki/api/v2/pages?id=..           -> { ok, status, json: { results } }     (d.pageBatch ids)
// One JQL search per custodian (100 items a page), one remote-link call per work item (Jira has no
// bulk remote-link read), then a fetch of every linked page as the caller so permissions apply.
// A remote link's title and URL are never copied into the output: for a page the caller cannot open
// they carry the restricted page's title (same rule as src/retrieval/candidates.js).
import { pageIdFromUrl } from '../../src/retrieval/candidates.js';

const day = t => (t || '').slice(0, 10);
const chunks = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));
const safe = p => Promise.resolve(p).catch(() => ({ ok: false, status: 0 }));
const failure = r => (r.status ? `HTTP ${r.status}` : 'no response');

async function pool(jobs, n) {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < jobs.length) await jobs[next++](); }));
}

// Jira's automatic "mentioned in" link carries the page id in its globalId when the URL is a tiny link.
export function linkedPageId(link) {
  return pageIdFromUrl(link?.object?.url) || String(link?.globalId || '').match(/pageId=(\d+)/)?.[1] || null;
}

// Calls the graph run made: one per page of each traversal query (a failed query still cost one),
// plus one pageByAri per hydrated page. Takes run.queries from src/retrieval/run.js.
export const graphCalls = queries =>
  queries.reduce((n, q) => n + (q.opName === 'pageByAri' ? q.params?.pages || 0 : Math.max(1, q.pages || 0)), 0);

export async function runRestChain(scope, d) {
  const t0 = d.now();
  const calls = { jql: 0, remotelink: 0, pages: 0 };
  const notSearched = [];

  // Step 1. Work items each custodian is assigned or reported.
  const items = new Map(); // key -> { summary, tags: [{ custodian, relation }] }
  await pool(scope.custodians.map(c => async () => {
    let nextPageToken;
    do {
      calls.jql++;
      const r = await safe(d.searchJql({
        jql: `assignee = "${c.accountId}" OR reporter = "${c.accountId}"`,
        fields: ['summary', 'assignee', 'reporter'], maxResults: 100, nextPageToken,
      }));
      if (!r.ok) { notSearched.push({ query: 'jql', custodian: c.name, errors: [failure(r)] }); return; }
      for (const i of r.json.issues || []) {
        const item = items.get(i.key) || { summary: i.fields?.summary ?? null, tags: [] };
        if (i.fields?.assignee?.accountId === c.accountId) item.tags.push({ custodian: c.name, relation: 'assigned' });
        if (i.fields?.reporter?.accountId === c.accountId) item.tags.push({ custodian: c.name, relation: 'reported' });
        items.set(i.key, item);
      }
      nextPageToken = r.json.nextPageToken;
    } while (nextPageToken);
  }), d.concurrency);

  // Step 2. Remote links on each work item, one call each.
  const linked = new Map(); // work item key -> Set(pageId)
  const links = { explicit: 0, mentionedIn: 0 };
  let unresolvedLinks = 0;
  await pool([...items.keys()].map(key => async () => {
    calls.remotelink++;
    const r = await safe(d.remoteLinks(key));
    if (!r.ok) { notSearched.push({ query: 'remotelink', workItemKey: key, errors: [failure(r)] }); return; }
    for (const link of Array.isArray(r.json) ? r.json : []) {
      const id = linkedPageId(link);
      if (!id) { unresolvedLinks++; continue; }
      links[/mentioned/i.test(link.relationship || '') ? 'mentionedIn' : 'explicit']++;
      if (!linked.has(key)) linked.set(key, new Set());
      linked.get(key).add(id);
    }
  }), d.concurrency);

  // Step 3. Fetch every linked page as the caller. A page that does not come back is one the caller
  // cannot open. A fetch that fails outright is not searched, which is a different statement.
  const pageIds = [...new Set([...linked.values()].flatMap(s => [...s]))];
  const fetched = new Map(), failed = new Set();
  await pool(chunks(pageIds, d.pageBatch || 1).map(ids => async () => {
    calls.pages++;
    const r = await safe(d.getPages(ids));
    const gone = !r.ok && ids.length === 1 && (r.status === 403 || r.status === 404);
    if (!r.ok && !gone) { ids.forEach(id => failed.add(id)); notSearched.push({ query: 'pages', count: ids.length, errors: [failure(r)] }); return; }
    for (const p of gone ? [] : r.json.results || [r.json]) fetched.set(String(p.id), p);
  }), d.concurrency);

  const byPage = new Map(), unreadable = [];
  for (const [key, ids] of linked) {
    let count = 0;
    for (const id of ids) {
      const p = fetched.get(id);
      if (!p) { if (!failed.has(id)) count++; continue; }
      if (!byPage.has(id)) byPage.set(id, { pageId: id, title: p.title, webUrl: `${p._links?.base || ''}${p._links?.webui || ''}`, lastUpdatedAt: p.version?.createdAt, paths: [] });
      const item = items.get(key);
      // The work item summary is kept so the candidate has the same shape as the graph run's.
      for (const tag of item.tags) byPage.get(id).paths.push({ ...tag, workItemKey: key, workItemSummary: item.summary, via: 'remote_link' });
    }
    if (count) unreadable.push({ workItemKey: key, count });
  }

  const all = [...byPage.values()];
  const candidates = all.filter(c => day(c.lastUpdatedAt) >= scope.from && day(c.lastUpdatedAt) <= scope.to);
  return {
    candidates,
    run: {
      ms: d.now() - t0,
      calls: { ...calls, total: calls.jql + calls.remotelink + calls.pages },
      links,
      coverage: { workItems: items.size, unreadable, unresolvedLinks, outOfWindow: all.length - candidates.length, notSearched },
    },
  };
}
