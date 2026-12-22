// KRS 61.880(1) clock: five days, excepting Saturdays, Sundays, and legal holidays, after receipt.
// Works on calendar dates (YYYY-MM-DD), never timestamps, so time zones cannot move a deadline.

const next = d => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
const isBusinessDay = (d, holidays) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !holidays.has(d); };

// A request that arrives after business hours, on a weekend or on a holiday is deemed received the next
// business day, and that day is day zero (KRS 446.030(1)(a); 26-ORD-370, 25-ORD-214).
export function dueDate(received, holidays, afterHours = false) {
  let d = afterHours ? next(received) : received;
  while (!isBusinessDay(d, holidays)) d = next(d);
  for (let n = 0; n < 5;) { d = next(d); if (isBusinessDay(d, holidays)) n++; }
  return d;
}

// Business days after `today` up to and including `due`; negative when `today` is past due.
export function businessDaysLeft(today, due, holidays) {
  const [from, to, sign] = today <= due ? [today, due, 1] : [due, today, -1];
  let n = 0;
  for (let d = from; d < to;) { d = next(d); if (isBusinessDay(d, holidays)) n++; }
  return sign * n;
}
