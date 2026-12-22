// Runs the rerun resolver of src/index.js, as written there, against fakes. Not a test file: npm test runs *.test.js.
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import * as state from '../src/ledger/state.js';
import * as rerunjs from '../src/ledger/rerun.js';
import * as copy from '../src/ledger/copy.js';
import * as authz from '../src/authz.js';

const optional = async p => { try { return await import(p); } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') return {}; throw e; } };
const access = await optional('../src/ledger/rerunaccess.js'), review = await optional('../src/ledger/rerunreview.js');

export const SECRET = 'Settlement talks with the signal vendor';
const ari = id => `ari:cloud:confluence:c:page/${id}`;
export const find = (id, title, lastUpdatedAt = '2026-11-10T10:00:00Z') => ({
  pageAri: ari(id), title, webUrl: `https://x.atlassian.net/wiki/pages/${id}`, lastUpdatedAt,
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }],
});
export function sentLedger() {
  const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal' };
  let l = mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-11-18', scope }), { at: '2026-11-19T15:00:00.000Z', queries: [], coverage: { notSearched: [] } },
    [{ ...find('1', 'Signal timing plan'), pageId: '1' }, { ...find('2', 'Signal vendor contract'), pageId: '2' }]);
  l = setDisclosure(setRelevance(l, ari('1'), true, 'about signals'), ari('1'), true);
  l = setDisclosure(setRelevance(l, ari('2'), true, 'about signals'), ari('2'), false, '61.878(1)(c)1', 'confidential vendor pricing');
  return { ...l, rev: 7, responded: { at: '2026-11-20T17:00:00.000Z', ledgerHash: ledgerHash(l), files: [{ name: 'Signal timing plan.txt', sha256: 'f1' }], commentId: '900' } };
}

// The body of one resolver.define in src/index.js, up to the line that closes it.
const source = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const cut = name => {
  const from = source.indexOf(`resolver.define('${name}', `);
  if (from < 0) throw new Error(`${name} is not defined in src/index.js`);
  return source.slice(from, source.indexOf('\n});\n', from) + 5);
};

// pages: page id -> { title, version, status } | an HTTP status | an Error to throw. clerks: who has Resolve issues.
// search: what the next graph search returns. Every store write lands in sets, every POST in posts.
export function rerunHarness({ store, pages = {}, clerks = ['clerk', 'clerk2'], search = null, names = ['rerun'] }) {
  const sets = [], posts = [], calls = [];
  const kv = {
    get: async k => structuredClone(store[k]),
    set: async (k, v) => { sets.push(k); store[k] = structuredClone(v); },
    delete: async k => { delete store[k]; },
  };
  let who = null;
  const rest = async (product, method, path, body) => {
    const url = path?.value ?? String(path);
    calls.push({ method, url });
    if (method !== 'GET') { posts.push({ url, body }); return { ok: true, status: 201, json: { id: '901' } }; }
    if (url.includes('/mypermissions')) return { ok: true, status: 200, json: { permissions: { RESOLVE_ISSUES: { havePermission: clerks.includes(who) } } } };
    if (url.includes('/rest/api/3/user?')) return { ok: true, status: 200, json: { displayName: `Name of ${url.split('accountId=')[1]}` } };
    const id = url.match(/\/wiki\/api\/v2\/pages\/(\d+)/)?.[1];
    const p = typeof pages === 'function' ? pages(id, who) : pages[id];
    if (p instanceof Error) throw p;
    if (typeof p === 'number' || !p) return { ok: false, status: p || 404, json: {} };
    return { ok: true, status: 200, json: { id, status: p.status || 'current', title: p.title, version: { number: p.version }, _links: { base: 'https://x.atlassian.net/wiki', webui: `/pages/${id}` } } };
  };
  const defined = {};
  const route = (s, ...v) => ({ value: s.reduce((a, x, i) => a + x + (i < v.length ? encodeURIComponent(v[i]) : ''), '') });
  const mine = k => rest('jira', 'GET', route`/rest/api/3/mypermissions?issueKey=${k}&permissions=RESOLVE_ISSUES`);
  const scope = {
    ...state, ...rerunjs, ...copy, ...authz, ...access, ...review, kv, rest, route, mine, log: () => {},
    resolver: { define: (n, fn) => { defined[n] = authz.WRITE_RESOLVERS.includes(n) ? authz.guardWrite(mine)(fn) : fn; } },
    issueKeyOf: c => c.extension.issue.key, ledgerKey: k => `ledger:${k}`, toAdf: t => ({ type: 'doc', text: t }),
    QUERY_KEYS: {}, ownTaskKeys: async () => [], buildPages: async () => [], searchDeps: () => ({}), runErrors: () => [], refused: () => false, browserRunError: () => null,
    runSearch: async () => ({ done: true, candidates: search, run: { at: '2026-12-18T11:00:00.000Z', coverage: { notSearched: [] } } }),
    ownLogPageIds: async () => new Set(), dropOwnPages: c => ({ kept: c, own: 0 }),
    stale: (l, p) => p?.rev != null && Number(p.rev) !== (l.rev || 0),
  };
  new Function(...Object.keys(scope), names.map(cut).join('\n'))(...Object.values(scope));
  const call = n => async (payload, accountId) => { who = accountId; return structuredClone(await defined[n]({ payload, context: { accountId, cloudId: 'c', extension: { issue: { key: 'REC-1' } } } })); };
  return { ...Object.fromEntries(names.map(n => [n, call(n)])), store, sets, posts, calls };
}
