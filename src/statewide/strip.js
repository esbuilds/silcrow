// The business-day strip (N1): one real late response drawn day by day, from receipt to the answer (or to the AG's
// decision when there was never an answer). Pure: no Forge, no KV. Day numbers are Silcrow's clock (KRS 61.880).
import { dueDate, businessDaysLeft } from '../clock/kentucky.js';

const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const kindOf = (d, holidays) => {
  const w = new Date(`${d}T00:00:00Z`).getUTCDay();
  return w === 0 || w === 6 ? 'weekend' : holidays.has(d) ? 'holiday' : 'business';
};
// For a response never made, the last date the decision says there was still none; never the decision date itself.
const endOf = r => r.noResponse ? r.noResponseAsOf : r.answered;

// The strip runs from receipt to the answer (or the as-of date of a no response), at least through the due date, cut at `cap` calendar days.
// n counts business days after day zero. Day zero is the day received, or the next business day when it was
// received on a weekend or holiday, the same rule dueDate uses, so n === 5 is always the due date.
export function stripDays(ruling, holidays, cap = 21) {
  const { received } = ruling;
  const end = endOf(ruling), due = dueDate(received, holidays);
  // Runs through the due date even when the answer came first, so the red line is always on the strip.
  const stop = end > due ? end : due, limit = addDays(received, cap);
  const last = stop < limit ? stop : limit;
  const days = [];
  let n = -1;
  for (let d = received; d <= last; d = addDays(d, 1)) {
    const kind = kindOf(d, holidays);
    if (kind === 'business') n++;
    days.push({ date: d, kind, n: kind === 'business' && n >= 0 ? n : null });
  }
  return {
    days, due, received, end, endKind: ruling.noResponse ? 'asOf' : 'answered',
    offStrip: end > last, lateBy: end > due ? businessDaysLeft(due, end, holidays) : 0,
  };
}

// The rulings the strip may draw. Each was checked by hand against the decision's PDF (Ruling G): automated picking from
// the extracted dates once put a false fact on a public page. Add an ord only after reading its PDF for a received date
// and an answer (or no-response) date that the decision states without dispute.
export const STRIP_VERIFIED = [
  // 26-ORD-495, Fern Creek Fire Protection District. PDF p.1: "On September 13, 2026, [the Appellant] submitted a request
  // to the District" and "On October 2, 2026, the Appellant initiated this appeal, having received no response from the
  // District"; "the District does not dispute the Appellant's claim or otherwise assert that it issued a timely response".
  '26-ORD-495',
  // 26-ORD-342, Cabinet for Health and Family Services. PDF p.1: "the Cabinet acknowledges receiving the Appellant's
  // request on April 16, 2026, and states it sent its response on July 14, 2026"; p.2: "The Cabinet offers no
  // explanation for its approximately three-month delay in responding."
  '26-ORD-342',
  // 26-ORD-193, Bullitt County Fiscal Court. PDF p.1 (read Dec 4): "On February 24, 2026, [the Appellant] submitted a
  // request to the Fiscal Court" and "On April 2, 2026, having received no response from the Fiscal Court, the Appellant
  // initiated this appeal"; "On appeal, the Fiscal Court does not claim it timely responded". One holding, nothing for
  // the agency on another point.
  '26-ORD-193',
  // Removed Dec 4: 26-ORD-311 (Montgomery County Sheriff's Office). Its dates are right, but the same Summary also says
  // the office did not violate the Act in denying an anonymous request, so a strip row told half of it.
  // Verified Dec 3 but replaced by the rows above, which show larger gaps: 26-ORD-519, 26-ORD-536, 26-ORD-487.
];

// The verified rulings, newest decided first, one per agency, each still ending after its due date.
export function pickStrip(rulings, holidays, verified = STRIP_VERIFIED) {
  const late = rulings.filter(r => verified.includes(r.ord) && r.received && endOf(r) && endOf(r) > dueDate(r.received, holidays))
    .sort((a, b) => b.decided.localeCompare(a.decided) || a.ord.localeCompare(b.ord));
  const out = [], seen = new Set();
  for (const r of late) {
    if (seen.has(r.agency)) continue;
    seen.add(r.agency); out.push(r);
  }
  return out;
}
