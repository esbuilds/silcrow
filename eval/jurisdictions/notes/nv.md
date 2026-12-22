# Nevada (NV)

**Status: verified. Built as src/clock/jurisdictions/nv.json. Unit business, count 5 ("fifth business day").**

## Rules and sources (all four verified by verify.mjs, 2026-12-15)
- Clock: NRS 239.0107(1), https://www.leg.state.nv.us/nrs/nrs-239.html. Quote: "Not later than the end of the fifth business day after the date on which the person who has legal custody or control of a public book or record of a governmental entity receives a written or oral request from a person to inspect, copy or receive a copy of the public book or record, a governmental entity shall do one of the following, as applicable:"
- Earlier first pass missed this: the page writes some spaces as the HTML entity &#8194;, which a naive strip leaves in place. The sentence is there.
- Notice event: NRS 239.0107(1)(c)(1), same page. Quote: "Provide to the person, in writing, notice of the fact that it is unable to make the public book or record available by that date". Shown as an event, not counted.
- Holidays: NRS 236.015(1), https://www.leg.state.nv.us/nrs/nrs-236.html. Quote: "The following days are declared to be legal holidays for state, county and city governmental offices:" Subsection (2) requires state offices to close on them; subsection (3) moves January 1, June 19, July 4, November 11 and December 25 (Sunday to Monday, Saturday to Friday).
- Calendar: State of Nevada Department of Taxation, 2026 Holiday Closures, https://tax.nv.gov/about-nevada-department-of-taxation/holiday-schedule-copy/. Quote: the twelve-row table from "Monday, January 1 New Years Day" through "Friday, December 25 Christmas Day".

## Business day and the calendar
NRS 239 does not define business day. The holiday table follows the 2026 closure list, which matches NRS 236.015. Nevada Day is October 31 but is observed on the last Friday in October (Oct 30, 2026). Columbus Day, Christmas Eve and Good Friday are not Nevada closures, so they count as business days.

## Caveats for the clerk
- The calendar rule comes from the Department of Taxation's page, an agency calendar on a .gov site. The Governor's office confirms Thanksgiving (Nov 26 and 27) and Christmas (Dec 25) closures. No government-wide 2026 list from DHRD or the Governor was found. If one exists, swap it in.
- Extension: NRS 239.0107(1)(c) lets the agency give notice of the date the record will be available, with no day count, so extension count is null and the clock is not extended in the engine.
- Receipt: no after-hours or closed-day rule, so both flags are false.
- Years matched: 2026 only. 2024, 2025 and 2027 not gathered (see eval/jurisdictions/calendars/nv.json).
- Golden: 6 cases, eval/jurisdictions/golden/nv.json.
