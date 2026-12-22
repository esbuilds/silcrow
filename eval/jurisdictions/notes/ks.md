# Kansas (KS)

**Status: built, 3 business days. All 7 rules verified by eval/jurisdictions/verify.mjs on 2026-12-15.**

## Clock
- Statute: K.S.A. 45-218(d). Quote verified at ksrevisor.gov and kslegislature.gov: "Each request for access to a public record shall be acted upon as soon as possible, but not later than the end of the third business day following the date that the request is received."
- Kind: fixed, unit business, count 3, requires decide-and-notify.
- Counting: day zero is the date received; weekends and the executive-branch closures are skipped. No after-hours or closed-day rule, so both receipt flags are false.
- K.S.A. 45-217(b) defines "business day": "any day other than a Saturday, Sunday or day designated as a holiday by the congress of the United States, by the legislature or governor of this state or by the respective political subdivision of this state." Read at https://www.ksrevisor.gov/statutes/chapters/ch45/045_002_0017.html on 2026-12-17. Until then this note wrongly said the term wasn't defined.
- The table treats the Department of Administration's closures as closed days, less two.
- Changed 2026-12-17: the day after Thanksgiving and Christmas Eve 2026 are on the executive-branch calendar and not in K.S.A. 35-107, so the clock counts them (openForLocalBodies in the calendar file). Not confirmed: whether the governor designated them, which 45-217(b) would exclude. Counting them gives the earlier date either way. The annotation to 35-107 (City of Lawrence v. McCormick, 275 Kan. 509 (2003)) says the Friday after Thanksgiving isn't excluded when counting a municipal court appeal.
- Limit: the Friday off for a Saturday holiday and the Monday off for a Sunday one come from the calendar, not 35-107. The next are June 18 and July 5, 2027. A local body open on one of them has a deadline one business day earlier than this clock's.
- Event (shown, not counted): if access is not granted immediately, the custodian gives a detailed explanation of the cause for further delay and the earliest date the record is available. No day count.
- Extension: none with a day count. Tolling: none found.

## Holidays
- Holiday statute: K.S.A. 35-107(a), quoted in full from ksrevisor.gov. That statute lists ten legal public holidays, including Presidents' Day and Columbus Day.
- Calendar: Kansas Department of Administration, "Holidays for State of Kansas Executive Branch Employees," pages for 2024, 2025, 2026 and 2027, all fetched and quoted. This is the executive-branch list, which is the one used.
- Differences from the statute: the calendar drops Presidents' Day and Columbus Day (both are business days here) and adds Juneteenth, the day after Thanksgiving, and Christmas Eve (2026 only). Saturday holidays move to Friday and Sunday holidays to Monday, as the 2026 and 2027 pages show.
- Dec. 31, 2027 (New Year's Day 2028 observed) is on the 2027 page and is in the table.
- Golden cases: 8, counted by hand (eval/jurisdictions/golden/ks.json).
- Calendar years matched: 2024, 2025, 2026, 2027.

## Notes for the clerk
- The K-State university calendar and third-party sites show different discretionary-day dates; those are not state closures and are not used.
