# Maine (ME)

**Status: built, 5 working days, for acknowledgment. All 7 rules verified by eval/jurisdictions/verify.mjs on 2026-12-15.**

## Clock
- Statute: 1 M.R.S. 408-A(3). Verified at legislature.maine.gov: "The agency or official having custody or control of a public record shall acknowledge receipt of a request made according to this section within 5 working days of receiving the request and may request clarification concerning which public record or public records are being requested."
- Kind: fixed, unit working, count 5, requires acknowledge (as decided: the 5 working days is an acknowledgment deadline, not a decision deadline).
- Receipt: 408-A(3) says the date a request is received is the date a sufficient description of the record reaches the office that maintains it. No after-hours or closed-day rule, so both flags are false.
- Events (shown, not counted): the denial notice under 408-A(4), which also runs 5 working days from receipt; and the good-faith time estimate under 408-A(3), given "within a reasonable time," with no day count.
- Extension: none with a day count. The statute asks the agency to make a good-faith effort to respond within the estimated time frame.

## Holidays
- Holiday statute: 4 M.R.S. 1051. Verified text includes the list and the Sunday-to-Monday rule. The statute says nothing about Saturdays.
- Calendar: Maine Bureau of Human Resources, Holiday Schedule (employees not covered by collective bargaining), 2026 and 2027 columns, quoted in full from maine.gov/bhr.
- Saturday holidays: the Bureau's schedule moves them to the Friday before (Juneteenth and Independence Day 2026; Juneteenth and Christmas 2027). The table follows this. Limit: 4 M.R.S. 1051 doesn't move a Saturday holiday, so a local body open on that Friday (next, June 18, 2027) has a deadline one working day earlier than this clock's.
- Changed 2026-12-17: the Friday after Thanksgiving is on the Bureau's schedule and not in 4 M.R.S. 1051, so the clock counts it (openForLocalBodies in the calendar file).
- New Year's Day is an exception. Its entry has observed Saturday 0, because the 2027 schedule does not list December 31, 2027 for New Year's Day 2028. This is a judgment call we made.
- Christmas Eve is on the Judicial Branch's schedule and not on the executive branch's; it is not counted.
- Not included: the Bureau's 2024 and 2025 schedules were not found on the current page. The Secretary of State's BMV letter gives 2025 Patriot's Day (April 21) and Thanksgiving Friday (November 28), but that is a different agency's list and is not used.
- Golden cases: 7, counted by hand (eval/jurisdictions/golden/me.json).
- Calendar years matched: 2026, 2027.
