// The Chicago FOIA log score (eval/clock-chicago): the counting labels on hand-worked dates, then the whole score
// rerun offline from the frozen file. The file may hold a row id, a dataset id and two dates, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cause, excluded, scoreRow, run } from '../eval/clock-chicago/score.mjs';

const read = f => readFileSync(new URL(`../eval/clock-chicago/${f}`, import.meta.url), 'utf8');

test('Chicago log scorer: verdicts and causes on dates counted by hand', () => {
  const at = (received, due) => { const s = scoreRow({ received, due }); return [s.ours, s.verdict, s.cause?.split(':')[0] ?? null]; };
  assert.deepEqual(at('2026-06-01', '2026-06-08'), ['2026-06-08', 'exact', null]);
  assert.deepEqual(at('2025-11-24', '2025-12-02'), ['2025-12-03', 'later', 'holiday list'], 'the city works the Friday after Thanksgiving');
  assert.deepEqual(at('2024-11-01', '2024-11-08'), ['2024-11-12', 'later', 'holiday list'], 'the city works Election Day; Nov 11 is closed for both');
  assert.deepEqual(at('2026-02-27', '2026-03-09'), ['2026-03-06', 'earlier', 'holiday list'], 'Pulaski Day, March 2');
  assert.deepEqual(at('2026-06-06', '2026-06-15'), ['2026-06-12', 'earlier', 'receipt on a closed day'], 'a Saturday');
  assert.deepEqual(at('2026-06-01', '2026-06-09'), ['2026-06-08', 'earlier', 'receipt moved']);
  assert.deepEqual(at('2026-06-01', '2026-06-05'), ['2026-06-08', 'later', 'day of receipt counted as day one']);
  assert.deepEqual(at('2026-05-20', '2026-05-27'), ['2026-05-28', 'later', 'five weekdays, a holiday not skipped'], 'Memorial Day, May 25, counted');
  assert.equal(cause('2026-07-06', '2026-07-20').slice(0, 3), 'ten');
  assert.equal(cause('2026-07-06', '2026-08-04').slice(0, 2), '21');
  assert.equal(cause('2026-07-06', '2026-07-06'), 'due the day it was received');
  const why = (received, due) => excluded({ row: 'x', received, due }, new Set(), '2026-12-17');
  assert.equal(why('2026-06-01', ''), 'blank or unreadable date');
  assert.equal(why('2026-06-02', '2026-06-01'), 'due before received');
  assert.equal(why('2026-06-01', '2028-06-01'), 'due more than a year after received');
  assert.equal(why('3021-06-01', '3021-06-08'), 'received after the day the data was frozen');
  assert.equal(why('2026-06-01', '2026-06-08'), null);
});

test('Chicago log data: hash as frozen, ids and dates only, and the published score reproduced', () => {
  const data = read('data.csv'), want = read('freeze.sha256').split('\n').find(l => l.endsWith('/data.csv')).split(' ')[0];
  assert.equal(createHash('sha256').update(data).digest('hex'), want);
  const bad = data.trim().split('\n').slice(1).filter(l => !/^row-[\w.~-]{14},\w{4}-\w{4},(\d{4}-\d\d-\d\d)?,(\d{4}-\d\d-\d\d)?$/.test(l));
  assert.equal(bad.length, 0);
  assert.equal(run(), read('score-output.txt').trimEnd());
});
