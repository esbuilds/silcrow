import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankOrder, terms, adfText } from '../src/retrieval/rank.js';
import { benchmark } from '../eval/rank/app.mjs';

const path = (workItemKey, workItemSummary, custodian = 'Alana Grant') => ({ custodian, relation: 'assigned', workItemKey, workItemSummary, via: 'content_link' });
const rec = (id, title, paths = [], keyword = false) => ({ id, title, paths, keyword });
const REQ = 'Records about the online permit portal outage in September 2026.';

test('request terms drop stopwords, months, years and short words, and stem', () => {
  assert.deepEqual(terms(REQ), ['online', 'permit', 'portal', 'outage']);
  assert.deepEqual(terms('Plows tracking'), ['plow', 'track']);
});

test('keyword hit outranks title overlap, which outranks no signal', () => {
  const order = rankOrder(REQ, [
    rec('none', 'Lunch rotation', [path('W1', 'Lunch')]),
    rec('title', 'Permit portal timeline', [path('W2', 'Something else')]),
    rec('kw', 'FAQ', [], true),
  ]);
  assert.deepEqual(order, ['kw', 'title', 'none']);
});

test('a page with no matching title is lifted by its linked work item summary', () => {
  const order = rankOrder(REQ, [
    rec('a', 'Printer fleet list', [path('W1', 'Printer leases')]),
    rec('b', 'Health check change record', [path('W2', 'Permit portal outage follow-up')]),
  ]);
  assert.deepEqual(order, ['b', 'a']);
});

test('a sibling on the same work item with a strong title lifts the page', () => {
  const order = rankOrder(REQ, [
    rec('a', 'Printer fleet list', [path('W9', 'Printers')]),
    rec('b', 'Lunch rotation', [path('W1', 'Post-incident review')]),
    rec('c', 'Permit portal outage timeline', [path('W1', 'Post-incident review')]),
  ]);
  assert.deepEqual(order, ['c', 'b', 'a']);
});

test('ties break by custodians, then paths, then input order', () => {
  const order = rankOrder('', [
    rec('one', 'A', [path('W1', '')]),
    rec('two-custodians', 'B', [path('W1', ''), path('W2', '', 'Mitch Davis')]),
    rec('two-paths', 'C', [path('W1', ''), path('W3', '')]),
    rec('one-again', 'D', [path('W4', '')]),
  ]);
  assert.deepEqual(order, ['two-custodians', 'two-paths', 'one', 'one-again']);
});

test('changes order only: every record comes back exactly once', () => {
  const recs = Array.from({ length: 30 }, (_, i) => rec(`r${i}`, i % 3 ? 'Permit page' : 'Other', [path(`W${i % 4}`, 'x')], i % 5 === 0));
  const order = rankOrder(REQ, recs);
  assert.equal(order.length, 30);
  assert.deepEqual([...order].sort(), recs.map(r => r.id).sort());
});

test('missing work item summary (unreadable item) scores 0 for that path, no crash', () => {
  assert.deepEqual(rankOrder(REQ, [rec('a', 'X', [path('W1', undefined)]), rec('b', 'Portal', [])]), ['b', 'a']);
});

test('adfText flattens a Jira description', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Records about' }, { type: 'text', text: 'the portal.' }] }] };
  assert.equal(adfText(adf), 'Records about the portal.');
  assert.equal(adfText(null), '');
  assert.equal(adfText('plain text'), 'plain text');
});

// The app module reproduces the published benchmark on the seeded corpus.
test('benchmark: labeled 25 of 25 and held-out 7 of 7 in the first ten', () => {
  assert.deepEqual(benchmark('labels'), { responsive: 25, top10: 25, score0: 0 });
  assert.deepEqual(benchmark('heldout'), { responsive: 7, top10: 7, score0: 0 });
});

test('benchmark: rewrites keep at least 9 in 10 in the first ten', () => {
  let top10 = 0, responsive = 0, score0 = 0;
  for (const rewrite of [0, 1]) for (const set of ['labels', 'heldout']) {
    const r = benchmark(set, { rewrite });
    top10 += r.top10; responsive += r.responsive; score0 += r.score0;
  }
  assert.equal(responsive, 64);
  assert.ok(top10 >= 58, `top10 ${top10} of 64`);
  assert.ok(score0 <= 6, `score0 ${score0} of 64`);
});
