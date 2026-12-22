// Each built jurisdiction's clock: golden cases from the statute's own words, the holiday table against the official
// calendar, and three properties over every received date 2024 to 2027. One test per jurisdiction per property.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jurisdiction, jurisdictionIds, dueDate, extendedDue, holidaysFor, holidaySet, daysLeft, isBuilt, counts } from '../src/clock/engine.js';

const addDay = d => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
const DATES = (() => { const out = []; for (let d = '2024-01-01'; d <= '2027-12-31'; d = addDay(d)) out.push(d); return out; })();
const weekend = d => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
const OPM = JSON.parse(readFileSync(new URL('../eval/jurisdictions/opm-federal-holidays.json', import.meta.url)));

// 5 U.S.C. 552(a)(6)(A)(i): "within 20 days (excepting Saturdays, Sundays, and legal public holidays) after the
// receipt". Counted by hand from the 5 U.S.C. 6103 days, each shown.
const FEDERAL_GOLDEN = [
  ['2026-12-14', '2027-01-13', 'Christmas (Fri Dec 25) and New Year (Fri Jan 1) skipped'],
  ['2027-06-14', '2027-07-14', 'Juneteenth falls on Saturday, observed Fri Jun 18; July 4 on Sunday, observed Mon Jul 5'],
  ['2026-05-09', '2026-06-08', 'Saturday receipt counts from Monday as day 1; Memorial Day (May 25) skipped'],
  ['2024-11-01', '2024-12-03', 'Veterans Day (Nov 11) and Thanksgiving (Nov 28) skipped'],
];

test('federal FOIA golden cases from 552(a)(6)(A)(i)', () => {
  const j = jurisdiction('us-federal');
  for (const [received, due, why] of FEDERAL_GOLDEN) {
    assert.equal(dueDate(j, received), due, why);
    assert.equal(dueDate(j, received, true), due, 'no after-hours rule in the statute: same date');
  }
});

test('federal FOIA unusual circumstances: ten more working days (552(a)(6)(B)(i))', () => {
  const j = jurisdiction('us-federal');
  assert.equal(extendedDue(j, '2026-12-14'), '2027-01-28'); // from Jan 13: MLK Day (Jan 18) skipped
  assert.equal(daysLeft(j, '2027-01-11', '2027-01-13'), 2);
  assert.equal(daysLeft(j, '2027-01-14', '2027-01-13'), -1);
});

// Review F2: 65 P.S. 67.902(b)(2)'s 30 days are a period under 1 Pa.C.S. 1908, so a last day on a weekend or holiday
// is omitted. OOR AP 2023-0949: the 30th day was Saturday May 27, 2023, and the extended date Tuesday May 30 (Sunday,
// then Memorial Day). A request received Thursday April 20, 2023 is first due Thursday April 27, the same 30th day.
test('Pennsylvania extension: a 30th day on a weekend or holiday rolls forward (1 Pa.C.S. 1908, OOR AP 2023-0949)', () => {
  const j = jurisdiction('pa');
  assert.ok(isBuilt(j), 'every Pennsylvania rule, 1908 included, verified against the official text');
  assert.equal(dueDate(j, '2023-04-20'), '2023-04-27');
  assert.equal(extendedDue(j, '2023-04-20'), '2023-05-30');
  assert.equal(extendedDue(j, '2023-04-19'), '2023-05-26', 'a 30th day on a Friday stays');
  assert.equal(extendedDue(j, '2023-04-20', false, ['2023-05-30']), '2023-05-30', "a clerk's closure day is not a 1908 holiday");
  for (const d of DATES) { const x = extendedDue(j, d); assert.ok(!weekend(x) && !holidaySet(j).has(x), `${d} -> ${x}`); }
});

test("the federal holiday table is OPM's published schedule, 2024 to 2027 (Inauguration Day, D.C. area only, left out)", () => {
  const j = jurisdiction('us-federal');
  for (const [y, { days }] of Object.entries(OPM.years)) {
    const want = [...new Set(days.filter(d => d.name !== 'Inauguration Day').map(d => d.date))].sort();
    assert.deepEqual(holidaysFor(j, Number(y)), want, y);
  }
});

// One test per property, each run over every built jurisdiction with a due date (so the README's static test count
// matches what node runs); the case counts per jurisdiction are in the failure messages and docs.
const BUILT = jurisdictionIds().map(jurisdiction).filter(counts); // every jurisdiction that gets a counted date (engine.counts)

test('every built jurisdiction: a due date never lands on a weekend or holiday, every received date 2024 to 2027', () => {
  assert.ok(BUILT.length >= 2);
  for (const j of BUILT) {
    if (j.clock.unit === 'calendar' && !j.clock.rollForward) continue;
    const H = holidaySet(j);
    for (const d of DATES) for (const after of [false, true]) { const due = dueDate(j, d, after); assert.ok(!weekend(due) && !H.has(due), `${j.id} ${d} ${after} -> ${due}`); }
  }
});

test('every built jurisdiction: the due date moves forward with the received date, never back', () => {
  for (const j of BUILT) for (const after of [false, true]) {
    let prev = '';
    for (const d of DATES) { const due = dueDate(j, d, after); assert.ok(due >= prev && due > d, `${j.id} ${d} ${after}: ${due} after ${prev}`); prev = due; }
  }
});

test('every built jurisdiction: after-hours receipt never makes the due date earlier', () => {
  for (const j of BUILT) for (const d of DATES) assert.ok(dueDate(j, d, true) >= dueDate(j, d, false), `${j.id} ${d}`);
});

test("the day-by-day trace ends on the engine's due date for every built jurisdiction, every date 2024 to 2027, in and after hours", async () => {
  const { dueTrace } = await import('../src/clock/engine.js');
  for (const j of BUILT) for (const d of DATES) for (const after of [false, true]) {
    const t = dueTrace(j, d, after);
    assert.equal(t.due, dueDate(j, d, after), `${j.id} ${d} ${after}`);
    assert.equal(t.counted.length, j.clock.count);
  }
  const t = dueTrace(jurisdiction('us-federal'), '2026-12-14');
  assert.deepEqual(t.skipped.filter(s => s.why !== 'weekend'), [{ date: '2026-12-25', why: 'Christmas Day' }, { date: '2027-01-01', why: "New Year's Day" }]);
  const ky = dueTrace(jurisdiction('ky'), '2026-05-09');
  assert.equal(ky.dayZero, '2026-05-11'); // 26-ORD-370: a Saturday request is received Monday
  assert.equal(ky.dayZeroReason, 'received on a closed day, so the next open day');
  assert.equal(dueTrace(jurisdiction('us-federal'), '2027-06-14').skipped.find(s => s.date === '2027-06-18').why, 'Juneteenth National Independence Day (observed)');
});
