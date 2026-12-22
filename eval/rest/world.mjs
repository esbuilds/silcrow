// A fake Jira and Confluence REST world built from the seeded corpus, for the offline model of the
// REST chain (eval/rest/chain.mjs). It answers the three calls the chain makes, with the response
// shapes of the live endpoints, and records every call.
// The assumption that matters is autoMentionedIn: a page whose body smart-links a work item makes
// Jira add its own "mentioned in" remote link on that work item. The spike saw those links through
// the graph; whether GET /issue/{key}/remotelink returns them is for the live run to show.

const BASE = 'https://ashford.example';

export function restWorld(corpus, opts = {}) {
  const { autoMentionedIn = true, unreadable = [], failRemoteLinks = [], jqlPageSize = 100, updated = {}, delayMs = 0 } = opts;
  const names = [...new Set([...corpus.custodians, ...corpus.workItems.flatMap(w => [w.assignee, w.reporter])])];
  const users = Object.fromEntries(names.map((n, i) => [n, `acct-${i + 1}`]));
  const keyOf = Object.fromEntries(corpus.workItems.map((w, i) => [w.ref, `PWIT-${i + 1}`]));
  const idOf = Object.fromEntries(corpus.pages.map((p, i) => [p.ref, String(1001 + i)]));
  const refOf = Object.fromEntries(Object.entries(idOf).map(([ref, id]) => [id, ref]));
  const urlOf = Object.fromEntries(corpus.pages.map(p => [p.ref, `${BASE}/wiki/spaces/PW/pages/${idOf[p.ref]}/${encodeURIComponent(p.title)}`]));
  const hidden = new Set(unreadable), failing = new Set(failRemoteLinks);

  const calls = []; let inFlight = 0, maxInFlight = 0;
  const call = async (entry, answer) => {
    calls.push(entry);
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise(r => setTimeout(r, delayMs));
    inFlight--;
    return answer();
  };

  const searchJql = body => call({ kind: 'jql', jql: body.jql, nextPageToken: body.nextPageToken }, () => {
    const id = body.jql.match(/assignee = "([^"]+)"/)[1];
    const all = corpus.workItems.filter(w => users[w.assignee] === id || users[w.reporter] === id);
    const from = Number(body.nextPageToken || 0), size = Math.min(body.maxResults, jqlPageSize);
    const issues = all.slice(from, from + size).map(w => ({
      key: keyOf[w.ref],
      fields: { summary: w.summary, assignee: { accountId: users[w.assignee] }, reporter: { accountId: users[w.reporter] } },
    }));
    return { ok: true, status: 200, json: { issues, ...(from + size < all.length ? { nextPageToken: String(from + size) } : {}) } };
  });

  const remoteLinks = key => call({ kind: 'remotelink', key }, () => {
    if (failing.has(key)) return { ok: false, status: 429, json: {} };
    const ref = Object.keys(keyOf).find(r => keyOf[r] === key);
    const json = corpus.pages.flatMap(p => [
      ...(p.remoteLinkFrom.includes(ref) ? [{ object: { url: urlOf[p.ref], title: p.title } }] : []),
      ...(autoMentionedIn && p.linksFrom.includes(ref) ? [{
        globalId: `appId=fake&pageId=${idOf[p.ref]}`, relationship: 'mentioned in',
        object: { url: `${BASE}/wiki/pages/viewpage.action?pageId=${idOf[p.ref]}`, title: p.title },
      }] : []),
    ]);
    return { ok: true, status: 200, json };
  });

  const pageOf = id => {
    const p = corpus.pages.find(x => idOf[x.ref] === id);
    return { id, title: p.title, version: { createdAt: updated[p.ref] || '2026-11-14T12:00:00Z' }, _links: { webui: `/spaces/PW/pages/${id}`, base: `${BASE}/wiki` } };
  };
  const getPages = ids => call({ kind: 'pages', ids }, () => {
    const readable = ids.filter(id => refOf[id] && !hidden.has(refOf[id]));
    if (ids.length === 1) return readable.length ? { ok: true, status: 200, json: pageOf(ids[0]) } : { ok: false, status: 404, json: {} };
    return { ok: true, status: 200, json: { results: readable.map(pageOf) } };
  });

  const scopeOf = label => ({ ...label.scope, custodians: label.scope.custodians.map(name => ({ name, accountId: users[name] })) });
  return { searchJql, remoteLinks, getPages, calls, max: () => maxInFlight, users, keyOf, idOf, refOf, urlOf, scopeOf };
}

// Calls the graph run (src/retrieval/run.js) makes for these custodians on the corpus: for each
// custodian and each relation, three queries of 25 rows a page (at least one call each), then one
// pageByAri for every remote-linked page that no content query returned. A model, like the REST count.
export function modelGraphCalls(corpus, custodians) {
  const pagesOf = rows => Math.max(1, Math.ceil(rows / 25));
  let n = 0;
  const content = new Set(), remote = new Set();
  for (const c of custodians) for (const role of ['assignee', 'reporter']) {
    const refs = new Set(corpus.workItems.filter(w => w[role] === c).map(w => w.ref));
    const pairs = field => corpus.pages.flatMap(p => p[field].filter(w => refs.has(w)).map(() => p.ref));
    const linking = pairs('linksFrom'), explicit = pairs('remoteLinkFrom');
    n += pagesOf(refs.size) + pagesOf(linking.length) + pagesOf(linking.length + explicit.length); // remote rows include the automatic links
    linking.forEach(r => content.add(r)); explicit.forEach(r => remote.add(r));
  }
  return n + [...remote].filter(r => !content.has(r)).length;
}
