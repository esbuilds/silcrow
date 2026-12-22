import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate, businessDaysLeft } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const load = f => JSON.parse(readFileSync(new URL(`../eval/${f}`, import.meta.url)));
const cases = load('clock-cases.json');
const ag = load('ag-cases.json');
const H = new Set(KY_HOLIDAYS.dates);

test('all labeled cases match', () => {
  const misses = cases.filter(c => dueDate(c.received, H, c.afterHours) !== c.due)
    .map(c => `${c.received}: want ${c.due}, got ${dueDate(c.received, H, c.afterHours)} (${c.why})`);
  assert.deepEqual(misses, []);
});

test('AG decisions: never later than the AG, and only the known early misses', () => {
  const rows = ag.map(c => ({ ord: c.ord, want: c.due, got: dueDate(c.received, H, c.afterHours) }));
  assert.deepEqual(rows.filter(r => r.got > r.want), [], 'clock gives a later deadline than the AG');
  // The AG skipped Lincoln's Birthday (24-ORD-058) and Washington's Birthday (25-ORD-082) here,
  // and counted both as business days in 26-ORD-173. The clock follows 26-ORD-173, one day early.
  assert.deepEqual(rows.filter(r => r.got !== r.want).map(r => r.ord),
    ['24-ORD-058', '24-ORD-058 (as submitted)', '25-ORD-082 (as submitted)', '26-ORD-214 (as submitted)']);
});

test('receipt rule: weekend, holiday and after-hours receipt move to the next business day, which is day zero', () => {
  assert.equal(dueDate('2026-05-09', H), '2026-05-18'); // 26-ORD-370: Saturday
  assert.equal(dueDate('2025-05-09', H, true), '2025-05-19'); // 25-ORD-214: Friday after hours
  assert.equal(dueDate('2025-05-09', H), '2025-05-16'); // same day, in hours
  // 26-ORD-214 skipped Good Friday (AG: Apr 13); 24-ORD-109 and 24-ORD-256 counted it. Both ways, so it counts: Apr 10.
  assert.equal(dueDate('2026-04-02', H, true), '2026-04-10');
});

test('25-ORD-345, the video opening case, stays at Aug 21 2025', () => {
  assert.equal(dueDate('2025-08-14', H), '2025-08-21');
});

test('businessDaysLeft counts down and goes negative after due', () => {
  assert.equal(businessDaysLeft('2026-04-06', '2026-04-13', H), 5);
  assert.equal(businessDaysLeft('2026-04-13', '2026-04-13', H), 0);
  assert.equal(businessDaysLeft('2026-04-15', '2026-04-13', H), -2); // 26-ORD-207: still no answer on Apr 15
});

// Personnel Cabinet lists (Personnel Memo 24-20 for 2025; personnel.ky.gov Holidays page for 2026 and 2027),
// minus Juneteenth and Good Friday. Product policy (v2.1): a day the AG has counted both ways in its decisions
// counts as a business day, so the clerk sees the earlier date. Good Friday: 26-ORD-214 against 24-ORD-109 and 24-ORD-256.
// Lincoln and Washington: 24-ORD-058 and 25-ORD-082 against 26-ORD-173. Juneteenth: 25-ORD-181 counted it.
test('closures match the published state office closures, minus days the AG has counted as business days', () => {
  const inYear = y => KY_HOLIDAYS.dates.filter(d => d.startsWith(y)).sort();
  assert.deepEqual(inYear('2025').filter(d => d > '2025-01-02'), ['2025-01-20', '2025-05-26', '2025-07-04', '2025-09-01',
    '2025-11-11', '2025-11-27', '2025-11-28', '2025-12-25', '2025-12-26']);
  assert.deepEqual(inYear('2026'), ['2026-01-01', '2026-01-02', '2026-01-19', '2026-05-25', '2026-07-03', '2026-09-07',
    '2026-11-11', '2026-11-26', '2026-11-27', '2026-12-24', '2026-12-25', '2026-12-31']);
  assert.deepEqual(inYear('2027'), ['2027-01-01', '2027-01-18', '2027-05-31', '2027-07-05', '2027-09-06',
    '2027-11-11', '2027-11-25', '2027-11-26', '2027-12-23', '2027-12-24', '2027-12-30', '2027-12-31']);
  assert.ok(H.has('2024-11-05'), 'presidential election day 2024 (KRS 2.190, 24-ORD-275)');
  assert.match(KY_HOLIDAYS.source, /KRS 18A\.190/);
});

test('v2.1 policy: days the AG has counted both ways are business days', () => {
  for (const d of ['2024-03-29', '2025-04-18', '2026-04-03', '2027-03-26', // Good Friday
    '2026-02-12', '2026-02-16', '2027-02-12', '2027-02-15', // Lincoln, Washington
    '2025-06-19', '2026-06-19', '2027-06-18']) // Juneteenth
    assert.ok(!H.has(d), d);
});
