// Runs the real send: src/index.js and src/forge.js as they ship, with @forge/api and @forge/kvs swapped for a small
// Jira, Confluence and store held in memory. Not a test file: npm test runs *.test.js. Needs Node 22.15 or later.
import { createRequire, registerHooks } from 'node:module';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const Resolver = createRequire(import.meta.url)('@forge/resolver').default; // the real one; only its default export needs help
const FAKES = {
  '@forge/resolver': 'export default globalThis.__forge.Resolver;',
  '@forge/api': `const F = globalThis.__forge; export default { asUser: () => F.api, asApp: () => F.api };
    export const route = (s, ...v) => ({ value: s.reduce((a, x, i) => a + x + (i < v.length ? encodeURIComponent(v[i]) : ''), '') });
    export const webTrigger = { getUrl: async () => 'https://status.example/x' };`,
  '@forge/kvs': 'export const kvs = globalThis.__forge.kvs;',
  '@forge/teamwork-graph': 'export const graph = {};',
};
registerHooks({
  resolve: (spec, ctx, next) => (FAKES[spec] ? { url: `fake:${spec}`, format: 'module', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) => (url.startsWith('fake:') ? { format: 'module', source: FAKES[url.slice(5)], shortCircuit: true }
    : url.endsWith('.json') && !url.includes('/node_modules/') ? { format: 'module', source: `export default ${readFileSync(fileURLToPath(url), 'utf8')}`, shortCircuit: true } : next(url, ctx)),
});

const call = new AsyncLocalStorage(); // { who, dead, kill }: one resolver call
let W; // the world the fakes talk to
const never = () => new Promise(() => {});
const tick = () => new Promise(r => setImmediate(r));
const answer = (status, json = {}) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(json), json: async () => structuredClone(json) });
const flat = n => (n?.text ?? '') + (n?.content || []).map(flat).join(n?.type === 'doc' || n?.type === 'bulletList' ? '\n' : '');

// The steps of a send that change something outside the store.
const stepOf = (method, url, body) => (method !== 'POST' ? null
  : url.endsWith('/attachTemporaryFile') ? 'upload'
  : url === '/wiki/api/v2/pages' ? (/declaration/i.test(body.title) ? 'declaration' : 'log page')
  : url.endsWith('/comment') ? 'letter' : url.endsWith('/attachment') ? 'files' : url.endsWith('/transitions') ? 'resolve' : null);

function parseMultipart(buf, type) {
  const s = buf.toString('latin1'), parts = s.split(`--${type.match(/boundary=(.+)$/)[1]}`).slice(1, -1);
  return parts.map(p => { const k = p.indexOf('\r\n\r\n'); return { name: Buffer.from(p.match(/filename="([^"]*)"/)[1], 'latin1').toString('utf8'), bytes: Buffer.from(p.slice(k + 4, -2), 'latin1') }; });
}

function effect(method, url, body, headers) {
  const path = url.split('?')[0], q = new URLSearchParams(url.split('?')[1] || ''), seg = path.split('/');
  if (method === 'POST') {
    const step = stepOf(method, url, body);
    if (step === 'upload') return answer(201, { temporaryAttachments: parseMultipart(body, headers['Content-Type']).map(f => { const id = `t${++W.n}`; W.temp[id] = f; return { temporaryAttachmentId: id, fileName: f.name }; }) });
    if (step === 'log page' || step === 'declaration') {
      const id = String(9000 + ++W.n);
      W.pages[id] = { title: body.title, versions: [{ number: 1, createdAt: new Date().toISOString(), body: body.body.value }], made: step };
      return answer(200, { id, title: body.title, version: { number: 1 }, _links: { base: 'https://x.atlassian.net/wiki', webui: `/pages/${id}` } });
    }
    if (step === 'letter') { const c = { id: String(++W.n), text: flat(body.body), public: body.properties?.[0]?.value?.internal === false }; W.comments.push(c); return answer(201, { id: c.id }); }
    if (step === 'files') { for (const id of body.temporaryAttachmentIds) W.attachments.push({ ...W.temp[id], created: new Date().toISOString() }); const c = { id: String(++W.n), text: body.additionalComment.body, public: body.public }; W.comments.push(c); return answer(201, { comment: { id: c.id } }); }
    if (step === 'resolve') { W.resolved++; return answer(204); }
    return answer(200, {}); // content properties and the like
  }
  if (method === 'PUT') return answer(200, {});
  if (path.startsWith('/wiki/api/v2/spaces')) return answer(200, { results: [{ id: '77', key: 'LOG' }] });
  if (path.startsWith('/wiki/api/v2/pages/')) {
    if (seg[6] === 'versions') return W.pages[seg[5]] ? answer(200, { results: W.pages[seg[5]].versions.map(x => ({ number: x.number, createdAt: x.createdAt })) }) : answer(404);
    const p = W.pages[seg[5]], v = p && (q.get('version') ? p.versions.find(x => x.number === Number(q.get('version'))) : p.versions.at(-1));
    if (!v) return answer(404);
    const fmt = q.get('body-format');
    return answer(200, { id: seg[5], status: p.status || 'current', title: p.title, version: { number: v.number, createdAt: v.createdAt }, body: fmt ? { [fmt]: { value: v.body } } : {}, _links: {} });
  }
  if (path.endsWith('/mypermissions')) return answer(200, { permissions: { RESOLVE_ISSUES: { havePermission: !W.denied?.includes(call.getStore().who) } } });
  if (path.startsWith('/rest/servicedeskapi/request/')) return answer(200, { serviceDeskId: '5' });
  if (path.endsWith('/transitions')) return answer(200, { transitions: [{ id: '31', name: 'Resolve', to: { name: 'Resolved', statusCategory: { key: 'done' } } }] });
  if (path.endsWith('/resolution/search')) return answer(200, { values: [{ id: '1', name: 'Done' }] });
  if (path.endsWith('/user')) return answer(200, { accountId: q.get('accountId'), displayName: `Name of ${q.get('accountId')}` });
  if (path.endsWith('/comment')) { const list = seg[5] === 'REC-1' ? W.comments.map(c => ({ id: c.id, jsdPublic: c.public, body: doc(c.text) })) : W.workItems[seg[5]]?.comments || []; return answer(200, { comments: list.slice(Number(q.get('startAt') || 0)), total: list.length }); }
  if (path.startsWith('/rest/api/3/issue/') && seg.length === 6) return W.workItems[seg[5]] ? answer(200, { key: seg[5], fields: W.workItems[seg[5]].fields, ...(q.get('expand') === 'changelog' && W.workItems[seg[5]].histories && { changelog: { histories: W.workItems[seg[5]].histories, total: W.workItems[seg[5]].total ?? W.workItems[seg[5]].histories.length } }) }) : answer(200, { key: seg[5], fields: { summary: 'Signal records', attachment: W.attachments.map(a => ({ filename: a.name, created: a.created })) } });
  return answer(404);
}

async function request(path, { method = 'GET', headers = {}, body } = {}) {
  const c = call.getStore(), url = path.value, raw = typeof body === 'string' ? JSON.parse(body) : body, step = stepOf(method, url, raw);
  await tick();
  if (c.dead) return never();
  const f = step && W.fault?.step === step ? W.fault : null;
  const fail = () => { W.fault = null; if (f.how === 'kill') { c.dead = true; c.kill(); return never(); } if (f.how === 'throw') throw new Error('socket hang up'); return answer(f.how, {}); };
  if (f?.when === 'before') return fail();
  const r = effect(method, url, raw, headers);
  if (step) W.out.push(step);
  return f ? fail() : r;
}
// FAIL_IF_EXISTS refuses a key that is there, expired or not, as Forge's does until it sweeps the key.
const alive = fn => async (...a) => { await tick(); if (call.getStore()?.dead) return never(); return fn(...a); };
globalThis.__forge = {
  Resolver,
  api: { requestJira: request, requestConfluence: request, requestTeamworkGraph: async () => answer(200, { data: null }) },
  kvs: {
    get: alive(k => structuredClone(W.store[k])),
    set: alive((k, v, o) => { if (o?.keyPolicy === 'FAIL_IF_EXISTS' && k in W.store) throw Object.assign(new Error('Key already exists'), { name: 'ForgeKvsAPIError' }); W.store[k] = structuredClone(v); }),
    delete: alive(k => { delete W.store[k]; }),
  },
};
const log = console.log; // forge.js logs one line per step
console.log = (...a) => (/^\[[\w-]+\] /.test(a[0]) ? W?.logs.push(a[0]) : log(...a));

const index = await import('../src/index.js');
const { newLedger, mergeRun, setRelevance, setDisclosure } = await import('../src/ledger/state.js');
export const world = w => (W = { n: 0, store: {}, pages: {}, workItems: {}, temp: {}, attachments: [], comments: [], resolved: 0, out: [], logs: [], fault: null, ...w });
// One press in the panel. A killed call (Forge's 25 s limit) answers { killed: true } and does nothing more.
export function press(name, payload = {}, who = 'clerk') {
  let kill; const killed = new Promise(r => { kill = () => r({ killed: true }); });
  const context = { cloudId: 'c', extension: { issue: { key: 'REC-1' } } };
  return call.run({ who, dead: false, kill }, () => Promise.race([index.handler({ call: { functionKey: name, payload }, context }, { principal: { accountId: who } }), killed]));
}

// REC-1, decided and ready to send: a page released whole, a page released with a phone number redacted, a work item
// released, a page withheld and a page marked not responsive. Each private text is a canary.
export const PHONE = '(502) 555-0147', WITHHELD = 'Our settlement ceiling is 41,000 dollars', UNRELATED = 'The picnic is on Friday';
export const ari = id => `ari:cloud:confluence:c:page/${id}`;
export const WORK_ITEM = 'ari:cloud:jira:c:issue/10003';
const OLD = '2026-11-10T10:00:00.000Z';
export const doc = text => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
export function scene(over = {}) {
  const page = (title, body) => ({ title, versions: [{ number: 1, createdAt: OLD, body }] });
  const pages = {
    1: page('Signal timing plan', '<p>Phase 2 runs 40 seconds. Café side 🚦.</p>'),
    2: page('Complaint from a resident', '<p>Call me at <a href="tel:5025550147">(502) <b>555</b>-0147</a> after five.</p><p>The light is too short. Again: (502)&nbsp;555&#8209;0147.</p>'),
    3: page('Settlement draft', `<p>${WITHHELD}.</p>`),
    4: page('Office picnic', `<p>${UNRELATED}.</p>`),
  };
  const workItems = { 'PWIT-3': { fields: { summary: 'Retime the corridor', description: doc('Retime Main Street.'), status: { name: 'Done' }, created: OLD, updated: OLD, attachment: [] },
    comments: [{ id: '1', author: { displayName: 'Cassi Owens' }, created: OLD, updated: OLD, body: doc('Done on site.') }] } };
  const cand = id => ({ pageAri: ari(id), pageId: id, title: pages[id].title, webUrl: `https://x.atlassian.net/wiki/pages/${id}`, lastUpdatedAt: OLD, paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }] });
  const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal' };
  let l = mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-12-14', scope }), { at: '2026-12-15T10:00:00.000Z', ms: 5, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } },
    [...['1', '2', '3', '4'].map(cand), { pageAri: WORK_ITEM, title: 'PWIT-3: Retime the corridor', webUrl: 'https://x.atlassian.net/browse/PWIT-3', lastUpdatedAt: OLD, workItem: { key: 'PWIT-3', comments: 1, attachments: 0 }, paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-3', via: 'work_item' }] }]);
  for (const a of [ari('1'), ari('2'), ari('3'), WORK_ITEM]) l = setRelevance(l, a, true, 'About the signal');
  l = setRelevance(l, ari('4'), false, 'Not about the signal');
  l = setDisclosure(l, ari('1'), true);
  l = setDisclosure(l, ari('2'), true, '61.878(1)(a)', 'A private number.', [PHONE]);
  l = setDisclosure(l, ari('3'), false, '61.878(1)(i)', 'A preliminary draft.');
  l = setDisclosure(l, WORK_ITEM, true);
  return world({ pages, workItems, store: { 'ledger:REC-1': { ...l, rev: 4 }, 'settings:logSpaceKey': 'LOG', 'publiclog:on': true, 'seed:state': { sampleRequestKey: 'REC-1', moreSamples: [], names: {}, target: {}, done: 1, todo: [] } }, ...over });
}
export const SEND = { attest: { confirmed: true, role: 'Records clerk', graphFailed: 0 }, rev: 4 };
