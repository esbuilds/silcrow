# New Jersey (NJ)

**Status: built, 7 business days (the earlier deadline). All 9 rules verified by eval/jurisdictions/verify.mjs on 2026-12-15.**

## Clock
- Statute: N.J.S.A. 47:1A-5(i)(1), as amended by P.L.2024, c.16 (OPRA). Verified at pub.njleg.gov/Bills/2024/PL24/16_.HTM: "a custodian of a government record shall grant access to a government record or deny a request for access to a government record as soon as possible, but not later than seven business days after receiving the request". The 2020 text is superseded and not used.
- Kind: fixed, unit business, count 7, requires decide-and-notify. By our choice, the 7-day clock is the one built and the 14-day path is an event.
- Event (own rule, verified): "or 14 business days if the request is for a commercial purpose or if the records have to be reviewed by the public agency" (rule `commercial`).
- Event (verified): the custodian "shall notify the requestor of the additional response time within seven business days" (rule `notice`).
- Receipt: counts from "after receiving the request." No after-hours or closed-day rule, so both flags are false.
- Business day: OPRA does not define it. The table uses the State Agency Holiday Schedule as the closure list.
- Extension: no day count beyond the 14-day event.
- Tolling: none modeled. The 2024 text has a state-of-emergency relief clause that is not a pause.

## Holidays
- Holiday statute: N.J.S.A. 11A:6-24.1(a), the paid holidays for State government employees, as amended by P.L.2020, c.76 (verified at njleg.state.nj.us/2020/Bills/AL20/76_.HTM). It lists Good Friday, Veterans' Day, Thanksgiving, Christmas, and "any general election day in this State." The 2020 law also made Juneteenth "the third Friday in June."
- Note: the first pass cited N.J.S.A. 36:1-1 as the holiday list. The search turned up no current 36:1-1 text, and the state's own page relies on 11A:6-24.1, so 11A:6-24.1 is used.
- Calendar: New Jersey state holidays page (nj.gov/nj/about/facts/holidays.shtml), the 2025 list, the 2026 State Agency Holiday Schedule, and the 2027 list of holidays observed by State agencies. All verified.
- Resolved conflict: the Division of Revenue's bank holiday table shows Independence Day 2027 on July 4. It is a different list and is not used. The state page shows July 5 (observed), which the table follows.
- The general election day entry runs from 2024 to 2027 only. The Tuesday after the first Monday in November is the first Tuesday in those years, since none of those Novembers begins on a Tuesday; a later year needs the rule checked.
- Saturday holidays move to the Friday before and Sunday holidays to the Monday after, as the state page shows for Independence Day 2026 and 2027 and New Year's Day 2028 (observed Friday, December 31, 2027).
- The day after Thanksgiving is not a State holiday; it counts as a business day.
- Changed 2026-12-17: the clock counts Good Friday and General Election Day (openForLocalBodies in the calendar file). 11A:6-24.1 covers State employees only, and 36:1-1, whose text is in the same 2020 act, names both days only for bills, checks and notes.
- Limit: the Friday off for a Saturday holiday comes from the State page. A local body open on that Friday (next, December 24, 2027) has a deadline one business day earlier than this clock's.
- Golden cases: 7, counted by hand (eval/jurisdictions/golden/nj.json).
- Calendar years matched: 2025, 2026, 2027. The page has no 2024 list.
