// The browser fallback for when the graph refuses the app's server (src/graph/client.js REFUSED). The server's own
// half: spotting the refusal, and checking what the browser sends back before anything is saved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { refused } from '../src/graph/client.js';
import { runSearch, browserRunError } from '../src/retrieval/run.js';
import { keepTraced, PEOPLE_QUERIES } from '../src/retrieval/people.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { newLedger, mergeRun } from '../src/ledger/state.js';

const NOT_PERMITTED = { message: 'User is not permitted to query this organization', extensions: { classification: 'ValidationError' } };
const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal' };
const deps = tgFn => ({ tgFn, now: Date.now, cloudId: 'c1', budgetMs: Infinity, concurrency: 5, exclude: [] });

test('refused: only the not-permitted error counts, wherever it sits', () => {
  assert.equal(refused([[], ['User is not permitted to query this organization']]), true);
  assert.equal(refused([['GRAPH_DOWN'], []]), false);
  assert.equal(refused([undefined, []]), false);
});

test('a search the graph refuses is recognised from its own run, so the server never saves it', async () => {
  const r = await runSearch(scope, deps(async () => ({ data: null, errors: [NOT_PERMITTED], status: 200, ms: 1 })));
  assert.equal(r.done, true);
  assert.equal(refused(r.run.queries.map(q => q.errors)), true);
});

test('what the browser sends: a real search result passes, anything else is refused', async () => {
  const empty = async (op, q, v) => ({ data: { [v.queryKey ? 'customQuery' : q.match(/responsive_(\w+)\(/)[1]]: { edges: [], pageInfo: { hasNextPage: false } } }, ms: 1 });
  const r = await runSearch(scope, deps(empty));
  const sent = { candidates: r.candidates, graphItems: r.graphItems, run: r.run };
  assert.equal(browserRunError(JSON.parse(JSON.stringify(sent))), null);
  const good = { pageAri: 'ari:cloud:confluence:c1:page/42', title: 'Notes', paths: [] };
  assert.equal(browserRunError({ ...sent, candidates: [good] }), null);
  assert.match(browserRunError({ ...sent, candidates: [{ ...good, pageAri: 'https://evil.example/' }] }), /without a page/);
  assert.match(browserRunError({ ...sent, candidates: [{ ...good, paths: undefined }] }), /without a page/);
  assert.match(browserRunError({ ...sent, run: undefined }), /no usable result/);
  assert.match(browserRunError(null), /no usable result/);
  assert.match(browserRunError({ ...sent, candidates: Array(2001).fill(good) }), /more than/);
});

test('traces from the browser: kept only for this request\'s keyword hits and known queries', () => {
  const hit = 'ari:cloud:confluence:c1:page/7';
  const t = (over = {}) => ({ page: { pageAri: hit, title: 'Plan' }, relation: 'assigned', opName: PEOPLE_QUERIES.assigned, nodes: [], errors: [], ...over });
  assert.equal(keepTraced([t()], [hit]).length, 1);
  assert.equal(keepTraced([t({ page: { pageAri: 'ari:cloud:confluence:c1:page/8', title: 'Other' } })], [hit]).length, 0);
  assert.equal(keepTraced([t({ opName: 'somethingElse' })], [hit]).length, 0);
  assert.equal(keepTraced([t({ relation: 'owner' })], [hit]).length, 0);
  assert.equal(keepTraced([t({ nodes: Array(1001).fill({}) })], [hit]).length, 0);
  assert.deepEqual(keepTraced('nope', [hit]), []);
});

test('the search record says when the graph calls ran in the clerk\'s browser', () => {
  const run = { at: '2026-11-25T16:30:00.000Z', ms: 900, via: 'browser', queries: [{ opName: 'assignedToLinkingPages', params: {}, custodian: 'Cassi Owens', rows: 0, errors: [], via: 'browser' }, { opName: 'Jira search (check)', params: { jql: 'assignee = "x"' }, custodian: 'Cassi Owens', rows: 3, errors: [] }], coverage: { workItems: 0, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
  const l = mergeRun(newLedger({ requestKey: 'REC-3', received: '2026-11-25', scope }), run, []);
  const html = renderLogPage(l, { agency: 'Fictional', today: '2026-11-25', files: [] });
  assert.match(html, /2026-11-25T16:30:00.000Z \(from the clerk(&#39;|&#x27;|')s browser\)/);
  assert.match(html, /refused the app(&#39;|&#x27;|')s server/);
  // the Jira comparison ran on the server, so its row carries no browser mark
  assert.equal((html.match(/from the clerk(&#39;|&#x27;|')s browser\)/g) || []).length, 1);
});

test('the panel and setup page fall back to the browser only on a refusal, and save through the server', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /if \(r\?\.graphRefused\)/);
  assert.match(panel, /invoke\('saveBrowserSearch'/);
  assert.match(panel, /invoke\('saveBrowserSuggestions'/);
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /const bad = browserRunError\(payload\);/);
  assert.match(index, /queries: payload\.run\.queries\.map\(q => \(\{ \.\.\.q, via: 'browser' \}\)\)/);
  assert.match(index, /keepTraced\(payload\?\.traced/);
  // the setup page's benchmark falls back the same way, and the server checks what comes back
  assert.match(index, /const bad = browserRunError\(payload\.browser\);/);
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /if \(r\.graphRefused\)/);
  assert.match(setup, /if \(g\?\.graphRefused\)/);
});

import { paginate } from '../src/graph/client.js';
import { runErrors } from '../src/retrieval/run.js';
import { QUERY_KEYS } from '../src/graph/keys.js';
import { markRestNotResponsive } from '../src/ledger/state.js';

test('a refusal during hydration is seen, reported as not searched, and triggers the fallback', async () => {
  const keyName = Object.fromEntries(Object.entries(QUERY_KEYS).map(([k, v]) => [v, k]));
  const conn = nodes => ({ edges: nodes.map(node => ({ node })), pageInfo: { hasNextPage: false } });
  const tg = async (op, q, v) => {
    const name = v.queryKey ? keyName[v.queryKey] : q.match(/responsive_(\w+)\(/)[1];
    if (name === 'pageByAri') return { data: { customQuery: null }, errors: [NOT_PERMITTED], ms: 1 };
    if (name === 'assignedToRemoteLinks') return { data: { customQuery: conn([{ columns: [
      { key: 'i', value: { __typename: 'CypherQueryResultNode', id: 'i1', data: { __typename: 'JiraWorkItem', id: 'ari:item/W-1', key: 'W-1', summary: 'W-1' } } },
      { key: 'r', value: { __typename: 'CypherQueryResultNode', id: 'r1', data: { id: 'r1', title: 'remote', webUrl: 'https://x/wiki/spaces/S/pages/77' } } }] }]) }, ms: 1 };
    return { data: { [v.queryKey ? 'customQuery' : name]: conn([]) }, ms: 1 };
  };
  const r = await runSearch(scope, deps(tg));
  assert.equal(refused(runErrors(r)), true);
  assert.ok(r.run.coverage.notSearched.some(f => f.query === 'pageByAri'));
  // and a server run cut short by its time budget during hydration still shows it
  assert.equal(refused(runErrors({ done: false, resume: { queries: [], hydrateErrors: ['User is not permitted to query this organization'] } })), true);
});

test('the refusal text is kept even when the graph attaches an error code', async () => {
  const r = await paginate(async () => ({ data: null, errors: [{ ...NOT_PERMITTED, extensions: { code: 'FORBIDDEN' } }], ms: 1 }), 'op', 'q', {}, 'f');
  assert.equal(refused([r.errors]), true);
  const other = await paginate(async () => ({ data: null, errors: [{ message: 'boom', extensions: { code: 'GRAPH_DOWN' } }], ms: 1 }), 'op', 'q', {}, 'f');
  assert.deepEqual(other.errors, ['GRAPH_DOWN']);
});

test('the browser result is checked below the top level, so it can never break the log page', async () => {
  const sent = { candidates: [], graphItems: [], run: { at: 'x', queries: [{ opName: 'a', errors: [] }], coverage: { workItems: 0, unreadable: [], notSearched: [] } } };
  assert.equal(browserRunError(sent), null);
  assert.match(browserRunError({ ...sent, run: { ...sent.run, queries: [{ opName: 'a', errors: 'oops' }] } }), /query without/);
  assert.match(browserRunError({ ...sent, run: { ...sent.run, coverage: { workItems: 0, notSearched: [] } } }), /coverage/);
  assert.match(browserRunError({ ...sent, run: { ...sent.run, coverage: { workItems: 0, unreadable: [], notSearched: [{ errors: [1] }] } } }), /coverage/);
});

test('browser traces are deduplicated and their rows capped', () => {
  const hit = 'ari:cloud:confluence:c1:page/7';
  const t = { page: { pageAri: hit, title: 'Plan' }, relation: 'assigned', opName: PEOPLE_QUERIES.assigned, nodes: [], errors: [] };
  assert.equal(keepTraced([t, t, t], [hit]).length, 1);
  assert.equal(keepTraced([{ ...t, nodes: Array(201).fill({}) }], [hit]).length, 0);
});

test('mark the rest refuses once the response is sent', () => {
  const l = mergeRun(newLedger({ requestKey: 'REC-3', received: '2026-11-25', scope }), { at: 'x', ms: 1, queries: [], coverage: {} }, [{ pageAri: 'ari:cloud:confluence:c1:page/1', title: 'A', paths: [] }]);
  assert.throws(() => markRestNotResponsive({ ...l, responded: { at: 'x' } }, 'late'), /already sent/);
  assert.ok(markRestNotResponsive(l, 'fine'));
});

import { untilNotRefused } from '../src/graph/client.js';
test('from the browser, a refused call is tried again after each wait, and stops at the first answer', async () => {
  const waited = [];
  const sleep = async ms => { waited.push(ms); };
  const answers = [{ data: null, errors: [NOT_PERMITTED] }, { data: null, errors: [NOT_PERMITTED] }, { data: { x: 1 } }, { data: { x: 2 } }];
  let i = 0;
  assert.deepEqual(await untilNotRefused(async () => answers[i++], [1000, 2000, 4000], sleep), { data: { x: 1 } });
  assert.deepEqual(waited, [1000, 2000]);
  // still refused after every wait: the refusal comes back, so the query is reported as not searched
  i = 0; waited.length = 0;
  const r = await untilNotRefused(async () => ({ data: null, errors: [NOT_PERMITTED] }), [1, 2], sleep);
  assert.equal(refused([r.errors.map(e => e.message)]), true);
  assert.deepEqual(waited, [1, 2]);
  // any other error is not retried
  waited.length = 0;
  await untilNotRefused(async () => ({ errors: [{ message: 'GRAPH_DOWN' }] }), [1], sleep);
  assert.deepEqual(waited, []);
});
