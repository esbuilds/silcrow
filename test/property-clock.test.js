// Property tests for the records-request clock (lane Q, EXTRACTION #50). fast-check on node's test runner, fixed seeds.
// Expected dates come from an oracle written here from the statutes and the official calendars only:
//   Kentucky: KRS 61.880(1) and the Personnel Cabinet's lists (eval/ky-calendar/official.json); receipt after hours or
//             on a closed day counts from the next open day (26-ORD-370).
//   Federal:  5 U.S.C. 552(a)(6)(A)(i), OPM's published holiday schedule (eval/jurisdictions/opm-federal-holidays.json);
//             the clock counts from the date received; unusual circumstances add ten working days (552(a)(6)(B)(i)).
// The oracle does its own calendar arithmetic on day numbers (no Date), so it shares nothing with src/clock.
// Run counts: RUNS per property, printed at the end, and recorded in eval/results/2026-12-1x-mutation.md.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { jurisdiction, jurisdictionIds, jurisdictionList, dueDate, extendedDue, dueTrace, dayZero, daysLeft, counts, isBuilt, holidaysFor, holidayName, clockLength, offered, easter } from '../src/clock/engine.js';
import { law, lawOf, dueOf, traceOf, jurisdictionOf } from '../src/clock/law.js';

const SEED = 20261215, RUNS = 1000;
const ran = {};
const check = (name, prop, runs = RUNS) => { fc.assert(prop, { seed: SEED, numRuns: runs }); ran[name] = runs; };
after(() => console.log(`[property-clock] seed ${SEED}; ${Object.keys(ran).length} properties; generated runs: ${Object.values(ran).reduce((a, b) => a + b, 0)}`));

// Day numbers (days since 1970-01-01) to and from YYYY-MM-DD, after H. Hinnant's civil calendar algorithms.
function toDay(s) {
  let [y, m, d] = s.split('-').map(Number);
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400), yoe = y - era * 400, doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}
function fromDay(z) {
  z += 719468;
  const era = Math.floor(z / 146097), doe = z - era * 146097, yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp + (mp < 10 ? 3 : -9), y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const plus = (s, n) => fromDay(toDay(s) + n);
const isWeekend = s => { const w = ((toDay(s) % 7) + 7) % 7; return w === 2 || w === 3; }; // day 0, 1970-01-01, was a Thursday: 2 is Saturday, 3 Sunday

// Official closed days. Kentucky's clock counts a few listed days as business days on purpose (test/ky-calendar.test.js
// names each with its source); the oracle follows the same written policy so it checks everything else.
const KY_POLICY_OPEN = ['2024-06-19', '2025-06-19', '2026-06-19', '2027-06-18', '2024-11-29', '2024-12-24', '2024-12-31'];
const kyCal = JSON.parse(readFileSync(new URL('../eval/ky-calendar/official.json', import.meta.url)));
const opm = JSON.parse(readFileSync(new URL('../eval/jurisdictions/opm-federal-holidays.json', import.meta.url)));
const OFFICIAL = {
  ky: { closed: new Set(Object.keys(kyCal.closed).filter(d => !KY_POLICY_OPEN.includes(d))), count: 5, moveDayZero: true },
  'us-federal': { closed: new Set(Object.values(opm.years).flatMap(y => y.days.filter(d => !/inauguration/i.test(d.name)).map(d => d.date))), count: 20, moveDayZero: false, extension: 10 },
};
const oracle = (id, received, afterHours, closures = []) => {
  const o = OFFICIAL[id], shut = d => isWeekend(d) || o.closed.has(d) || closures.includes(d);
  let d = received;
  if (o.moveDayZero) { if (afterHours) d = plus(d, 1); while (shut(d)) d = plus(d, 1); }
  for (let n = 0; n < o.count;) { d = plus(d, 1); if (!shut(d)) n++; }
  return d;
};
const oracleExtended = (id, received, closures = []) => {
  const o = OFFICIAL[id], shut = d => isWeekend(d) || o.closed.has(d) || closures.includes(d);
  let d = oracle(id, received, false, closures);
  for (let n = 0; n < o.extension;) { d = plus(d, 1); if (!shut(d)) n++; }
  return d;
};

const COUNTED = jurisdictionIds().filter(id => counts(jurisdiction(id)));
const WITH_ORACLE = COUNTED.filter(id => OFFICIAL[id]);
const ISO = /\d{4}-\d{2}-\d{2}/g;

// Receipts from 2024-01-01 to 2027-10-31, so every due date and extension stays inside the official calendars.
const date = (lo = '2024-01-01', hi = '2027-10-31') => fc.integer({ min: toDay(lo), max: toDay(hi) }).map(fromDay);
const closuresNear = received => fc.uniqueArray(fc.integer({ min: 0, max: 40 }), { maxLength: 6 }).map(a => a.map(n => plus(received, n)));
const caseFor = ids => fc.record({ id: fc.constantFrom(...ids), received: date(), afterHours: fc.boolean() })
  .chain(c => closuresNear(c.received).map(closed => ({ ...c, closed })));

test('every counted jurisdiction is in the property runs, and the two with official calendars are checked exactly', () => {
  assert.ok(COUNTED.length >= 2, COUNTED.join());
  assert.deepEqual(WITH_ORACLE.sort(), ['ky', 'us-federal']);
});

test('property: a business-day due date never lands on a weekend, a holiday or a closure, and equals the official-calendar oracle', () => {
  check('due date matches oracle', fc.property(caseFor(WITH_ORACLE), ({ id, received, afterHours, closed }) => {
    const due = dueDate(jurisdiction(id), received, afterHours, closed);
    assert.equal(due, oracle(id, received, afterHours, closed), `${id} ${received} after=${afterHours} closed=${closed}`);
    assert.ok(!isWeekend(due) && !OFFICIAL[id].closed.has(due) && !closed.includes(due));
  }));
  // Jurisdictions without an official calendar here still never land on a weekend or a closure.
  check('due date off weekends and closures (all counted)', fc.property(caseFor(COUNTED), ({ id, received, afterHours, closed }) => {
    const j = jurisdiction(id);
    if (j.clock.unit === 'calendar' && !j.clock.rollForward) return;
    const due = dueDate(j, received, afterHours, closed);
    assert.ok(!isWeekend(due) && !closed.includes(due), `${id} ${received} -> ${due}`);
  }));
});

test('property: federal unusual circumstances add exactly ten working days after the first due date', () => {
  const j = jurisdiction('us-federal');
  check('federal extension matches oracle', fc.property(date().chain(r => closuresNear(r).map(c => [r, c])), ([received, closed]) => {
    assert.equal(extendedDue(j, received, false, closed), oracleExtended('us-federal', received, closed), `${received} closed=${closed}`);
  }));
});

test('property: a later receipt never gives an earlier due date', () => {
  check('monotone in receipt', fc.property(caseFor(COUNTED), fc.integer({ min: 0, max: 60 }), ({ id, received, afterHours, closed }, gap) => {
    const j = jurisdiction(id), later = plus(received, gap);
    assert.ok(dueDate(j, later, afterHours, closed) >= dueDate(j, received, afterHours, closed), `${id} ${received} vs ${later}`);
  }));
  check('after hours never earlier', fc.property(caseFor(COUNTED), ({ id, received, closed }) => {
    const j = jurisdiction(id);
    assert.ok(dueDate(j, received, true, closed) >= dueDate(j, received, false, closed));
  }));
});

test('property: adding a closure never moves a deadline earlier (and the extension too)', () => {
  check('closure monotone', fc.property(caseFor(COUNTED), fc.integer({ min: -5, max: 45 }), ({ id, received, afterHours, closed }, k) => {
    const j = jurisdiction(id), more = [...closed, plus(received, k)];
    assert.ok(dueDate(j, received, afterHours, more) >= dueDate(j, received, afterHours, closed), `${id} ${received} +${plus(received, k)}`);
    const x0 = extendedDue(j, received, afterHours, closed), x1 = extendedDue(j, received, afterHours, more);
    if (x0) assert.ok(x1 >= x0);
  }));
});

test('property: duplicate holidays and duplicate closures change nothing', () => {
  check('duplicate closures', fc.property(caseFor(COUNTED), ({ id, received, afterHours, closed }) => {
    const j = jurisdiction(id);
    assert.equal(dueDate(j, received, afterHours, [...closed, ...closed]), dueDate(j, received, afterHours, closed));
  }));
  // A jurisdiction file that lists every holiday twice (and a fixed holiday also as a published one-off) counts the same.
  const fed = jurisdiction('us-federal'), h = fed.holidays;
  const twice = { ...fed, id: 'us-federal-twice', holidays: { ...h, fixed: [...h.fixed, ...h.fixed], nth: [...h.nth, ...h.nth], published: [...(h.published || []), '2025-12-25', '2026-07-03'] } };
  check('duplicate holiday entries', fc.property(date(), fc.boolean(), (received, afterHours) => {
    assert.equal(dueDate(twice, received, afterHours), dueDate(fed, received, afterHours));
    assert.equal(extendedDue(twice, received, afterHours), extendedDue(fed, received, afterHours));
  }));
});

test('property: receipt normalization is idempotent', () => {
  check('day zero idempotent', fc.property(caseFor(COUNTED), ({ id, received, afterHours }) => {
    const j = jurisdiction(id), z = dayZero(j, received, afterHours);
    assert.equal(dayZero(j, z, false), z, `${id} ${received}`);
    assert.equal(dueDate(j, z, false), dueDate(j, received, afterHours), `${id} ${received} after=${afterHours}`);
  }));
});

test('property: leap days and daylight-saving changes do not move date-only math, in any process time zone', () => {
  const near = ['2024-02-29', '2024-03-10', '2024-11-03', '2025-03-09', '2025-11-02', '2026-03-08', '2026-11-01', '2027-03-14', '2027-02-28', '2025-02-28'];
  const around = fc.tuple(fc.constantFrom(...near), fc.integer({ min: -30, max: 5 })).map(([d, k]) => plus(d, k));
  const zones = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Australia/Lord_Howe', 'Asia/Kathmandu'];
  const was = process.env.TZ;
  try {
    check('leap and DST', fc.property(fc.constantFrom(...WITH_ORACLE), around, fc.boolean(), fc.constantFrom(...zones), (id, received, afterHours, tz) => {
      process.env.TZ = tz;
      const j = jurisdiction(id);
      assert.equal(dueDate(j, received, afterHours), oracle(id, received, afterHours), `${id} ${received} in ${tz}`);
      const t = dueTrace(j, received, afterHours);
      assert.equal(t.due, oracle(id, received, afterHours));
      assert.equal(daysLeft(j, received, t.due) >= 0, true);
    }));
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
});

// A copy of a real jurisdiction with one change. A fresh id keeps the engine's holiday cache apart.
let n = 0;
const variant = (id, change) => { const j = structuredClone(jurisdiction(id)); change(j); j.id = `${id}-variant-${n++}`; return j; };
// Every line the law module prints for a request, fed only what the engine returns, as the screens do.
const lines = (j, received, afterHours) => {
  const due = dueDate(j, received, afterHours), L = law(j);
  return [L.gives(due), L.panelLine(received, afterHours), L.lawGivesUntil(due), L.intakeLine(due), L.logDueLine('REC-1', received, due), L.dueUnder(due), L.requesterNote];
};
const datesIn = (s, received) => (String(s).match(ISO) || []).filter(d => d !== received);

test('property: a qualitative clock ("promptly", conditional, presumptive) never emits a date', () => {
  const qual = fc.record({
    id: fc.constantFrom(...COUNTED.filter(id => !jurisdiction(id).delegate)),
    shape: fc.constantFrom(
      { unit: 'none', count: null, words: 'promptly', unitWords: '' },
      { unit: 'none', count: null, words: 'within a reasonable time', unitWords: '' },
      { kind: 'conditional', condition: 'if the records are readily available.' },
      { kind: 'presumptive', condition: 'unless the agency shows good cause.' }),
  });
  check('qualitative never dates', fc.property(qual, date(), fc.boolean(), ({ id, shape }, received, afterHours) => {
    const j = variant(id, x => Object.assign(x.clock, shape));
    assert.equal(isBuilt(j), true);
    assert.equal(dueDate(j, received, afterHours), null);
    assert.equal(extendedDue(j, received, afterHours), null);
    assert.equal(dueTrace(j, received, afterHours), null);
    assert.equal(daysLeft(j, received, dueDate(j, received, afterHours)), null);
    for (const l of lines(j, received, afterHours)) assert.deepEqual(datesIn(l, received), [], l);
  }));
});

test('property: a jurisdiction with any unverified rule never emits a deadline', () => {
  const bad = fc.record({
    id: fc.constantFrom(...COUNTED),
    statuses: fc.array(fc.constantFrom('unverified', 'pending', 'disputed', 'failed', '', undefined, 'Verified', 'verified '), { minLength: 1, maxLength: 4 }),
    pick: fc.array(fc.nat(), { minLength: 1, maxLength: 4 }),
    empty: fc.boolean(),
  });
  check('unverified never dates', fc.property(bad, date(), fc.boolean(), ({ id, statuses, pick, empty }, received, afterHours) => {
    const j = variant(id, x => {
      if (empty) { x.rules = []; return; }
      statuses.forEach((s, i) => { x.rules[pick[i % pick.length] % x.rules.length].status = s; });
    });
    assert.equal(isBuilt(j), false);
    assert.equal(dueDate(j, received, afterHours), null);
    assert.equal(extendedDue(j, received, afterHours), null);
    assert.equal(dueTrace(j, received, afterHours), null);
    for (const l of lines(j, received, afterHours)) assert.deepEqual(datesIn(l, received), [], l);
  }));
});

test('property: the day-by-day trace agrees with the oracle: it ends on the due date, counts exactly the statute\'s days, and names every skipped day', () => {
  check('trace matches oracle', fc.property(caseFor(WITH_ORACLE), ({ id, received, afterHours, closed }) => {
    const j = jurisdiction(id), t = dueTrace(j, received, afterHours, closed), o = OFFICIAL[id];
    const shut = d => isWeekend(d) || o.closed.has(d) || closed.includes(d);
    assert.equal(t.due, oracle(id, received, afterHours, closed));
    assert.equal(t.counted.length, o.count);
    assert.equal(t.counted.at(-1), t.due);
    assert.ok(t.counted.every(d => !shut(d) && d > t.dayZero), t.counted.join());
    for (const s of t.skipped) assert.ok(shut(s.date) && typeof s.why === 'string' && s.why.length > 0, JSON.stringify(s));
    // Every day from day zero to the due date is either counted or skipped with its reason, none twice.
    const span = toDay(t.due) - toDay(t.dayZero);
    assert.equal(t.counted.length + t.skipped.filter(s => s.date > t.dayZero).length, span);
  }));
  // On a request, the clerk's closures and tolls show in the trace under their own names.
  check('trace names clock events', fc.property(date(), fc.integer({ min: 1, max: 15 }), fc.constantFrom('agency-closure', 'toll-information', 'toll-fees'), (received, k, kind) => {
    const day = plus(received, k);
    const l = { requestKey: 'REC-9', received, receivedAfterHours: false, jurisdiction: 'us-federal', clockEvents: [{ kind, from: day, to: day, note: 'Storm.' }] };
    const t = traceOf(l);
    assert.equal(t.due, dueOf(l));
    if (!isWeekend(day) && !OFFICIAL['us-federal'].closed.has(day)) assert.ok(t.skipped.some(s => s.date === day && s.why.endsWith(': Storm.')), JSON.stringify(t.skipped));
  }));
});

test('property: a request under an id with no jurisdiction file gets no clock and never Kentucky\'s; only a missing id means Kentucky', () => {
  const ids = new Set(jurisdictionIds());
  const unknown = fc.oneof(fc.constantFrom('tx', 'zz', 'KY', 'ky ', 'us_federal', 'constructor', '__proto__', 'toString'), fc.string({ minLength: 1, maxLength: 12 })).filter(s => !ids.has(s));
  check('unknown id', fc.property(unknown, date(), fc.boolean(), (id, received, afterHours) => {
    const l = { requestKey: 'REC-9', received, receivedAfterHours: afterHours, jurisdiction: id };
    const j = jurisdictionOf(l);
    assert.notEqual(j.id, 'ky');
    assert.equal(isBuilt(j), false);
    assert.equal(dueOf(l), null);
    assert.equal(traceOf(l), null);
    const L = lawOf(l);
    for (const s of [L.gives(dueOf(l)), L.panelLine(received, afterHours), L.lawGivesUntil(dueOf(l)), L.intakeLine(dueOf(l)), L.logDueLine('REC-9', received, dueOf(l)), L.dueUnder(dueOf(l)), L.requesterNote]) {
      assert.deepEqual(datesIn(s, received), [], s);
      assert.ok(!/KRS|Kentucky/.test(String(s)), s);
    }
  }));
  check('missing id is Kentucky', fc.property(fc.constantFrom(undefined, null, ''), date(), (id, received) => {
    const l = { requestKey: 'REC-9', received, receivedAfterHours: false, ...(id === undefined ? {} : { jurisdiction: id }) };
    assert.equal(jurisdictionOf(l).id, 'ky');
    assert.equal(dueOf(l), oracle('ky', received, false));
  }), 200);
});

// Mutation run 1 (eval/results/2026-12-1x-mutation.md) showed rules no shipped file uses yet: calendar-day clocks, each
// receipt rule, holiday entries bounded by year, Easter-based and published days, and days left. A synthetic file built
// on the federal one exercises each, against an oracle that knows the federal calendar from OPM and computes the extra
// days itself. Easter Sundays are the published dates, not an algorithm.
const EASTER = { 2023: '2023-04-09', 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2028: '2028-04-16', 2029: '2029-04-01' };
const shiftFed = d => (((toDay(d) % 7) + 7) % 7 === 2 ? plus(d, -1) : ((toDay(d) % 7) + 7) % 7 === 3 ? plus(d, 1) : d);
const EXTRA = {
  fixed: [{ name: 'Founders Day', month: 3, day: 14, from: 2025, to: 2027, years: 'even' }, { name: 'Harvest Day', month: 10, day: 3, to: 2024 }, { name: 'Odd Day', month: 8, day: 8, years: 'odd' }, { name: 'Every Year Day', month: 5, day: 20, years: 'all' }],
  easter: [{ name: 'Good Friday', offset: -2 }],
  published: ['2025-05-02', '2026-09-11', '2027-01-04'],
};
const extraDays = () => {
  const out = new Map();
  for (let y = 2023; y <= 2028; y++) {
    if (y >= 2025 && y <= 2027 && y % 2 === 0) out.set(shiftFed(`${y}-03-14`), 'Founders Day');
    if (y <= 2024) out.set(shiftFed(`${y}-10-03`), 'Harvest Day');
    if (y % 2 === 1) out.set(shiftFed(`${y}-08-08`), 'Odd Day');
    out.set(shiftFed(`${y}-05-20`), 'Every Year Day');
    out.set(plus(EASTER[y], -2), 'Good Friday');
  }
  for (const d of EXTRA.published) out.set(d, 'Published closure');
  return out;
};
const EXTRA_DAYS = extraDays();
const synth = fc.record({ unit: fc.constantFrom('business', 'calendar'), count: fc.integer({ min: 1, max: 30 }), rollForward: fc.boolean(), afterHoursNextDay: fc.boolean(), closedDayMovesDayZero: fc.boolean(), ext: fc.boolean() });
const build = s => variant('us-federal', x => {
  Object.assign(x.clock, { unit: s.unit, count: s.count, rollForward: s.rollForward });
  x.receipt = { ...x.receipt, afterHoursNextDay: s.afterHoursNextDay, closedDayMovesDayZero: s.closedDayMovesDayZero };
  x.holidays = { ...x.holidays, fixed: [...x.holidays.fixed, ...EXTRA.fixed], easter: EXTRA.easter, published: EXTRA.published };
  if (!s.ext) delete x.extension;
});
const synthOracle = (s, received, afterHours, closures) => {
  const shut = d => isWeekend(d) || OFFICIAL['us-federal'].closed.has(d) || EXTRA_DAYS.has(d) || closures.includes(d);
  let d = received;
  if (afterHours && s.afterHoursNextDay) d = plus(d, 1);
  // A closure on the day the receipt rolls to moves day zero too, as Kentucky's frozen clock and dueTrace both do.
  if (s.closedDayMovesDayZero || (afterHours && s.afterHoursNextDay)) while (shut(d)) d = plus(d, 1);
  const zero = d;
  if (s.unit === 'calendar') { d = plus(d, s.count); if (s.rollForward) while (shut(d)) d = plus(d, 1); }
  else for (let n = 0; n < s.count;) { d = plus(d, 1); if (!shut(d)) n++; }
  let x = null;
  if (s.ext) { x = d; for (let n = 0; n < 10;) { x = plus(x, 1); if (!shut(x)) n++; } }
  return { zero, due: d, x, shut };
};

test('property: a synthetic file with every rule the engine reads matches the oracle: due date, extension, trace and days left', () => {
  check('synthetic rules', fc.property(synth, date('2024-01-01', '2027-09-30'), fc.boolean(), (s, received, afterHours) => {
    const closed = [plus(received, 1), plus(received, 3), plus(received, 9)];
    const j = build(s), o = synthOracle(s, received, afterHours, closed);
    assert.equal(dayZero(j, received, afterHours, closed), o.zero, JSON.stringify(s));
    assert.equal(dueDate(j, received, afterHours, closed), o.due, `${JSON.stringify(s)} ${received} after=${afterHours}`);
    assert.equal(extendedDue(j, received, afterHours, closed), o.x);
    const t = dueTrace(j, received, afterHours, closed);
    assert.equal(t.due, o.due);
    assert.equal(t.dayZero, o.zero);
    assert.equal(t.counted.length, s.count);
    for (const k of t.skipped) assert.ok(o.shut(k.date), k.date);
    if (s.unit === 'calendar' && s.rollForward) assert.ok(!o.shut(t.due));
    // Days left, from any day within 40 of the due date, in the clock's own unit.
    const today = plus(o.due, (toDay(received) % 81) - 40);
    const [a, b, sign] = today <= o.due ? [today, o.due, 1] : [o.due, today, -1];
    let n = 0; for (let d = a; d < b;) { d = plus(d, 1); if (s.unit === 'calendar' || !o.shut(d)) n++; }
    assert.equal(daysLeft(j, today, o.due, closed), sign * n, `${today} to ${o.due}`);
  }));
});

test('property: days left on Kentucky and federal requests match the oracle, before and after the due date', () => {
  check('days left', fc.property(caseFor(WITH_ORACLE), fc.integer({ min: -30, max: 30 }), ({ id, received, afterHours, closed }, k) => {
    const j = jurisdiction(id), due = dueDate(j, received, afterHours, closed), today = plus(due, k), o = OFFICIAL[id];
    const shut = d => isWeekend(d) || o.closed.has(d) || closed.includes(d);
    const [a, b, sign] = today <= due ? [today, due, 1] : [due, today, -1];
    let n = 0; for (let d = a; d < b;) { d = plus(d, 1); if (!shut(d)) n++; }
    assert.equal(daysLeft(j, today, due, closed), sign * n, `${id} ${today} to ${due}`);
  }));
});

test('holiday names: every OPM holiday is named, observed days say so, open days have none; each year lists only its own days', () => {
  const fed = jurisdiction('us-federal'), ky = jurisdiction('ky');
  for (const d of OFFICIAL['us-federal'].closed) assert.ok(holidayName(fed, d), d);
  assert.equal(holidayName(fed, '2026-07-03'), 'Independence Day (observed)');
  assert.equal(holidayName(fed, '2027-12-31'), "New Year's Day (observed)"); // January 1, 2028 is a Saturday
  assert.equal(holidayName(fed, '2026-07-06'), null);
  for (let d = '2025-01-01'; d <= '2025-12-31'; d = plus(d, 1)) if (!isWeekend(d) && !OFFICIAL['us-federal'].closed.has(d)) assert.equal(holidayName(fed, d), null, d);
  for (const d of OFFICIAL.ky.closed) assert.equal(holidayName(ky, d), 'Kentucky state holiday (KRS 18A.190)', d);
  assert.equal(holidayName(ky, '2026-03-03'), null);
  for (const y of [2024, 2025, 2026, 2027]) {
    assert.ok(holidaysFor(ky, y).length > 5 && holidaysFor(ky, y).every(d => d.startsWith(`${y}-`)), `ky ${y}`);
    const s = holidaysFor(build({ unit: 'business', count: 5 }), y);
    assert.ok(s.every(d => d.startsWith(`${y}-`)), `synthetic ${y}`);
    for (const [d, name] of EXTRA_DAYS) if (d.startsWith(`${y}-`)) assert.ok(s.includes(d), `${name} ${d}`);
  }
  const j = build({ unit: 'business', count: 5 });
  assert.equal(holidayName(j, '2026-04-03'), 'Good Friday');
  assert.equal(holidayName(j, '2025-05-02'), 'Published closure');
  assert.equal(holidayName(j, '2026-03-13'), 'Founders Day (observed)', 'March 14, 2026 is a Saturday');
  assert.equal(holidayName(j, '2025-03-14'), null, 'Founders Day is for even years');
  assert.equal(holidayName(j, '2028-03-14'), null, 'Founders Day ends in 2027');
});

test('clock length in the statute\'s words, and Kentucky has no counted extension', () => {
  assert.equal(clockLength(jurisdiction('us-federal')), '20 working days');
  assert.equal(clockLength(jurisdiction('ky')), 'five business days');
  assert.equal(clockLength({ clock: { unit: 'none', words: 'promptly' } }), 'promptly');
  assert.equal(clockLength({}), '');
  assert.equal(extendedDue(jurisdiction('ky'), '2026-12-01'), null);
  assert.equal(dueTrace(jurisdiction('us-federal'), '2026-12-01').due, dueDate(jurisdiction('us-federal'), '2026-12-01'));
});

// Found by the synthetic property, Dec 15; N1 fixed dayZero the same day (it now takes the closures). Was latent: no shipped file sets a receipt rule outside
// Kentucky, which delegates to kentucky.js and agrees with its trace. For a file with closedDayMovesDayZero (or
// afterHoursNextDay), dueDate's day zero skips weekends and holidays but not the clerk's closures, while dueTrace's day
// zero skips closures too, so the panel's date and its day-by-day explanation differ by a day. Received Saturday
// 2024-02-17, Monday the 19th a holiday, the office closed Tuesday the 20th: the trace says day zero is the 21st and
// the date the 22nd; dueDate says the 21st.
test('dueDate and dueTrace agree when a closure falls on the day a receipt rolls to', () => {
  const j = build({ unit: 'business', count: 1, closedDayMovesDayZero: true, afterHoursNextDay: false, ext: false });
  const closed = ['2024-02-20'];
  assert.equal(dueDate(j, '2024-02-17', false, closed), dueTrace(j, '2024-02-17', false, closed).due);
});

test('the jurisdiction list, isBuilt on nothing, and the trace says why day zero is where it is', () => {
  const list = jurisdictionList();
  assert.equal(list.length, jurisdictionIds().length);
  for (const x of list) assert.deepEqual(x, { id: x.id, name: jurisdiction(x.id).name, built: offered(jurisdiction(x.id)) });
  assert.ok(list.some(x => x.id === 'ky' && x.built) && list.some(x => !x.built), 'built and unbuilt both listed');
  for (const nothing of [null, undefined]) assert.equal(isBuilt(nothing), false);
  const j = build({ unit: 'business', count: 5, afterHoursNextDay: true, closedDayMovesDayZero: true });
  assert.equal(dueTrace(j, '2026-12-01', false).dayZeroReason, 'the day it was received');
  assert.equal(dueTrace(j, '2026-12-01', true).dayZeroReason, 'received after business hours, so the next open day');
  assert.equal(dueTrace(j, '2026-12-05', false).dayZeroReason, 'received on a closed day, so the next open day');
  assert.equal(holidayName(j, '2026-05-20'), 'Every Year Day');
});

// Mutation recheck after run 3: Easter 2029 (Delaware, Hawaii and New Jersey count Good Friday, and the holiday table
// runs to 2029), and the day-zero reason when the day after an after-hours receipt is closed too.
test('Easter Sunday is the published date for every year the holiday table builds, 2023 to 2029', () => {
  for (const [y, d] of Object.entries(EASTER)) assert.equal(easter(Number(y)), d, y);
});

test('an after-hours receipt keeps its own reason when the next day is closed too', () => {
  const j = build({ unit: 'business', count: 5, afterHoursNextDay: true, closedDayMovesDayZero: false });
  const t = dueTrace(j, '2026-12-04', true); // a Friday: the next day is a Saturday
  assert.equal(t.dayZero, '2026-12-07');
  assert.equal(t.dayZeroReason, 'received after business hours, so the next open day');
});
