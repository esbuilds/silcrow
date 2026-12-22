// V19E CLOCKS: ma.json against cases counted by hand from the official text before the engine ran
// (frozen 2026-12-16T16:32:00-08:00; the source package and reviewer notes are kept outside the repo with the lane handoff).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate, extendedDue, dueTrace, isBuilt, holidaySet } from '../src/clock/engine.js';
import { validateJurisdiction } from '../src/clock/schema.js';

// Read the file itself, not index.js: CODE regenerates index.js at merge.
const j = JSON.parse(readFileSync(new URL('../src/clock/jurisdictions/ma.json', import.meta.url)));
const CASES = [ { "received": "2026-03-02", "due": "2026-03-16", "why": "ordinary weekday: Mon receipt; Mar 3-6 are days 1-4, Mar 9-13 days 5-9, Mon Mar 16 day 10" },
  { "received": "2026-03-06", "due": "2026-03-20", "why": "Friday receipt; Mar 9-13 days 1-5, Mar 16-20 days 6-10; Evacuation Day (Tue Mar 17) counts because Suffolk offices must stay open" },
  { "received": "2026-03-07", "due": "2026-03-23", "why": "weekend: Sat receipt deemed received Mon Mar 9 (32.06(2)(e)); Mar 10-13 days 1-4, Mar 16-20 days 5-9, Mon Mar 23 day 10" },
  { "received": "2026-04-17", "due": "2026-05-04", "why": "holiday: Fri receipt; Patriots' Day Mon Apr 20 skipped; Apr 21-24 days 1-4, Apr 27-May 1 days 5-9, Mon May 4 day 10" },
  { "received": "2026-01-19", "due": "2026-02-03", "why": "received on a holiday (MLK Day): deemed received Tue Jan 20; Jan 21-23 days 1-3, Jan 26-30 days 4-8, Feb 2-3 days 9-10" },
  { "received": "2027-07-01", "due": "2027-07-16", "why": "observed holiday: Independence Day is Sun Jul 4 2027, so Mon Jul 5 is the legal holiday; Fri Jul 2 day 1, Jul 6-9 days 2-5, Jul 12-16 days 6-10" },
  { "received": "2026-07-02", "due": "2026-07-16", "why": "Saturday holiday closes nothing: Jul 4 2026 is a Saturday and c. 4 s. 7 moves only Sunday dates, so Fri Jul 3 is day 1; Jul 6-10 days 2-6, Jul 13-16 days 7-10" },
  { "received": "2026-03-02", "afterHours": true, "due": "2026-03-16", "why": "after hours: no rule moves an after-hours request, so the same as an ordinary Mon receipt" },
  { "received": "2026-03-02", "closed": [ "2026-03-04" ], "due": "2026-03-17", "why": "closure: office unexpectedly closed Wed Mar 4 (storm); Mar 3 day 1, Mar 5-6 days 2-3, Mar 9-13 days 4-8, Mar 16-17 days 9-10" },
  { "received": "2028-02-23", "due": "2028-03-08", "why": "leap day: Wed receipt; Thu Feb 24 day 1, Fri Feb 25 day 2, Mon Feb 28 day 3, Tue Feb 29 day 4, Mar 1-3 days 5-7, Mar 6-8 days 8-10 (Washington's Birthday was Feb 21)" },
  { "received": "2024-02-27", "due": "2024-03-12", "why": "leap day 2024: Tue receipt; Feb 28, Feb 29, Mar 1 days 1-3, Mar 4-8 days 4-8, Mar 11-12 days 9-10" },
  { "received": "2026-12-21", "due": "2027-01-06", "why": "year boundary: Mon receipt; Dec 22-24 days 1-3, Christmas Fri Dec 25 skipped, Dec 28-31 days 4-7, New Year's Day Fri Jan 1 2027 skipped, Jan 4-6 days 8-10" },
  { "received": "2026-11-23", "due": "2026-12-08", "why": "Thanksgiving: Nov 24-25 days 1-2, Thanksgiving Thu Nov 26 skipped, Fri Nov 27 is not a legal holiday (day 3), Nov 30-Dec 4 days 4-8, Dec 7-8 days 9-10" },
  { "received": "2027-12-22", "due": "2028-01-05", "why": "Saturday Christmas and Saturday New Year: Dec 25 2027 and Jan 1 2028 fall on Saturday, no weekday closes; Dec 23-24 days 1-2, Dec 27-31 days 3-7, Jan 3-5 days 8-10" } ];

test('ma: fits the schema and every rule is verified', () => {
  assert.deepEqual(validateJurisdiction(j), []);
  assert.ok(isBuilt(j), j.rules.filter(r => r.status !== 'verified').map(r => r.id).join(', '));
});

test(`ma: ${CASES.length} hand-worked cases`, () => {
  for (const c of CASES) assert.equal(dueDate(j, c.received, !!c.afterHours, c.closed || []), c.due, c.why);
});

test('ma: every received date 2024 to 2027 is due after it, on an open day, with each skipped day named', () => {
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

test('ma: no counted extension, and the agency or municipality limits show only as events', () => {
  assert.equal(extendedDue(j, '2026-03-02'), null);
  assert.deepEqual(j.events.map(e => e.rule), ['timeframe', 'petition']);
});

test('ma: Sunday date holidays move to Monday, Saturday ones close nothing, Suffolk-only days stay open', () => {
  const H = holidaySet(j);
  assert.ok(H.has('2027-07-05') && !H.has('2027-07-04'));
  assert.ok(!H.has('2026-07-03') && !H.has('2027-06-18') && !H.has('2027-12-24') && !H.has('2027-12-31'));
  assert.ok(!H.has('2026-03-17') && !H.has('2026-06-17') && !H.has('2026-11-27'));
});
