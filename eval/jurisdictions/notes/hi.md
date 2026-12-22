# Hawaii (HI)

**Status: verified. Built as src/clock/jurisdictions/hi.json. Unit business, count 10.**

## Access
- capitol.hawaii.gov returns HTTP 403 to a browser-style request for every HRS page, as the brief said. The legislature's own data host, https://data.capitol.hawaii.gov/hrscurrent/..., answers normally and serves the same HRS text. It is used for HRS 8-1. The verify run fetched it without any certificate change.
- The HAR text is served by the Office of Information Practices (https://ags.hawaii.gov/oip/uipa-rules/). It is the state's rule text as the OIP publishes it. The official compiled rules are published by the Lieutenant Governor's office; if we want that exact host, the same sentences need to be found there.
- The first pass and the search results pointed to HRS 92F-11 for a deadline. That statute gives no day count, so the deadline is the rule, HAR 2-71-13(a).

## Rules (all verified by verify.mjs, 2026-12-15)
- Clock: HAR 2-71-13(a). Quote: "The agency shall disclose the record within a reasonable time not to exceed ten business days." Fixed outer limit.
- Notice for segregated records: HAR 2-71-13(b), event. Quote: "Provide a notice in accordance with section 2-71-14 within ten business days". Disclosure within five business days after the notice, quoted as "Disclose the requested record within five business days after providing notice".
- Extension: HAR 2-71-13(c) with 2-71-15. Quote from (c): "shall state that the notice required under section 2-71-14 shall be sent within a reasonable time not to exceed twenty business days following the date when the agency received the request". Quote from 2-71-15: "As used in this chapter, extenuating circumstances exist when:". Count 10 (ten to twenty business days).
- Business day: HAR 2-71-2. Quote: "means a government agency business day within the office hours set forth in section 80-1, HRS, excluding Saturdays, Sundays, and state holidays observed pursuant to chapter 8, HRS."
- Holidays: HRS 8-1, https://data.capitol.hawaii.gov/hrscurrent/Vol01_Ch0001-0042F/HRS0008/HRS_0008-0001.htm. Quote: "The following days of each year are set apart and established as state holidays:" The list includes Good Friday and "All election days, except primary and special election days".
- Calendar: DHRD, Holidays to be observed in 2026 and 2027 (created 01/12/2026), https://dhrd.hawaii.gov/wp-content/uploads/2026/01/State-Holidays-2026-2027-1.pdf. The quote is the Veterans' Day, Thanksgiving and Christmas rows of the 2026 table.

## Calendar years
- 2026: 14 closures, matched by the table (Jan 1, Jan 19, Feb 16, Mar 26, Apr 3 Good Friday, May 25, Jun 11, Jul 3 observed, Aug 21, Sep 7, Nov 3 General Election Day, Nov 11, Nov 26, Dec 25).
- 2027: 12 dates, matched (the DHRD table). Note the table puts Kuhio Day and Good Friday both on Mar 26, 2027, so one closure.
- 2024 and 2025: not gathered.
- The observed rule (Saturday to Friday before, Sunday to Monday after) is shown by the DHRD calendar itself, not by HRS 8-1, which is silent on weekends. The note in the file says so.

## Business day effects
Columbus Day and Christmas Eve are not Hawaii state holidays and count as business days. Good Friday counts as a closure because HRS 8-1 lists it and the DHRD calendar closes for it.

## Golden
6 cases plus one extended case, eval/jurisdictions/golden/hi.json, hand-counted from the calendar before running the engine.

## Caveats
- The extension count of 10 is the gap between the ten-business-day period and the twenty-business-day notice. The engine reads it as an extension, not as a second clock.
- The first pass's receipt question: no after-hours or closed-day rule in the rules, so both flags are false.
