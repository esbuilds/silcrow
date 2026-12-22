// V19E CLOCKS: nh.json against cases counted by hand from the official text before the engine ran
// (frozen 2026-12-16T16:36:00-08:00, except Thanksgiving week, recounted 2026-12-17 when the clock began counting the day after; the source package and reviewer notes are kept outside the repo with the lane handoff).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate, extendedDue, dueTrace, isBuilt, holidaySet } from '../src/clock/engine.js';
import { validateJurisdiction } from '../src/clock/schema.js';

// Read the file itself, not index.js: CODE regenerates index.js at merge.
const j = JSON.parse(readFileSync(new URL('../src/clock/jurisdictions/nh.json', import.meta.url)));
const CASES = [ { "received": "2026-03-02", "due": "2026-03-09", "why": "ordinary weekday: Mar 3-6 days 1-4, Mon Mar 9 day 5" },
  { "received": "2026-03-06", "due": "2026-03-13", "why": "Friday: Mar 9-13 days 1-5" },
  { "received": "2026-03-07", "due": "2026-03-13", "why": "weekend: Sat request counts from the date received; Mar 9-13 days 1-5" },
  { "received": "2026-05-21", "due": "2026-05-29", "why": "holiday: Fri May 22 day 1, Memorial Day Mon May 25 skipped, May 26-29 days 2-5" },
  { "received": "2026-07-01", "due": "2026-07-09", "why": "observed Saturday holiday: Thu Jul 2 day 1, Fri Jul 3 closed (Independence Day observed), Jul 6-9 days 2-5" },
  { "received": "2027-06-30", "due": "2027-07-08", "why": "observed Sunday holiday: Jul 1-2 days 1-2, Mon Jul 5 closed (Independence Day observed), Jul 6-8 days 3-5" },
  { "received": "2026-10-09", "due": "2026-10-16", "why": "Columbus Day open: offices stay open Mon Oct 12 (day 1), Oct 13-16 days 2-5" },
  { "received": "2026-06-17", "due": "2026-06-24", "why": "Juneteenth open: Jun 18 day 1, Fri Jun 19 day 2, Jun 22-24 days 3-5" },
  { "received": "2026-03-02", "afterHours": true, "due": "2026-03-09", "why": "after hours: no rule moves it, same as an ordinary Monday" },
  { "received": "2026-03-02", "closed": [ "2026-03-03" ], "due": "2026-03-10", "why": "closure: office closed Tue Mar 3; Mar 4-6 days 1-3, Mar 9-10 days 4-5" },
  { "received": "2028-02-28", "due": "2028-03-06", "why": "leap day: Tue Feb 29 day 1, Mar 1-3 days 2-4, Mon Mar 6 day 5" },
  { "received": "2024-02-26", "due": "2024-03-04", "why": "leap day 2024: Feb 27-29 and Mar 1 days 1-4, Mon Mar 4 day 5" },
  { "received": "2027-12-27", "due": "2028-01-04", "why": "year boundary: Dec 28-30 days 1-3, Fri Dec 31 closed (New Year 2028 observed), Jan 3-4 days 4-5" },
  { "received": "2026-11-24", "due": "2026-12-02", "why": "Thanksgiving: Wed Nov 25 day 1, Thu Nov 26 closed, Fri Nov 27 day 2 (a State closure a local body can work through), Nov 30-Dec 2 days 3-5" },
  { "received": "2027-12-21", "due": "2027-12-29", "why": "Christmas observed Fri Dec 24: Dec 22-23 days 1-2, Dec 24 closed, Dec 27-29 days 3-5" },
  { "received": "2026-11-02", "due": "2026-11-09", "why": "election day open: Tue Nov 3 day 1 (not on the executive list), Nov 4-6 days 2-4, Mon Nov 9 day 5" },
  { "received": "2026-01-19", "due": "2026-01-26", "why": "received on a holiday (MLK Day): counts from that date; Jan 20-23 days 1-4, Mon Jan 26 day 5" } ];

test('nh: fits the schema and every rule is verified', () => {
  assert.deepEqual(validateJurisdiction(j), []);
  assert.ok(isBuilt(j), j.rules.filter(r => r.status !== 'verified').map(r => r.id).join(', '));
});

test(`nh: ${CASES.length} hand-worked cases`, () => {
  for (const c of CASES) assert.equal(dueDate(j, c.received, !!c.afterHours, c.closed || []), c.due, c.why);
});

test('nh: every received date 2024 to 2027 is due after it, on an open day, with each skipped day named', () => {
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

test('nh: no counted extension; the delay notice is an event with no date', () => {
  assert.equal(extendedDue(j, '2026-03-02'), null);
  assert.deepEqual(j.events.map(e => e.kind), ['delay notice']);
});

test("nh: the holiday table equals the Division of Personnel's 2026 and 2027 lists, less the day after Thanksgiving", () => {
  const H = [...holidaySet(j)];
  assert.deepEqual(H.filter(d => d.startsWith('2026-')), ['2026-01-01', '2026-01-19', '2026-02-16', '2026-05-25', '2026-07-03', '2026-09-07', '2026-11-11', '2026-11-26', '2026-12-25']);
  assert.deepEqual(H.filter(d => d.startsWith('2027-')), ['2027-01-01', '2027-01-18', '2027-02-15', '2027-05-31', '2027-07-05', '2027-09-06', '2027-11-11', '2027-11-25', '2027-12-24', '2027-12-31']);
});
