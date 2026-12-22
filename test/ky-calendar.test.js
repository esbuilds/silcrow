// The clock against Kentucky's published state holiday calendars, 2024 through 2027 (eval/ky-calendar/official.json).
// The oracle below is written from KRS 61.880(1) and those calendars only, not from src/clock/kentucky.js:
//   closed day: Saturday, Sunday, or a full-day closure on the Personnel Cabinet's list.
//   receipt: a request that arrives after hours or on a closed day is received on the next day that isn't closed.
//   due: the fifth day after receipt that isn't closed ("within five (5) days, excepting Saturdays, Sundays, and
//   legal holidays, after the receipt").
// Good Friday is a half day on every list, so offices are open that morning; the oracle counts it as a business day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const dir = new URL('../eval/ky-calendar/', import.meta.url);
const cal = JSON.parse(readFileSync(new URL('official.json', dir)));
const closedSet = new Set(Object.keys(cal.closed));
const clock = new Set(KY_HOLIDAYS.dates);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const words = iso => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const addDay = iso => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
const inRange = d => d >= '2024-01-01' && d <= '2027-12-31';

// Days the calendars close and the clock counts as business days, each with its reason. Every one makes the clock's
// date earlier, never later. Anything not listed here fails the test.
const KNOWN = {
  '2024-06-19': 'Juneteenth, counted as a business day by policy (25-ORD-181 counted June 19, 2025)',
  '2025-06-19': 'Juneteenth, policy as above',
  '2026-06-19': 'Juneteenth, policy as above',
  '2027-06-18': 'Juneteenth, policy as above',
  '2024-11-29': "Governor's extra Thanksgiving day for 2024, not in the clock's table",
  '2024-12-24': "Governor's extra Christmas day for 2024, not in the clock's table",
  '2024-12-31': "Governor's extra New Year's day for 2025, not in the clock's table",
};

test('every calendar date is in its source text, word for word', () => {
  for (const [kind, days] of [['closed', cal.closed], ['halfDay', cal.halfDay]])
    for (const [iso, [src]] of Object.entries(days)) {
      const text = readFileSync(new URL(cal.sources[src].file, dir), 'utf8').replace(/\s+/g, ' ');
      assert.ok(text.includes(words(iso)), `${kind} ${iso} not found as "${words(iso)}" in ${cal.sources[src].file}`);
    }
});

test("the clock's holiday table against the published calendars, 2024 to 2027", () => {
  const extra = [...clock].filter(d => inRange(d) && !closedSet.has(d));
  assert.deepEqual(extra, [], 'the clock skips a day state offices were open (that would make it later than the law)');
  const missing = [...closedSet].filter(d => !clock.has(d)).sort();
  assert.deepEqual(missing, Object.keys(KNOWN).sort());
  for (const d of Object.keys(cal.halfDay)) assert.ok(!clock.has(d), `Good Friday ${d} is a half day; the clock counts it`);
});

const isClosed = d => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w === 0 || w === 6 || closedSet.has(d); };
function oracle(received, afterHours) {
  let r = received;
  if (afterHours || isClosed(r)) { r = addDay(r); while (isClosed(r)) r = addDay(r); }
  let d = r;
  for (let n = 0; n < 5;) { d = addDay(d); if (!isClosed(d)) n++; }
  return d;
}

test('the oracle itself agrees with the AG on the fresh 2026 rulings', () => {
  const rows = JSON.parse(readFileSync(new URL('../eval/clock-fresh-ag.json', import.meta.url))).filter(r => r.kind === 'due');
  assert.ok(rows.length >= 4);
  for (const r of rows) assert.equal(oracle(r.received, r.afterHours), r.due, r.ord);
});

test('the clock over every received date 2024 to 2027, during and after hours, against the oracle', t => {
  const cases = [], earlier = [], later = [];
  for (let d = '2024-01-01'; d <= '2027-12-31'; d = addDay(d))
    for (const afterHours of [false, true]) {
      const want = oracle(d, afterHours), got = dueDate(d, clock, afterHours);
      cases.push(d);
      if (got > want) later.push(`${d}${afterHours ? ' after hours' : ''}: clock ${got}, oracle ${want}`);
      if (got < want) earlier.push({ d, afterHours, got, want });
    }
  assert.equal(cases.length, 2922);
  assert.deepEqual(later, [], 'the clock gave a later date than the calendars allow');
  // Every earlier date has a known day in its window, between the received date and the oracle's due date.
  const unexplained = earlier.filter(e => !Object.keys(KNOWN).some(k => k >= e.d && k <= e.want));
  assert.deepEqual(unexplained, []);
  t.diagnostic(`${cases.length - earlier.length} of ${cases.length} received dates match the oracle; ${earlier.length} earlier, all from the ${Object.keys(KNOWN).length} known days; 0 later`);
});
