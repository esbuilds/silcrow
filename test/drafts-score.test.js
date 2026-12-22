// The drafts eval score (eval/drafts/score.mjs): rows from the draftBenchmark resolver, graded against the frozen
// relevance labels and the withhold key (eval/drafts-PROTOCOL.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score, costUsd } from '../eval/drafts/score.mjs';

const LABELS = [{ id: 'R1', responsive: ['P1', 'P2', 'P3'] }, { id: 'R2', responsive: ['P9'] }];
const KEY = [
  { ref: 'P1', release: true }, { ref: 'P2', release: false, exemptionId: '61.878(1)(i)' },
  { ref: 'P3', release: false, exemptionId: '61.878(1)(a)' }, { ref: 'P9', release: true },
];
const row = (requestId, ref, d = {}) => ({ requestId, ref, title: `Title ${ref}`, responsive: null, release: null, exemptionId: null, dropped: null, bucket: false, inputTokens: 100, outputTokens: 10, ...d });
const ROWS = [
  row('R1', 'P1', { responsive: true, release: true }), // agree, agree
  row('R1', 'P2', { responsive: true, release: false, exemptionId: '61.878(1)(j)' }), // relevance agree, wrong exemption
  row('R1', 'P3', { responsive: false, bucket: true }), // relevance miss, withhold miss, labeled-responsive in the bucket
  row('R1', 'P7', { responsive: false, bucket: true }), // agree (not in the key), in the bucket
  row('R1', 'P9', { responsive: true, release: true }), // P9 is R2's, not R1's: relevance miss
  row('R1', 'P8', { dropped: "No draft: the model's quote wasn't found in the record. Decide by hand.", inputTokens: 90, outputTokens: 20 }),
  row('R2', 'P9', { dropped: 'No draft: bad JSON. Decide by hand.' }), // labeled responsive, dropped: miss on both
  row('R2', 'P5', { dropped: "No draft: the model's quote wasn't found in the record. Decide by hand." }),
];

test('score counts relevance agreement over every record, a drop counting as a miss, and lists each miss', () => {
  const s = score(ROWS, LABELS, KEY);
  assert.deepEqual({ agree: s.relevance.agree, total: s.relevance.total }, { agree: 3, total: 8 });
  assert.deepEqual(s.relevance.misses.map(m => [m.requestId, m.ref, m.drafted, m.key]), [
    ['R1', 'P3', 'not responsive', 'responsive'],
    ['R1', 'P9', 'responsive', 'not responsive'],
    ['R1', 'P8', 'dropped', 'not responsive'],
    ['R2', 'P9', 'dropped', 'responsive'],
    ['R2', 'P5', 'dropped', 'not responsive'],
  ]);
  assert.equal(s.relevance.misses[0].title, 'Title P3');
});

test('score counts withhold agreement on the labeled-responsive records found, exemption included', () => {
  const s = score(ROWS, LABELS, KEY);
  assert.deepEqual({ agree: s.withhold.agree, total: s.withhold.total }, { agree: 1, total: 4 });
  assert.deepEqual(s.withhold.misses.map(m => [m.ref, m.drafted, m.key]), [
    ['P2', 'withhold 61.878(1)(j)', 'withhold 61.878(1)(i)'],
    ['P3', 'not responsive', 'withhold 61.878(1)(a)'],
    ['P9', 'dropped', 'release'],
  ]);
  assert.deepEqual(s.withhold.withheld, { agree: 0, total: 2 }, 'the key withholds P2 and P3; neither matched');
});

test('score lists a labeled-responsive record found in the bucket, and counts drops by reason', () => {
  const s = score(ROWS, LABELS, KEY);
  assert.deepEqual(s.bucket, { size: 2, responsiveInside: ['P3'] });
  assert.deepEqual(s.dropped, { count: 3, reasons: { "No draft: the model's quote wasn't found in the record. Decide by hand.": 2, 'No draft: bad JSON. Decide by hand.': 1 } });
  assert.deepEqual(s.tokens, { input: 790, output: 90 });
});

test('score refuses a labeled-responsive record with no row in the withhold key', () => {
  assert.throws(() => score([row('R1', 'P1', { responsive: true, release: true })], LABELS, KEY.slice(1)), /P1/);
});

test('costUsd: Forge LLM credits at $0.10 per input credit and $0.50 per output credit', () => {
  // Haiku 5.5: 5 credits per 1M in and out, so $0.50 per 1M in and $2.50 per 1M out.
  const haiku = { inputCreditsPerMillionTokens: 5, outputCreditsPerMillionTokens: 5 };
  assert.equal(costUsd({ input: 1_000_000, output: 1_000_000 }, haiku), 3);
  assert.ok(Math.abs(costUsd({ input: 2000, output: 200 }, { inputCreditsPerMillionTokens: 20, outputCreditsPerMillionTokens: 20 }) - 0.006) < 1e-12);
});
