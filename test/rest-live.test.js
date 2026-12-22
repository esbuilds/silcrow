import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLive, makeHttp, worldFetch, restDeps, endpointOf, report } from '../eval/rest/live.mjs';
import { restWorld } from '../eval/rest/world.mjs';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const TOKEN = 'secret-token-do-not-print';

const dry = (set, opts = {}) => {
  const w = restWorld(corpus, opts);
  const seen = [];
  const fetch = (url, init) => { seen.push(init.headers.Authorization); return worldFetch(w)(url, init); };
  return runLive(set, { makeClient: () => makeHttp({ fetch, site: 'dry-run.invalid', email: 'clerk@example.com', token: TOKEN }) }).then(r => ({ r, seen }));
};

test('live dry run: the same pages and counts as the model, 301 and 156 against 70 labeled, 62 against 18 held out', async () => {
  for (const [set, calls] of [['labels', { rest: 301, restBulk: 156, graphModeled: 70 }], ['heldout', { rest: 62, restBulk: 30, graphModeled: 18 }]]) {
    const { r } = await dry(set);
    const modeled = load(`../eval/rest/modeled-${set}.json`);
    assert.equal(r.calls.rest, modeled.calls.rest);
    assert.equal(r.calls.graphModeled, modeled.calls.graph);
    assert.deepEqual({ rest: r.calls.rest, restBulk: r.calls.restBulk, graphModeled: r.calls.graphModeled }, calls, set);
    for (const req of r.requests) {
      const m = modeled.requests.find(x => x.requestId === req.requestId);
      assert.deepEqual([...req.rest].sort(), [...m.rest].sort(), req.requestId);
      assert.deepEqual([...req.bulk.rest].sort(), [...m.rest].sort(), `${req.requestId} bulk`);
      assert.deepEqual(req.restCalls, m.restCalls, req.requestId);
      assert.equal(req.workItems, m.workItems);
    }
  }
});

test('live dry run: HTTP counts by endpoint, and the report scores 23 of 25', async () => {
  const { r } = await dry('labels');
  const r1 = r.requests[0];
  assert.deepEqual(r1.restHttp, { 'POST /rest/api/3/search/jql': 2, 'GET /rest/api/3/issue/{key}/remotelink': 34, 'GET /wiki/api/v2/pages/{id}': 34 });
  assert.equal(r1.bulk.restHttp['GET /wiki/api/v2/pages'], 1);
  assert.match(report([r], '2026-12-02', true), /\| all \| rest \| 23 of 25 \| 23 of 151 \| P102, P405 \|/);
});

test('the token goes only into the Basic auth header, never into the results or report', async () => {
  const { r, seen } = await dry('heldout');
  assert.ok(seen.length && seen.every(h => h === `Basic ${Buffer.from(`clerk@example.com:${TOKEN}`).toString('base64')}`));
  assert.ok(!JSON.stringify(r).includes(TOKEN) && !report([r], 'x').includes(TOKEN));
});

test('pagination is followed and counted: JQL pages, bulk _links.next, 429 retries, and project scoping', async () => {
  const w = restWorld(corpus, { jqlPageSize: 10 });
  const bodies = [];
  let first = true, bulkCalls = 0;
  const fetch = async (url, init) => {
    if (init.body) bodies.push(JSON.parse(init.body).jql);
    if (first) { first = false; return new Response('{}', { status: 429, headers: { 'retry-after': '0' } }); }
    const u = new URL(url);
    if (u.pathname === '/wiki/api/v2/pages' && bulkCalls++ === 0) {
      const res = await (await worldFetch(w)(url, init)).json();
      return new Response(JSON.stringify({ results: res.results.slice(0, 1), _links: { next: '/wiki/api/v2/pages?cursor=2' } }));
    }
    if (u.searchParams.get('cursor')) return new Response(JSON.stringify({ results: [] }));
    return worldFetch(w)(url, init);
  };
  const c = makeHttp({ fetch, site: 'x.invalid', email: 'e', token: 't', wait: async () => {} });
  const { runRestChain } = await import('../eval/rest/chain.mjs');
  const r6 = load('../eval/labels.json').find(l => l.id === 'R6'); // Alana Grant, 29 work items: three JQL pages of 10
  const r = await runRestChain(w.scopeOf(r6), restDeps(c.http, { project: 'PWIT', bulk: true }));
  assert.equal(c.retries(), 1);
  assert.ok(r.run.calls.jql > 1, 'JQL followed nextPageToken');
  assert.equal(c.counts['POST /rest/api/3/search/jql'], r.run.calls.jql + 1, 'the 429 counts as a call');
  assert.equal(c.counts['GET /wiki/api/v2/pages'], 2, 'bulk read followed _links.next');
  assert.ok(bodies.every(j => j.startsWith('project = "PWIT" AND (')));
  assert.equal(endpointOf('GET', '/rest/api/3/issue/PWIT-12/remotelink'), 'GET /rest/api/3/issue/{key}/remotelink');
});
