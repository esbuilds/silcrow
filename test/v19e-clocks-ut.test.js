// V19E CLOCKS: ut.json against cases counted by hand from the official text before the engine ran
// (frozen 2026-12-16T16:40:00-08:00; the source package and reviewer notes are kept outside the repo with the lane handoff).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate, extendedDue, dueTrace, isBuilt, holidaySet } from '../src/clock/engine.js';
import { validateJurisdiction } from '../src/clock/schema.js';

// Read the file itself, not index.js: CODE regenerates index.js at merge.
const j = JSON.parse(readFileSync(new URL('../src/clock/jurisdictions/ut.json', import.meta.url)));
const CASES = [ { "received": "2026-03-02", "due": "2026-03-16", "why": "ordinary weekday: Mar 3-6 days 1-4, Mar 9-13 days 5-9, Mon Mar 16 day 10" },
  { "received": "2026-03-06", "due": "2026-03-20", "why": "Friday: Mar 9-13 days 1-5, Mar 16-20 days 6-10" },
  { "received": "2026-03-07", "due": "2026-03-20", "why": "weekend: Sat receipt counts from that date; Mar 9-13 days 1-5, Mar 16-20 days 6-10" },
  { "received": "2026-06-10", "due": "2026-06-25", "why": "Juneteenth 2026 (Fri Jun 19) is observed Mon Jun 15: Jun 11-12 days 1-2, Jun 15 skipped, Jun 16-19 days 3-6, Jun 22-25 days 7-10" },
  { "received": "2027-07-16", "due": "2027-08-02", "why": "observed Saturday holiday: Pioneer Day Sat Jul 24 2027 is observed Fri Jul 23; Jul 19-22 days 1-4, Jul 23 skipped, Jul 26-30 days 5-9, Mon Aug 2 day 10" },
  { "received": "2027-06-14", "due": "2027-06-29", "why": "2027 Juneteenth rule: Sat Jun 19 observed Fri Jun 18; Jun 15-17 days 1-3, Jun 18 skipped, Jun 21-25 days 4-8, Jun 28-29 days 9-10" },
  { "received": "2026-07-01", "due": "2026-07-16", "why": "Independence Day Sat Jul 4 2026 observed Fri Jul 3: Thu Jul 2 day 1, Jul 3 skipped, Jul 6-10 days 2-6, Jul 13-16 days 7-10" },
  { "received": "2027-03-22", "due": "2027-04-05", "why": "Good Friday (Mar 26 2027) counted as a business day: Mar 23-26 days 1-4, Mar 29-Apr 2 days 5-9, Mon Apr 5 day 10" },
  { "received": "2026-03-02", "afterHours": true, "due": "2026-03-16", "why": "after hours: no rule moves it, same as an ordinary Monday" },
  { "received": "2026-03-02", "closed": [ "2026-03-05" ], "due": "2026-03-17", "why": "closure Thu Mar 5: Mar 3-4 days 1-2, Mar 6 day 3, Mar 9-13 days 4-8, Mar 16-17 days 9-10" },
  { "received": "2028-02-22", "due": "2028-03-07", "why": "leap day: Feb 23-25 days 1-3, Feb 28-29 days 4-5, Mar 1-3 days 6-8, Mar 6-7 days 9-10" },
  { "received": "2024-02-26", "due": "2024-03-11", "why": "leap day 2024: Feb 27-29 and Mar 1 days 1-4, Mar 4-8 days 5-9, Mon Mar 11 day 10" },
  { "received": "2027-12-20", "due": "2028-01-05", "why": "year boundary: Dec 21-23 days 1-3, Fri Dec 24 (Christmas observed) skipped, Dec 27-30 days 4-7, Fri Dec 31 (New Year 2028 observed) skipped, Jan 3-5 days 8-10" },
  { "received": "2026-10-09", "due": "2026-10-26", "why": "Columbus Day Mon Oct 12 skipped: Oct 13-16 days 1-4, Oct 19-23 days 5-9, Mon Oct 26 day 10" },
  { "received": "2026-11-23", "due": "2026-12-08", "why": "Thanksgiving: Nov 24-25 days 1-2, Thu Nov 26 skipped, Fri Nov 27 is not a holiday (day 3), Nov 30-Dec 4 days 4-8, Dec 7-8 days 9-10" },
  { "received": "2026-01-19", "due": "2026-02-02", "why": "received on a holiday (MLK Day): counts from that date; Jan 20-23 days 1-4, Jan 26-30 days 5-9, Mon Feb 2 day 10" },
  { "received": "2024-06-12", "due": "2024-06-26", "why": "2024: the pre-2026 text of 63G-1-301 wasn't checked, so no Juneteenth day is skipped (the earlier date, per the blind review's case 17): Jun 13-14, 17-21, 24-26" } ];

test('ut: fits the schema and every rule is verified', () => {
  assert.deepEqual(validateJurisdiction(j), []);
  assert.ok(isBuilt(j), j.rules.filter(r => r.status !== 'verified').map(r => r.id).join(', '));
});

test(`ut: ${CASES.length} hand-worked cases`, () => {
  for (const c of CASES) assert.equal(dueDate(j, c.received, !!c.afterHours, c.closed || []), c.due, c.why);
});

test('ut: every received date 2024 to 2027 is due after it, on an open day, with each skipped day named', () => {
  const add = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  for (let d = '2024-01-01'; d <= '2027-12-31'; d = add(d, 1)) {
    const t = dueTrace(j, d);
    assert.ok(t.due > d, d);
    const w = new Date(`${t.due}T00:00:00Z`).getUTCDay();
    assert.ok(w !== 0 && w !== 6 && !holidaySet(j).has(t.due), `${d} due ${t.due}`);
    assert.equal(t.counted.length, j.clock.count, d);
    for (const s of t.skipped) assert.ok(s.why, `${d}: ${s.date} skipped with no reason`);
  }
});

test('ut: no counted extension; expedited and extraordinary-circumstance limits show only as events', () => {
  assert.equal(extendedDue(j, '2026-03-02'), null);
  assert.deepEqual(j.events.map(e => e.rule), ['expedited', 'extraordinary']);
});

test('ut: Juneteenth is the third Monday of June in 2026, June 19 with the weekend shift from 2027, and not skipped before 2026', () => {
  const H = holidaySet(j);
  assert.ok(!H.has('2024-06-17') && !H.has('2024-06-19') && !H.has('2025-06-16') && H.has('2026-06-15') && !H.has('2026-06-19'));
  assert.ok(H.has('2027-06-18') && !H.has('2027-06-21') && H.has('2027-07-23') && H.has('2027-12-31'));
  assert.ok(!H.has('2027-03-26'), 'Good Friday counted as a business day');
});
