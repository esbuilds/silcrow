// Days excluded from the KRS 61.880(1) clock (v2.1): the days state offices close under KRS 18A.190, with
// its observed-day shift, presidential election day (KRS 2.190), and the Governor's extra days as the
// Personnel Cabinet published them. Built from how the Attorney General counted in eval/ag-cases.json.
// It is not a ruling on Kentucky law.
// Product policy: where AG decisions have counted a day both ways, the clock counts it as a business day,
// so the clerk sees the earlier deadline. Left out on purpose:
// - KRS 2.110-only days (Jan 19, Jan 30, Feb 12, Washington's Birthday, Jun 3, Columbus Day). The AG has
//   counted them both ways (24-ORD-058 and 25-ORD-082 skip them; 26-ORD-173, 24-ORD-046, 25-ORD-059 and
//   25-ORD-061 count them), so treating them as business days gives the earlier deadline.
// - Juneteenth. State offices closed on Jun 19 2025, and 25-ORD-181 still counted it as a business day.
// - Good Friday (a half-day closure, KRS 18A.190(1)(c)). 26-ORD-214 called it a legal holiday in 2026;
//   24-ORD-109 and 24-ORD-256 counted it as a business day in 2024.
// ponytail: Governor's extra days are typed per year; past 2027 the clock leaves them out
// and runs early (the safe side) until the next Personnel memo is added to PUBLISHED.

export const SOURCE = `KRS 18A.190, https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=1386, accessed 2026-11-14:
"(1) State offices shall be closed and state employees shall be given a holiday on the following days: (a) The first day of January plus one (1) extra day; (b) The third Monday in January; (c) Good Friday, one-half (1/2) day; (d) The last Monday in May; (e) The fourth day of July; (f) The first Monday in September; (g) The eleventh day of November; (h) Presidential election day as required under KRS 2.190; (i) The fourth Thursday in November plus one (1) extra day; and (j) The twenty-fifth day of December plus one (1) extra day. (2) When any of the days enumerated in subsection (1) falls on a Saturday, the preceding Friday shall be observed as the holiday, and when any of the days enumerated in subsection (1) falls on a Sunday, the following Monday shall be observed as the holiday. When one (1) extra day is mentioned in paragraphs (a), (i) and (j) of subsection (1), the Governor shall designate the extra day."
KRS 61.880(1), https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=51394, accessed 2026-11-14:
"Each public agency, upon any request for records made under KRS 61.870 to 61.884, shall determine within five (5) days, excepting Saturdays, Sundays, and legal holidays, after the receipt of any such request whether to comply with the request and shall notify in writing the person making the request, within the five (5) day period, of its decision."
Governor's extra days: Personnel Memo 24-20 (2025 holidays), https://extranet.personnel.ky.gov/Personnel%20Memos/2024-20.pdf, and https://extranet.personnel.ky.gov/Pages/Leave.aspx (2026 and 2027), accessed 2026-11-14.
Observed shift: 26-ORD-363 ("State offices were closed on Friday, July 3, 2026, in observance of the Independence Day holiday."). Extra Thanksgiving day: 26-ORD-030.
Policy: a day the AG has counted both ways counts as a business day (Good Friday: 26-ORD-214 against 24-ORD-109 and 24-ORD-256; Lincoln and Washington: 24-ORD-058 and 25-ORD-082 against 26-ORD-173).`;

const PUBLISHED = [
  '2025-11-28', '2025-12-26', '2026-01-02', // Personnel Memo 24-20
  '2026-11-27', '2026-12-24', '2026-12-31', '2027-11-26', '2027-12-23', '2027-12-30', // personnel.ky.gov
];

const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
// nth (1-based) weekday (0 = Sunday) of a month; n = -1 means the last one.
function nthWeekday(y, m, weekday, n) {
  if (n > 0) {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return iso(y, m, 1 + ((weekday - first + 7) % 7) + 7 * (n - 1));
  }
  const lastDay = new Date(Date.UTC(y, m, 0));
  return iso(y, m, lastDay.getUTCDate() - ((lastDay.getUTCDay() - weekday + 7) % 7));
}
// KRS 18A.190(2): Saturday moves to Friday, Sunday to Monday.
const observed = (y, m, d) => { const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return iso(y, m, d + (w === 6 ? -1 : w === 0 ? 1 : 0)); };

export function holidaysFor(y) {
  const days = [
    observed(y, 1, 1), nthWeekday(y, 1, 1, 3), nthWeekday(y, 5, 1, -1), observed(y, 7, 4),
    nthWeekday(y, 9, 1, 1), observed(y, 11, 11), nthWeekday(y, 11, 4, 4), observed(y, 12, 25),
  ];
  if (y % 4 === 0) days.push(iso(y, 11, Number(nthWeekday(y, 11, 1, 1).slice(8)) + 1)); // KRS 2.190: Tuesday after the first Monday
  return days;
}

export const KY_HOLIDAYS = { source: SOURCE, dates: [...new Set([...[2024, 2025, 2026, 2027, 2028].flatMap(holidaysFor), ...PUBLISHED])] };
