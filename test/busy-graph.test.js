// Dec 21, 2026: Atlassian's graph refused queries on several sites for many minutes (PERMISSION_RATE_LIMITED, retryable). A search puts
// a refused query back in line, waits and goes on with fewer at a time, instead of calling it failed after two short tries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSearch, BUSY_WAITS } from '../src/retrieval/run.js';
import { paginate } from '../src/graph/client.js';
import { mailReadStatus } from '../src/ledger/collect.js';
import { graphFailedCount, searchProgress, coverageLines } from '../src/ledger/copy.js';

const RATE = { message: 'Permission checks are temporarily unavailable. Please retry after a short delay.', extensions: { code: 'PERMISSION_RATE_LIMITED', statusCode: 503, retryable: true } };
const SCOPE = { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal timing' };
// A graph on a fake clock. busy(ms since the start, calls so far): refuse this call?
function rig(busy) {
  const s = { t: 0, calls: 0, now: 0, max: 0, slept: 0 };
  const tgFn = async (op, query, v) => {
    s.calls++; s.now++; s.max = Math.max(s.max, s.now);
    const refuse = busy(s.t, s.calls);
    await Promise.resolve();
    s.now--; s.t += 100;
    if (refuse) return { data: null, errors: [RATE, { message: 'null in a non null field' }] };
    const field = v.queryKey ? 'customQuery' : query.match(/responsive_(\w+)\(/)[1];
    return { data: { [field]: { edges: [], pageInfo: { hasNextPage: false } } } };
  };
  return { s, deps: { tgFn, now: () => s.t, sleep: async ms => { s.t += ms; s.slept += ms; }, cloudId: 'c', budgetMs: 15000, concurrency: 5 } };
}
// Runs a search the way the panel does, one resolver call after another, and notes how long each call took.
async function whole(deps, s) {
  const took = [];
  for (let r, calls = 0; calls < 60; calls++) {
    const t = s.t;
    r = await runSearch(SCOPE, deps, r?.resume && JSON.parse(JSON.stringify(r.resume)));
    took.push(s.t - t);
    if (r.done) return { r, took };
  }
  throw new Error('the search never ended');
}

test('a graph that is busy for 30 s fails nothing: every query is asked again and answered once', async () => {
  const calm = rig(() => false), a = await whole(calm.deps, calm.s);
  const { s, deps } = rig(t => t < 30000), b = await whole(deps, s);
  assert.equal(graphFailedCount(b.r.run), 0);
  assert.deepEqual(b.r.run.queries.map(q => q.opName).sort(), a.r.run.queries.map(q => q.opName).sort(), 'no query lost or counted twice');
  assert.ok(Math.max(...b.took) < 22000, `no resolver call nears 25 s: ${b.took}`);
});

test('a graph that stays busy ends the search, says what failed, and is not hammered', async () => {
  const { s, deps } = rig(() => true), { r, took } = await whole(deps, s);
  const n = r.run.queries.filter(q => q.opName !== 'pageByAri').length;
  assert.equal(graphFailedCount(r.run), n, 'every query counts as failed, as before');
  assert.ok(r.run.queries.every(q => q.opName === 'pageByAri' || q.errors.includes('PERMISSION_RATE_LIMITED')));
  assert.equal(BUSY_WAITS.reduce((x, y) => x + y, 0), 62000);
  assert.ok(s.t < 90000, `ends within 90 s: ${s.t}`);
  assert.ok(Math.max(...took) < 22000, String(took));
  assert.ok(Math.max(...BUSY_WAITS) < 15000, 'a wait fits inside one call\'s time budget, so a search always moves on');
  assert.ok(s.calls < n * 4 + 40, `${s.calls} calls`);
});

test('after a refusal two queries run at a time, and a refusal in the clerk\'s browser is waited out in one call', async () => {
  const { s, deps } = rig((t, calls) => calls <= 15);
  await whole(deps, s);
  assert.equal(s.max, 5, 'five before the first refusal');
  s.max = 0;
  const one = rig((t, calls) => calls <= 15);
  let after = 0;
  const watch = { ...one.deps, budgetMs: Infinity, tgFn: async (...a) => { const r = await one.deps.tgFn(...a); if (one.s.calls > 20) after = Math.max(after, one.s.now + 1); return r; } };
  const r = await runSearch(SCOPE, watch);
  assert.equal(r.done, true, 'no resume needed without a time limit');
  assert.ok(after <= 2, String(after));
});

test('only a refusal that says so is tried again', async () => {
  const no = async () => {};
  for (const [e, transient] of [[RATE, true], [{ message: 'x', extensions: { code: 'RATE_LIMIT_EXCEEDED' } }, true], [{ message: 'x', extensions: { retryable: true } }, true],
    [{ message: 'You must set an operation name', extensions: { classification: 'DataFetchingException' } }, undefined], [{ message: 'x', extensions: { retryable: false } }, undefined]]) {
    let n = 0;
    const r = await paginate(async () => { n++; return { errors: [e] }; }, 'q', 'query', {}, 'f', 40, no);
    assert.deepEqual([r.transient, n], [transient, transient ? 3 : 1], JSON.stringify(e));
  }
});

test('failed linked pages are one line, as they are one in the count, and the line names a button that exists', () => {
  const f = { query: 'pageByAri', custodian: 'linked pages', errors: ['PERMISSION_RATE_LIMITED'] };
  const lines = coverageLines({ workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [f, f, f] }).filter(l => /^Not searched/.test(l));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /press Search the graph to try again\)\.$/);
});

test('Email reads Partly collected once a mailbox is read, unless the clerk set it', () => {
  const t = status => [{ source: 'Email', status }, { source: 'Paper files', status: 'Not collected' }], box = { 1: { read: 21 } };
  assert.deepEqual(mailReadStatus(t('Not collected'), box).map(x => x.status), ['Partly collected', 'Not collected']);
  assert.equal(mailReadStatus(t('None held'), box)[0].status, 'None held');
  assert.equal(mailReadStatus(t('Not collected'), { 1: { why: 'x' } })[0].status, 'Not collected');
});

test('the panel says why it waits', () => {
  assert.equal(searchProgress('Searching the graph', { queries: 3, pending: 9, phase: 'queries' }), 'Searching the graph: 3 queries done, 9 to go (queries)...');
  assert.equal(searchProgress('Searching the graph', { queries: 3, pending: 9, phase: 'queries', busy: true }), "Searching the graph: Atlassian's graph is busy, so Silcrow is waiting to ask again (3 queries done, 9 to go)...");
});
