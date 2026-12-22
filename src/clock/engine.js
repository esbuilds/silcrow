// The records-request clock for any jurisdiction, from the rules in src/clock/jurisdictions/*.json.
// Calendar dates only (YYYY-MM-DD), never timestamps, as in kentucky.js. Pure: no Forge, no storage.
// Kentucky delegates to kentucky.js and ky-holidays.js, which stay frozen (their scores are pre-registered).
// A jurisdiction whose rules aren't all verified against the official text has no clock: every function
// returns null there, and the panel says the clock isn't built. A wrong deadline is worse than none.
import { dueDate as kyDue, businessDaysLeft as kyLeft } from './kentucky.js';
import { KY_HOLIDAYS } from './ky-holidays.js';
import JURISDICTIONS from './jurisdictions/index.js';

export const DEFAULT_JURISDICTION = 'ky';
export const NOT_BUILT = "This jurisdiction's clock isn't built yet. Silcrow won't guess a deadline.";

const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const weekday = d => new Date(`${d}T00:00:00Z`).getUTCDay();
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
// nth (1-based) weekday (0 = Sunday) of a month; n = -1 is the last one.
function nthWeekday(y, m, wd, n) {
  if (n > 0) return iso(y, m, 1 + ((wd - new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 7) % 7) + 7 * (n - 1));
  const last = new Date(Date.UTC(y, m, 0));
  return iso(y, m, last.getUTCDate() - ((last.getUTCDay() - wd + 7) % 7));
}

export const jurisdictionIds = () => Object.keys(JURISDICTIONS);
// Only a missing or empty id means Kentucky. An id with no file (a stale setting, a state with no official text to
// quote, an MCP call) is an unbuilt jurisdiction with no clock, never Kentucky's five days.
export const jurisdiction = id => !id ? JURISDICTIONS[DEFAULT_JURISDICTION]
  : JURISDICTIONS[id] || { id: String(id), name: String(id), law: '', unbuilt: 'No jurisdiction file for this id.', rules: [] };
export const jurisdictionList = () => Object.values(JURISDICTIONS).map(j => ({ id: j.id, name: j.name, built: offered(j) }));

// Every rule the clock reads is verified against the official text (eval/jurisdictions/verify.mjs).
export const isBuilt = j => !!j && !j.unbuilt && !!j.clock && j.rules.length > 0 && j.rules.every(r => r.status === 'verified');

// A state whose rule changed on a date (California, January 1, 2027; eval/jurisdictions/notes/ca.md) keeps each version in its file, and the date a
// request was received picks one. Every other file comes back as it is. The file itself has no clock, so a caller that
// forgets to pick a version gets no date and the not-built wording, never the wrong rule. A version that was picked
// keeps the list, so it can be picked again for another request. The dates below pick for themselves.
const picked = new WeakMap();
export function ruleOn(j, received) {
  if (!j?.versions) return j;
  const v = received ? j.versions.find(x => (!x.from || received >= x.from) && (!x.through || received <= x.through)) : null;
  const key = v || j.versions;
  if (!picked.has(key)) picked.set(key, { id: j.id, name: j.name, law: j.law, versions: j.versions, rules: [], ...v });
  return picked.get(key);
}
// The setup list offers a state when its clock is built, in every version if it has more than one.
export const offered = j => (j?.versions ? j.versions.every(v => isBuilt(ruleOn(j, v.from || v.through))) : isBuilt(j));

// Gregorian Easter Sunday (the anonymous algorithm), for Good Friday rules ({ easter: -2 }).
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return iso(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}
// A holiday entry applies in year y: from and to bound it, years picks even or odd years only.
const inYear = (f, y) => (!f.from || y >= f.from) && (!f.to || y <= f.to)
  && (!f.years || f.years === 'all' || (f.years === 'even') === (y % 2 === 0));

// The days a jurisdiction's clock skips, for one year: fixed days (moved by the observed shift: the entry's own,
// else the jurisdiction's), nth weekdays plus an optional offset in days, days counted from Easter, and published
// one-off days.
export function holidaysFor(j, y) {
  if (j.delegate === 'ky') return KY_HOLIDAYS.dates.filter(d => d.startsWith(`${y}-`));
  const h = j.holidays || {};
  const shift = (d, obs = h.observed) => { const w = weekday(d); return addDays(d, w === 6 ? (obs?.saturday || 0) : w === 0 ? (obs?.sunday || 0) : 0); };
  const days = [
    ...(h.fixed || []).filter(f => inYear(f, y)).map(f => shift(iso(y, f.month, f.day), f.observed || h.observed)),
    ...(h.nth || []).filter(f => inYear(f, y)).map(f => addDays(nthWeekday(y, f.month, f.weekday, f.n), f.offset || 0)),
    ...(h.easter || []).filter(f => inYear(f, y)).map(f => addDays(easter(y), f.offset)),
    ...(h.published || []).filter(d => d.startsWith(`${y}-`)),
  ];
  return [...new Set(days)].sort();
}
const cache = new WeakMap(); // by rule, not by id: two versions of one state have different holidays
export function holidaySet(j) {
  if (!cache.has(j)) cache.set(j, new Set([2023, 2024, 2025, 2026, 2027, 2028, 2029].flatMap(y => holidaysFor(j, y))));
  return cache.get(j);
}
const open = (j, d) => { const w = weekday(d); return w !== 0 && w !== 6 && !holidaySet(j).has(d); };

// The day the clock counts from. A rule that moves day zero (after hours, or a closed day) moves it to the next
// open day; a rule that doesn't counts from the date of receipt, which gives the earlier deadline.
// closed: the clerk's closure and toll days, skipped here as in the count (and as dueTrace does).
export function dayZero(j, received, afterHours = false, closed = []) {
  j = ruleOn(j, received);
  let d = afterHours && j.receipt?.afterHoursNextDay ? addDays(received, 1) : received;
  if (j.receipt?.closedDayMovesDayZero || (afterHours && j.receipt?.afterHoursNextDay)) while (!open(j, d) || closed.includes(d)) d = addDays(d, 1);
  return d;
}

// The due date, or null when the jurisdiction has no counted clock (unit "none", a conditional or presumptive clock,
// or a rule not verified). closed: extra days the agency's offices were closed (a flood, a storm), counted like
// holidays; Kentucky passes them to the frozen kentucky.js with its own table, which already takes any set.
export const counts = j => isBuilt(j) && j.clock.unit !== 'none' && (!j.clock.kind || j.clock.kind === 'fixed');
export function dueDate(j, received, afterHours = false, closed = []) {
  j = ruleOn(j, received);
  if (!counts(j) || !received) return null;
  if (j.delegate === 'ky') return kyDue(received, closed.length ? new Set([...KY_HOLIDAYS.dates, ...closed]) : new Set(KY_HOLIDAYS.dates), afterHours);
  const { count, unit } = j.clock;
  const isOpen = closed.length ? d => open(j, d) && !closed.includes(d) : d => open(j, d);
  let d = dayZero(j, received, afterHours, closed);
  if (unit === 'calendar') {
    d = addDays(d, count);
    if (j.clock.rollForward) while (!isOpen(d)) d = addDays(d, 1);
    return d;
  }
  // Day zero is always an open day when receiptIsDayOne is set (the schema holds it to both receipt moves).
  for (let n = j.receipt?.receiptIsDayOne ? 1 : 0; n < count;) { d = addDays(d, 1); if (isOpen(d)) n++; }
  return d;
}

// The due date after the jurisdiction's extension, counted from the first due date in the extension's own unit. A
// calendar extension with rollForward (Pennsylvania, 1 Pa.C.S. 1908) moves a last day on a weekend or holiday to the next
// open day. The clerk's closure days are not holidays under that rule, so they don't move it.
export function extendedDue(j, received, afterHours = false, closed = []) {
  j = ruleOn(j, received);
  const due = dueDate(j, received, afterHours, closed), x = j.extension;
  if (!due || !x?.count) return null;
  if (j.delegate === 'ky') return null; // KRS 61.872(5): the agency names its own date (src/ledger/delaynotice.js)
  let d = due;
  if (x.unit === 'calendar') { d = addDays(d, x.count); if (x.rollForward) while (!open(j, d)) d = addDays(d, 1); return d; }
  for (let n = 0; n < x.count;) { d = addDays(d, 1); if (open(j, d) && !closed.includes(d)) n++; }
  return d;
}

// Days left from `today` up to and including `due`, in the clock's unit; negative when past due.
export function daysLeft(j, today, due, closed = []) {
  if (!due) return null;
  if (j.delegate === 'ky') return kyLeft(today, due, closed.length ? new Set([...KY_HOLIDAYS.dates, ...closed]) : new Set(KY_HOLIDAYS.dates));
  const [from, to, sign] = today <= due ? [today, due, 1] : [due, today, -1];
  let n = 0;
  for (let d = from; d < to;) { d = addDays(d, 1); if (j.clock.unit === 'calendar' || (open(j, d) && !closed.includes(d))) n++; }
  return sign * n;
}

// Each skipped day's name: the rule's holiday name, a published closure, or Kentucky's table.
export function holidayName(j, d) {
  if (j.delegate === 'ky') return KY_HOLIDAYS.dates.includes(d) ? 'Kentucky state holiday (KRS 18A.190)' : null;
  const h = j.holidays || {}, y = Number(d.slice(0, 4));
  const shift = (x, obs = h.observed) => { const w = weekday(x); return addDays(x, w === 6 ? (obs?.saturday || 0) : w === 0 ? (obs?.sunday || 0) : 0); };
  // A January 1 on a Saturday is observed on December 31 of the year before, so the next year's days are checked too.
  for (const yy of [y, y + 1]) for (const f of h.fixed || []) if (inYear(f, yy)) { const raw = iso(yy, f.month, f.day), at = shift(raw, f.observed || h.observed); if (at === d) return at === raw ? f.name : `${f.name} (observed)`; }
  for (const f of h.nth || []) if (inYear(f, y) && addDays(nthWeekday(y, f.month, f.weekday, f.n), f.offset || 0) === d) return f.name;
  for (const f of h.easter || []) if (inYear(f, y) && addDays(easter(y), f.offset) === d) return f.name;
  return (h.published || []).includes(d) ? 'Published closure' : null;
}

// Why the due date is what it is, day by day: day zero and why, each day counted, each day skipped and why. Null
// whenever dueDate is null (no counted clock), so a caller says so instead of guessing. Kentucky is recounted here with
// Kentucky's own rules, and a test holds the result equal to the frozen kentucky.js on every date 2024 to 2027.
export function dueTrace(j, received, afterHours = false, closed = []) {
  j = ruleOn(j, received);
  const due = dueDate(j, received, afterHours, closed);
  if (!due) return null;
  const why = d => { const w = weekday(d); return w === 0 || w === 6 ? 'weekend' : closed.includes(d) ? 'office closed' : holidayName(j, d); };
  const isOpen = d => !why(d);
  const moves = j.delegate === 'ky' ? { after: true, closed: true } : { after: !!j.receipt?.afterHoursNextDay, closed: !!j.receipt?.closedDayMovesDayZero };
  const skipped = [];
  let d = received, reason = 'the day it was received';
  if (afterHours && moves.after) { d = addDays(d, 1); reason = 'received after business hours, so the next open day'; }
  if (moves.closed || (afterHours && moves.after)) while (!isOpen(d)) { skipped.push({ date: d, why: why(d) }); d = addDays(d, 1); if (reason === 'the day it was received') reason = 'received on a closed day, so the next open day'; }
  const dayOne = !!j.receipt?.receiptIsDayOne, dayZero = d, counted = dayOne ? [d] : [];
  if (j.clock.unit === 'calendar') {
    for (let n = 0; n < j.clock.count; n++) { d = addDays(d, 1); counted.push(d); }
    if (j.clock.rollForward) while (!isOpen(d)) { skipped.push({ date: d, why: why(d) }); d = addDays(d, 1); }
  } else {
    while (counted.length < j.clock.count) { d = addDays(d, 1); if (isOpen(d)) counted.push(d); else skipped.push({ date: d, why: why(d) }); }
  }
  return { jurisdiction: j.id, citation: j.clock.citation, received, afterHours, dayZero, dayZeroReason: reason, ...(dayOne ? { dayOne } : {}), unit: j.clock.unit, count: j.clock.count, counted, skipped, due: d };
}

// "five business days", "20 working days": the clock's length in the jurisdiction's own words.
export const clockLength = j => !j.clock ? '' : j.clock.unit === 'none' ? j.clock.words : `${j.clock.words} ${j.clock.unitWords}`;
