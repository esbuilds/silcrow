// Judges use the app from Jan 5 to Feb 3, 2027. The sample's date range and the clock must still work then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAMPLE } from '../src/seed/sample.js';
import { dueDate } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const H = new Set(KY_HOLIDAYS.dates);

test('the sample scope covers the judging window, and the panel defaults match it', () => {
  assert.ok(SAMPLE.from <= '2026-11-21' && SAMPLE.to >= '2027-02-03', `${SAMPLE.from} to ${SAMPLE.to}`);
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.ok(panel.includes(`s?.from || '${SAMPLE.from}'`) && panel.includes(`s?.to || '${SAMPLE.to}'`));
});

test('the clock counts through the judging window, holidays included', () => {
  assert.ok(H.has('2027-01-18'), 'Martin Luther King Jr. Day 2027 is in the holiday set');
  assert.equal(dueDate('2027-01-15', H), '2027-01-25', 'Fri Jan 15: skips the weekend and Jan 18');
  assert.equal(dueDate('2027-02-01', H), '2027-02-08');
});

test('the holiday set from Dec 20, 2026 to Feb 10, 2027 is exactly the published days', () => {
  // Jan 1, 2027 is a Friday; the "plus one extra day" (KRS 18A.190(1)(a)) is Thu Dec 31 per personnel.ky.gov.
  const window = KY_HOLIDAYS.dates.filter(d => d >= '2026-12-20' && d <= '2027-02-10').sort();
  assert.deepEqual(window, ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-01-18']);
  assert.equal(dueDate('2026-12-22', H), '2027-01-04', 'Tue Dec 22: Dec 23, 28, 29, 30, then Jan 4');
});
