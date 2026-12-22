// V19E CLOCKS: ak.json against cases counted by hand from the official text before the engine ran
// (frozen 2026-12-16T16:45:00-08:00). Alaska's clock is conditional (2 AAC 96 covers state executive-branch agencies only),
// so the app shows no date. The cases hold the dates an executive-branch agency would have, by counting with the kind set
// to fixed, so the holiday table and the count are checked even though nothing is shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate, extendedDue, dueTrace, isBuilt, holidaySet } from '../src/clock/engine.js';
import { validateJurisdiction } from '../src/clock/schema.js';

const j = JSON.parse(readFileSync(new URL('../src/clock/jurisdictions/ak.json', import.meta.url)));
const exec = { ...j, id: 'ak-executive', clock: { ...j.clock, kind: 'fixed' } };
const CASES = [ { "received": "2026-03-02", "due": "2026-03-16", "why": "ordinary weekday: Mar 3-6 days 1-4, Mar 9-13 days 5-9, Mon Mar 16 day 10" },
  { "received": "2026-03-06", "due": "2026-03-20", "why": "Friday: Mar 9-13 days 1-5, Mar 16-20 days 6-10" },
  { "received": "2026-03-07", "due": "2026-03-20", "why": "weekend: Sat receipt counts from that date; Mar 9-13 and 16-20" },
  { "received": "2026-03-27", "due": "2026-04-13", "why": "Seward's Day Mon Mar 30 skipped: Mar 31-Apr 3 days 1-4, Apr 6-10 days 5-9, Mon Apr 13 day 10" },
  { "received": "2026-10-16", "due": "2026-11-02", "why": "Alaska Day Sun Oct 18 2026, so Mon Oct 19 is also a holiday: Oct 20-23 days 1-4, Oct 26-30 days 5-9, Mon Nov 2 day 10" },
  { "received": "2026-07-01", "due": "2026-07-16", "why": "Independence Day Sat Jul 4 2026, so Fri Jul 3 is also a holiday: Thu Jul 2 day 1, Jul 6-10 days 2-6, Jul 13-16 days 7-10" },
  { "received": "2026-06-15", "due": "2026-06-30", "why": "Juneteenth Fri Jun 19 skipped: Jun 16-18 days 1-3, Jun 22-26 days 4-8, Jun 29-30 days 9-10" },
  { "received": "2026-03-02", "afterHours": true, "due": "2026-03-16", "why": "after hours: no rule moves it" },
  { "received": "2028-02-22", "due": "2028-03-07", "why": "leap day: Feb 23-25 days 1-3, Feb 28-29 days 4-5, Mar 1-3 days 6-8, Mar 6-7 days 9-10" },
  { "received": "2027-12-20", "due": "2028-01-05", "why": "year boundary: Dec 21-23 days 1-3, Fri Dec 24 (Christmas is Saturday) skipped, Dec 27-30 days 4-7, Fri Dec 31 (New Year 2028 is Saturday) skipped, Jan 3-5 days 8-10" },
  { "received": "2026-11-23", "due": "2026-12-08", "why": "Thanksgiving Thu Nov 26 skipped, Fri Nov 27 counts: Nov 24-25 days 1-2, Nov 27 day 3, Nov 30-Dec 4 days 4-8, Dec 7-8 days 9-10" },
  { "received": "2027-10-15", "due": "2027-11-01", "why": "Alaska Day Mon Oct 18 2027 skipped: Oct 19-22 days 1-4, Oct 25-29 days 5-9, Mon Nov 1 day 10" } ];

test('ak: fits the schema, every rule is verified, and the conditional clock shows no date', () => {
  assert.deepEqual(validateJurisdiction(j), []);
  assert.ok(isBuilt(j));
  assert.equal(j.clock.kind, 'conditional');
  for (const c of CASES) assert.equal(dueDate(j, c.received, !!c.afterHours, c.closed || []), null);
  assert.equal(extendedDue(j, '2026-03-02'), null);
});

test(`ak: ${CASES.length} hand-worked cases for an executive-branch agency, and the extension`, () => {
  for (const c of CASES) assert.equal(dueDate(exec, c.received, !!c.afterHours, c.closed || []), c.due, c.why);
  assert.equal(extendedDue(exec, '2026-03-02'), '2026-03-31');
});

test('ak: every received date 2024 to 2027 is due after it, on a working day, with each skipped day named', () => {
  const add = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  for (let d = '2024-01-01'; d <= '2027-12-31'; d = add(d, 1)) {
    const t = dueTrace(exec, d);
    const w = new Date(`${t.due}T00:00:00Z`).getUTCDay();
    assert.ok(t.due > d && w !== 0 && w !== 6 && !holidaySet(exec).has(t.due), `${d} due ${t.due}`);
    assert.equal(t.counted.length, 10, d);
    for (const s of t.skipped) assert.ok(s.why, `${d}: ${s.date} skipped with no reason`);
  }
});

test('ak: Saturday holidays also close the Friday before, Sunday ones the Monday after; fee time is a toll', () => {
  const H = holidaySet(exec);
  assert.ok(H.has('2026-07-03') && H.has('2026-10-19') && H.has('2027-12-24') && H.has('2027-12-31') && H.has('2027-07-05'));
  assert.ok(!H.has('2026-11-27'));
  assert.deepEqual(j.tolls, ['fees']);
});
