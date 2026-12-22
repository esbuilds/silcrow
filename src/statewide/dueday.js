// "Pick the day you sent a request" on the public log (T6): the due date for any visitor's own request.
// Pure: no Forge, no KV, and the only input is one calendar date. It never edits the clock. The panel's clock
// counts a day the Attorney General has counted both ways as a business day, so the clerk sees the earlier
// deadline. That is the wrong side for telling a member of the public that an agency is late, so this view
// also works out the date with those days taken as holidays and uses the later of the two.
import { dueDate, businessDaysLeft } from '../clock/kentucky.js';
import { KY_HOLIDAYS } from '../clock/ky-holidays.js';
import { stripDays } from './strip.js';
import { OVERDUE_NEXT_STEP, DUE_DAY_RANGE, DUE_DAY_DELAY_NOTE } from '../ledger/copy.js';

const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const nthMonday = (y, m, n) => iso(y, m, 1 + ((8 - new Date(Date.UTC(y, m - 1, 1)).getUTCDay()) % 7) + 7 * (n - 1));
// Western Easter (the anonymous Gregorian computus), minus two days.
function goodFriday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return addDays(iso(y, month, day), -2);
}

// Each reason restates a line of the comment at the top of src/clock/ky-holidays.js, with its decisions.
// The first sentence quotes KRS 2.110 and KRS 18A.190 (checked Dec 7).
const WHY_2110 = 'Under KRS 2.110 public offices "may be closed" on this day, but it is not one of the days KRS 18A.190 closes state offices. The Attorney General has skipped such days in some decisions (24-ORD-058, 25-ORD-082) and counted them as business days in others (26-ORD-173, 25-ORD-059).';
const WHY_GOOD_FRIDAY = 'State offices close for half of Good Friday. The Attorney General counted it as a business day in 2024 (24-ORD-109, 24-ORD-256) and called it a legal holiday in 2026 (26-ORD-214).';
const WHY_JUNETEENTH = 'State offices closed for Juneteenth in 2025, and the Attorney General still counted it as a business day (25-ORD-181).';

// The days the clock leaves out on purpose (see ky-holidays.js), by date, for one year.
export function disputedDays(y) {
  return new Map([
    [iso(y, 1, 19), { name: 'a KRS 2.110 holiday', why: WHY_2110 }],
    [iso(y, 1, 30), { name: 'a KRS 2.110 holiday', why: WHY_2110 }],
    [iso(y, 2, 12), { name: "Lincoln's Birthday", why: WHY_2110 }],
    [nthMonday(y, 2, 3), { name: "Washington's Birthday", why: WHY_2110 }],
    [iso(y, 6, 3), { name: 'a KRS 2.110 holiday', why: WHY_2110 }],
    [nthMonday(y, 10, 2), { name: 'Columbus Day', why: WHY_2110 }],
    [iso(y, 6, 19), { name: 'Juneteenth', why: WHY_JUNETEENTH }],
    [goodFriday(y), { name: 'Good Friday', why: WHY_GOOD_FRIDAY }],
  ]);
}

const EARLY = new Set(KY_HOLIDAYS.dates);
const long = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const short = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && iso(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8)) === s;

// Where today sits against the due date, in words.
function todayLine(row, today, later) {
  if (today > row.due) {
    const n = -businessDaysLeft(today, row.due, later);
    return n > 0 ? `That was ${n} business ${n === 1 ? 'day' : 'days'} ago.` : 'That day has passed, and no business day has gone by since.';
  }
  const t = row.days.find(d => d.date === today);
  if (!t || t.kind !== 'business') return 'Today is not a business day, so it is not counted.';
  if (t.n === 0) return 'Today counts as the day it was received. The count starts on the next business day.';
  return t.n === 5 ? 'Today is business day 5, the last day.' : `Today is business day ${t.n}.`;
}

// sent: the day the visitor sent the request (YYYY-MM-DD). today: the current date in Kentucky's capital.
// Answers { ok: false, lines } for anything but a real date in the last year, never throws.
export function dueDay(sent, today) {
  if (!isDate(sent) || !isDate(today) || sent > today || sent < addDays(today, -366)) return { ok: false, lines: [DUE_DAY_RANGE] };
  const disputed = new Map([...disputedDays(+sent.slice(0, 4)), ...disputedDays(+sent.slice(0, 4) + 1)]);
  const later = new Set([...EARLY, ...disputed.keys()]);
  const early = dueDate(sent, EARLY), due = dueDate(sent, later);
  const split = due !== early;
  const row = stripDays({ received: sent, answered: today }, later);
  row.endLabel = `Today, ${short(today)}`;
  row.dueLabel = `Due (day 5), ${short(due)}${split ? ', the later date' : ''}`;
  const afterHours = dueDate(sent, later, true);
  // The next step (KRS 61.880(4)) only once even an after-hours arrival is past due: the page can't know which it was.
  const overdue = today > afterHours && businessDaysLeft(today, afterHours, later) < 0;
  const lines = [`Due ${long(due)}: five business days under KRS 61.880(1)${split ? ', taking the later of two dates' : ''}. ${todayLine(row, today, later)}`];
  if (split) {
    // The disputed days that fall inside the count, from the day sent through the later due date.
    const hit = [...disputed].filter(([d]) => d >= sent && d <= due && !EARLY.has(d) && new Date(`${d}T00:00:00Z`).getUTCDay() % 6 !== 0);
    for (const [d, { name, why }] of hit) lines.push(`${long(d)} is ${name}. ${why}`);
    lines.push(`With ${hit.length === 1 ? 'that day' : 'those days'} counted as ${hit.length === 1 ? 'a business day' : 'business days'}, the due date is ${long(early)}. Counted as ${hit.length === 1 ? 'a holiday' : 'holidays'}, it is ${long(due)}. This page uses the later date.`);
  }
  if (afterHours !== due) lines.push(`If it arrived after the agency closed for the day, the count starts a business day later: due ${long(afterHours)}.`);
  if (overdue) lines.push(OVERDUE_NEXT_STEP);
  lines.push(DUE_DAY_DELAY_NOTE);
  const alt = `Your request, sent ${long(sent)}: due ${long(due)}. Today is ${long(today)}.`;
  return { ok: true, sent, today, due, early: split ? early : null, afterHours: afterHours !== due ? afterHours : null, overdue, lines, row, meta: { ord: 'Your request', agency: `sent ${short(sent)}` }, alt };
}
