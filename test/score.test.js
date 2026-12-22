import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score, table } from '../eval/score.js';

const nine = Array.from({ length: 9 }, (_, i) => `P${i}`);
const labels = [{ id: 'R1', responsive: nine }];

test('perfect set gives recall 1 and precision 1', () => {
  const [g] = score(labels, [{ requestId: 'R1', graph: nine, keyword: [] }]).filter(r => r.method === 'graph');
  assert.equal(g.recall, 1);
  assert.equal(g.precision, 1);
  assert.deepEqual(g.misses, []);
});

test('one miss gives recall 8/9 and lists the miss', () => {
  const [g] = score(labels, [{ requestId: 'R1', graph: nine.slice(1), keyword: [] }]).filter(r => r.method === 'graph');
  assert.equal(g.recall, 8 / 9);
  assert.deepEqual(g.misses, ['P0']);
});

test('empty result gives recall 0 and precision n/a, not NaN', () => {
  const [k] = score(labels, [{ requestId: 'R1', graph: nine, keyword: [] }]).filter(r => r.method === 'keyword');
  assert.equal(k.recall, 0);
  assert.equal(k.precision, 'n/a');
});

test('union is graph plus keyword, deduped, and false positives are listed', () => {
  const rows = score(labels, [{ requestId: 'R1', graph: ['P0', 'P1', 'X1'], keyword: ['P1', 'P2', 'X2'] }]);
  const u = rows.find(r => r.method === 'union');
  assert.equal(u.found, 5);
  assert.equal(u.recall, 3 / 9);
  assert.deepEqual(u.falsePositives.sort(), ['X1', 'X2']);
});

test('table prints one row per request and method plus totals', () => {
  const t = table(score(labels, [{ requestId: 'R1', graph: nine, keyword: ['P0'] }]));
  assert.match(t, /\| R1 \| graph \| 9 of 9 \| 9 of 9 \|/);
  assert.match(t, /\| all \| keyword \| 1 of 9 \|/);
});

test('a rest row appears only when a result has a rest list, and union stays graph plus keyword', () => {
  const without = score(labels, [{ requestId: 'R1', graph: nine, keyword: ['P0'] }]);
  assert.deepEqual(without.map(r => r.method), ['graph', 'keyword', 'union']);
  assert.doesNotMatch(table(without), /rest/);

  const rows = score(labels, [{ requestId: 'R1', graph: ['P0'], keyword: ['P1'], rest: ['P0', 'P2', 'X1'] }]);
  assert.deepEqual(rows.map(r => r.method), ['graph', 'keyword', 'union', 'rest']);
  assert.equal(rows.find(r => r.method === 'union').found, 2);
  const t = table(rows);
  assert.match(t, /\| R1 \| rest \| 2 of 9 \| 2 of 3 \|/);
  assert.match(t, /\| all \| rest \| 2 of 9 \| 2 of 3 \|/);
});

test('recorded runs split: labeled 17 graph only, 6 both, 2 keyword only; held out 4, 2, 1', async () => {
  const { split } = await import('../eval/score.js');
  const { readFileSync } = await import('node:fs');
  const read = f => JSON.parse(readFileSync(new URL(`../eval/${f}`, import.meta.url)));
  assert.deepEqual(split(read('labels.json'), read('results/2026-11-14-labels.json').requests),
    { graphOnly: 17, both: 6, keywordOnly: 2, neither: 0 });
  assert.deepEqual(split(read('heldout.json'), read('results/2026-11-14-heldout.json').requests),
    { graphOnly: 4, both: 2, keywordOnly: 1, neither: 0 });
});
