// New York: five business days, with the day of receipt counted as day one (Public Officers Law 89(3)(a); Committee on
// Open Government, FOIL-AO-17063 and FOIL-AO-19879). The hand-counted dates are in eval/jurisdictions/golden/ny.json and
// run in state-clocks.test.js. This file checks the setting that counts day one, against its own count.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jurisdiction, jurisdictionIds, dueDate, extendedDue, dueTrace, offered, counts } from '../src/clock/engine.js';
import { law, dueOf, traceOf } from '../src/clock/law.js';
import { validateJurisdiction } from '../src/clock/schema.js';
import { kindsFor } from '../src/ledger/clockevents.js';

const ny = jurisdiction('ny');
const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const CAL = JSON.parse(readFileSync(new URL('../eval/jurisdictions/calendars/ny.json', import.meta.url)));
const closedDays = new Set(Object.values(CAL.years).flatMap(y => y.dates).filter(d => !CAL.openForLocalBodies.dates.includes(d)));
const ledger = (received, more = {}) => ({ requestKey: 'REC-1', jurisdiction: 'ny', received, records: {}, runs: [], ...more });

test('New York: every received date 2024 to 2027 is the fifth open day, counting the first open day as one, and the trace shows it', () => {
  for (let d = '2024-01-01'; d <= '2027-12-01'; d = plus(d, 1)) for (const after of [false, true]) for (const closed of [[], [plus(d, 2)], [d, plus(d, 1)]]) {
    const open = x => new Date(`${x}T00:00:00Z`).getUTCDay() % 6 !== 0 && !closedDays.has(x) && !closed.includes(x);
    const days = [];
    for (let x = after ? plus(d, 1) : d; days.length < 5; x = plus(x, 1)) if (open(x)) days.push(x);
    const t = dueTrace(ny, d, after, closed), at = `${d} after=${after} closed=${closed}`;
    assert.equal(dueDate(ny, d, after, closed), days[4], at);
    assert.deepEqual(t.counted, days, at);
    assert.ok(t.dayOne && t.dayZero === days[0] && t.due === days[4], at);
    assert.equal(t.skipped.length + t.counted.length, (Date.parse(days[4]) - Date.parse(after ? plus(d, 1) : d)) / 864e5 + 1, `${at}: every day is counted or skipped once`);
  }
});

test('New York: no date is counted for the approximate date, and the lines say how the five days run', () => {
  assert.deepEqual(validateJurisdiction(ny), []);
  assert.ok(offered(ny) && counts(ny));
  assert.equal(ny.extension, undefined);
  assert.equal(extendedDue(ny, '2026-12-21'), null);
  assert.deepEqual(kindsFor(ledger('2026-12-21')), ['agency-closure', 'emergency-closure']);
  const line = law(ny).panelLine('2025-01-17', false);
  assert.ok(line.startsWith('Five business days from receipt on 2025-01-17, under Public Officers Law 89(3)(a). The day a request arrives counts as the first business day'), line);
  assert.match(line, /The law sets no number of days for that date, so none is counted here\.$/);
  assert.equal(law(ny).gives('2025-01-23'), 'Public Officers Law 89(3)(a) gives the agency five business days, ending 2025-01-23, to acknowledge the request.');
  assert.equal(law(ny).panelPolicy, "New York lists Martin Luther King, Jr. Day, Lincoln's Birthday and Election Day as legal holidays. The clock counts all three as business days, because an office can be open on them, so the date can be early. An office that was closed on one of them can enter it as a closure. Not legal advice. The clerk makes every decision.");
  const closure = ledger('2025-01-17', { clockEvents: [{ kind: 'agency-closure', from: '2025-01-20', to: '2025-01-20', note: 'Closed for the holiday.' }] });
  assert.equal(dueOf(closure), '2025-01-24', 'an office that closed on the King holiday enters it');
  assert.equal(traceOf(closure).skipped.at(-1).why, 'Office closed: Closed for the holiday.');
});

test('only New York counts the day of receipt, and the schema refuses the setting where day one might be a closed day', () => {
  for (const id of jurisdictionIds()) if (id !== 'ny') {
    const j = jurisdiction(id);
    for (const r of [j.receipt, ...(j.versions || []).map(v => v.receipt)]) assert.equal(r?.receiptIsDayOne, undefined, id);
    assert.ok(!('dayOne' in (dueTrace(j, '2026-12-17') || {})), id);
  }
  const bad = change => { const j = structuredClone(ny); change(j); return validateJurisdiction(j).some(e => e.startsWith('receipt.receiptIsDayOne')); };
  assert.ok(bad(j => { j.receipt.closedDayMovesDayZero = false; }));
  assert.ok(bad(j => { j.receipt.afterHoursNextDay = false; }));
  assert.ok(bad(j => { j.clock.unit = 'calendar'; }));
  assert.ok(bad(j => { j.receipt.receiptIsDayOne = 'yes'; }));
});
