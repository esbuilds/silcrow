# Michigan (MI)

**Status: verified. Built as src/clock/jurisdictions/mi.json. Unit business, count 5.**

## Rules and sources (all six verified by verify.mjs, 2026-12-15)
- Clock: MCL 15.235(2), https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-15-235. Quote: "a public body shall, subject to subsection (10), respond to a request for a public record within 5 business days after the public body receives the request". Kind fixed.
- Receipt: MCL 15.235(1), same page. Quote: "A written request made by facsimile, electronic mail, or other electronic transmission is not received by a public body's FOIA coordinator until 1 business day after the electronic transmission is made." Flags stay false (earlier deadline). The file's receipt.note tells the clerk to add one business day for emailed or faxed requests. The engine cannot model that; it goes to the engine owner.
- Extension: MCL 15.235(2)(d), count 10 business days, one notice only.
- Deemed denial event: MCL 15.235(3), same page. Shown as an event, not counted.
- Holidays: MCL 435.101(1), https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-435-101. Quote: "The following days are considered and treated as the first day of the week, commonly called Sunday, and as public holidays or half-holidays:"
- Calendar: State of Michigan State Holidays, https://www.michigan.gov/som/government/state-holidays. Quote: "The calendar dates for 2026 are: January 1 January 19 February 16 May 25 June 19 July 3 September 7 November 3 November 11 November 26 and 27 December 24 and 25 December 31"

## Business day definition
MCL 15.232 (fetched 2026-12-15) has no definition of "business day". The holiday table therefore follows the state's official closure calendar, less the four days below. The clerk should know that MCL 435.101 is a longer list (it includes Lincoln's Birthday and Columbus Day), and that those days are business days here because state offices stay open on them.

## Holiday table and calendar years
- Table: New Year's Day, Juneteenth, Independence Day, Veterans Day, Christmas (fixed; Saturday holidays move to Friday, per the 2026 calendar's July 3); MLK, Presidents' Day, Memorial, Labor and Thanksgiving.
- Changed 2026-12-17: the day after Thanksgiving, Christmas Eve, New Year's Eve and General Election Day (even years) are State closures only. MCL 435.101 names none of them, so the clock counts them (openForLocalBodies in the calendar file).
- Limit: the Friday off for a Saturday holiday comes from the state calendar, not MCL 435.101. The next one is June 18, 2027. A local body open that Friday has a deadline one business day earlier than this clock's.
- Calendars file (eval/jurisdictions/calendars/mi.json): 2025 and 2026 found on the official page. 2026 matches the table on all 14 dates, less the four above. 2027: no official list found (Vacation Tracker and similar sites disagree; not used). 2024: not found.
- Golden: 7 cases plus 1 extended, in eval/jurisdictions/golden/mi.json, hand-counted before running the engine.

## Known limits
- 2027 deadlines rest on the same rules, not on an official 2027 list. If an official 2027 Michigan memorandum appears, check it against the table.
- Christmas Eve and New Year's Eve are on the state list as printed; the statute does not list them. It does list Juneteenth (MCL 435.101(1)(f)).
- MCL 15.240 (appeal) was not checked.
