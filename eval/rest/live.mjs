// The REST baseline measured on a real site: the same chain as the model (chain.mjs), from Node, as
// the person whose API token it is. Node has no 25 second limit, which is what stops the setup page's
// benchmark button on a site seeded more than once.
//
// Live:    ATLASSIAN_SITE=<site>.atlassian.net ATLASSIAN_EMAIL=<email> ATLASSIAN_API_TOKEN=<token> \
//          [RESPONSIVE_PROJECT=<work items project key>] node eval/rest/live.mjs
//          Writes eval/results/<date>-rest-live-labels.json, <date>-rest-live-heldout.json and
//          <date>-rest-live.md. Each JSON scores with node eval/score.js <file> [eval/heldout.json].
// Offline: node eval/rest/live.mjs --dry-run   (the same code against world.mjs; prints, writes nothing)
//
// Every request runs the chain twice: one page fetch per page (what the model counts), then
// Confluence's bulk read (GET /wiki/api/v2/pages?id=..., up to 250 ids a call, following _links.next).
// Every HTTP call is counted by endpoint, retries included. RESPONSIVE_PROJECT adds project = KEY to
// the JQL, for a site where setup ran more than once and the custodians own several copies of the corpus.
// Pages map back to corpus refs by title (titles are unique in the corpus); anything else is other:<title>.
// The graph and keyword lists are the recorded live run of 2026-11-14 and the graph call count is
// modelGraphCalls, as in model.mjs: only the REST side is measured here.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runRestChain } from './chain.mjs';
import { restWorld, modelGraphCalls } from './world.mjs';
import { score, table } from '../score.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const SETS = { labels: ['../labels.json', '../results/2026-11-14-labels.json'], heldout: ['../heldout.json', '../results/2026-11-14-heldout.json'] };
const BULK = 250;

// One endpoint name per route, ids and keys taken out, so counts add up by call shape.
export const endpointOf = (method, path) => `${method} ${path.split('?')[0]
  .replace(/\/issue\/[^/]+\/remotelink$/, '/issue/{key}/remotelink')
  .replace(/\/pages\/\d+$/, '/pages/{id}')}`;

// fetch wrapper: counts every call by endpoint, retries a 429 up to three times (Retry-After, else 2 s).
// The token goes into the header and nowhere else; errors carry the status and endpoint only.
export function makeHttp({ fetch, site, email, token, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  const counts = {}; let retries = 0;
  const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
  const http = async (method, path, body) => {
    const name = endpointOf(method, path);
    for (let attempt = 0; ; attempt++) {
      counts[name] = (counts[name] || 0) + 1;
      const res = await fetch(`https://${site}${path}`, {
        method, signal: AbortSignal.timeout(30000),
        headers: { Authorization: auth, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (res.status === 429 && attempt < 3) { retries++; await wait(1000 * (Number(res.headers.get('retry-after')) || 2)); continue; }
      return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
    }
  };
  return { http, counts, retries: () => retries };
}

// The chain's three calls over HTTP. bulk switches page reads to the v2 bulk endpoint.
export function restDeps(http, { project, bulk }) {
  const getPage = ([id]) => http('GET', `/wiki/api/v2/pages/${id}`);
  const getPagesBulk = async ids => {
    const results = [];
    for (let path = `/wiki/api/v2/pages?id=${ids.join(',')}&limit=${BULK}`; path;) {
      const r = await http('GET', path);
      if (!r.ok) return r;
      results.push(...(r.json.results || []));
      path = r.json._links?.next || null; // Kept simple: next is a site-relative /wiki/api/v2/... path in v2
    }
    return { ok: true, status: 200, json: { results } };
  };
  return {
    searchJql: body => http('POST', '/rest/api/3/search/jql', project ? { ...body, jql: `project = "${project}" AND (${body.jql})` } : body),
    remoteLinks: key => http('GET', `/rest/api/3/issue/${encodeURIComponent(key)}/remotelink`),
    getPages: bulk ? getPagesBulk : getPage,
    pageBatch: bulk ? BULK : 1,
    now: Date.now, concurrency: 5,
  };
}

// Custodian names to account ids: exactly one active Atlassian account with that display name.
export async function findPeople(http, names) {
  const users = {};
  for (const name of names) {
    const r = await http('GET', `/rest/api/3/user/search?query=${encodeURIComponent(name)}&maxResults=50`);
    const hits = r.ok ? r.json.filter(u => u.displayName === name && u.accountType === 'atlassian' && u.active !== false) : [];
    if (hits.length !== 1) throw new Error(`Expected one person named ${name} on the site, found ${r.ok ? hits.length : `HTTP ${r.status}`}. The live baseline needs the demo people by name, as on a Codegeist demo site.`);
    users[name] = hits[0].accountId;
  }
  return users;
}

export async function runLive(set, { makeClient, project, corpus = load('../../src/seed/corpus.json') }) {
  const [labels, recorded] = [load(SETS[set][0]), load(SETS[set][1]).requests];
  const refOfTitle = Object.fromEntries(corpus.pages.map(p => [p.title, p.ref]));
  const refs = r => r.candidates.map(c => refOfTitle[c.title] || `other:${c.title}`);
  const lookup = makeClient();
  const users = await findPeople(lookup.http, [...new Set(labels.flatMap(l => l.scope.custodians))]);
  const requests = [];
  for (const label of labels) {
    const scope = { ...label.scope, custodians: label.scope.custodians.map(name => ({ name, accountId: users[name] })) };
    const one = async bulk => {
      const c = makeClient();
      const r = await runRestChain(scope, restDeps(c.http, { project, bulk }));
      return { r, http: c.counts, retries: c.retries() };
    };
    const single = await one(false), bulk = await one(true);
    const rec = recorded.find(x => x.requestId === label.id);
    requests.push({
      requestId: label.id, workItems: single.r.run.coverage.workItems,
      graph: rec.graph, keyword: rec.keyword,
      rest: refs(single.r), restCalls: single.r.run.calls, restHttp: single.http, restRetries: single.retries,
      restMs: single.r.run.ms, restLinks: single.r.run.links, restCoverage: single.r.run.coverage,
      bulk: { rest: refs(bulk.r), restCalls: bulk.r.run.calls, restHttp: bulk.http, restRetries: bulk.retries, restMs: bulk.r.run.ms, notSearched: bulk.r.run.coverage.notSearched },
      graphCalls: modelGraphCalls(corpus, label.scope.custodians),
    });
  }
  const sum = f => requests.reduce((n, r) => n + f(r), 0);
  const http = f => Object.values(f).reduce((a, b) => a + b, 0);
  return {
    set, project: project || null,
    note: 'The rest lists and REST call counts were measured on a live site. The graph and keyword lists are the recorded live run of 2026-11-14, and graphCalls is modeled from the corpus (eval/rest/world.mjs, modelGraphCalls).',
    calls: {
      rest: sum(r => http(r.restHttp)), restBulk: sum(r => http(r.bulk.restHttp)), graphModeled: sum(r => r.graphCalls),
      lookup: http(lookup.counts),
    },
    ms: { rest: sum(r => r.restMs), restBulk: sum(r => r.bulk.restMs) },
    requests,
  };
}

// Offline: a fetch that answers from the fake REST world, so the dry run goes through every line above.
export function worldFetch(w) {
  return async (url, { method, body }) => {
    const u = new URL(url), p = u.pathname, json = (j, status = 200) => new Response(JSON.stringify(j), { status });
    const via = r => json(r.json, r.status);
    if (p === '/rest/api/3/user/search') {
      const name = u.searchParams.get('query');
      return json(w.users[name] ? [{ accountId: w.users[name], displayName: name, accountType: 'atlassian', active: true }] : []);
    }
    if (p === '/rest/api/3/search/jql' && method === 'POST') return via(await w.searchJql(JSON.parse(body)));
    const link = p.match(/^\/rest\/api\/3\/issue\/([^/]+)\/remotelink$/);
    if (link) return via(await w.remoteLinks(decodeURIComponent(link[1])));
    const page = p.match(/^\/wiki\/api\/v2\/pages\/(\d+)$/);
    if (page) return via(await w.getPages([page[1]]));
    if (p === '/wiki/api/v2/pages') {
      const ids = u.searchParams.get('id').split(',');
      const r = await w.getPages(ids);
      return json(ids.length === 1 ? { results: r.ok ? [r.json] : [] } : r.json);
    }
    return json({}, 404);
  };
}

export function report(results, date, dry = false) {
  const block = ({ set, calls, ms, requests, project }) => {
    const labelsFile = SETS[set][0];
    const rows = score(load(labelsFile), requests).filter(r => r.method === 'rest');
    const same = requests.every(r => [...r.rest].sort().join() === [...r.bulk.rest].sort().join());
    const byEndpoint = {};
    for (const r of requests) for (const [k, n] of Object.entries(r.restHttp)) byEndpoint[k] = (byEndpoint[k] || 0) + n;
    return [`## ${set === 'labels' ? 'Labeled (R1 to R6)' : 'Held-out (H1, H2)'}`, '',
      `REST calls, one fetch per page: ${calls.rest} (${Object.entries(byEndpoint).map(([k, n]) => `${n} ${k}`).join(', ')}), ${ms.rest} ms.`,
      `REST calls with the bulk page read: ${calls.restBulk}, ${ms.restBulk} ms. ${same ? 'Same pages as the per-page run.' : 'Found different pages from the per-page run; see the JSON.'}`,
      `Graph calls (modeled, not measured): ${calls.graphModeled}. People lookups before the run, not counted above: ${calls.lookup}.${project ? ` JQL limited to project ${project}.` : ''}`,
      `Retries after 429: ${requests.reduce((n, r) => n + r.restRetries + r.bulk.restRetries, 0)}. Requests with calls not searched: ${requests.filter(r => r.restCoverage.notSearched.length || r.bulk.notSearched.length).map(r => r.requestId).join(', ') || 'none'}.`,
      '', table(rows), ''].join('\n');
  };
  return [dry ? `# REST baseline, dry run of ${date} (world.mjs, nothing measured)` : `# REST baseline, live run of ${date}`, '', 'The REST side from eval/rest/live.mjs. Graph and keyword lists are the recorded run of 2026-11-14; the graph call count is still modeled.', '', ...results.map(block)].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dry = process.argv.includes('--dry-run');
  const date = new Date().toISOString().slice(0, 10);
  const results = [];
  for (const set of Object.keys(SETS)) {
    let makeClient;
    if (dry) {
      const w = restWorld(load('../../src/seed/corpus.json'));
      makeClient = () => makeHttp({ fetch: worldFetch(w), site: 'dry-run.invalid', email: 'dry', token: 'dry' });
    } else {
      const { ATLASSIAN_SITE: s, ATLASSIAN_EMAIL: email, ATLASSIAN_API_TOKEN: token } = process.env;
      if (!s || !email || !token) { console.error('Set ATLASSIAN_SITE, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN, or pass --dry-run.'); process.exit(1); }
      const site = s.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      makeClient = () => makeHttp({ fetch, site, email, token });
    }
    results.push(await runLive(set, { makeClient, project: process.env.RESPONSIVE_PROJECT }));
  }
  const md = report(results, date, dry);
  if (dry) { console.log(md); process.exit(0); }
  for (const r of results) writeFileSync(new URL(`../results/${date}-rest-live-${r.set}.json`, import.meta.url), `${JSON.stringify(r, null, 2)}\n`);
  writeFileSync(new URL(`../results/${date}-rest-live.md`, import.meta.url), `${md}\n`);
  console.log(md);
}
