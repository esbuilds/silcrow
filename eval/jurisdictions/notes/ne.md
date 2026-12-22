# Nebraska (NE)

**Status: built, 4 business days, but the holiday calendar is rule-based, not a dated list. All 6 rules verified by eval/jurisdictions/verify.mjs on 2026-12-15. The holiday approach is an open question (see the last section).**

## Clock
- Statute: Neb. Rev. Stat. 84-712(4). Verified at nebraskalegislature.gov. The clause quoted is "Upon receipt of a written request for access to or copies of a public record, the custodian of such record shall provide to the requester as soon as is practicable and without delay, but not more than four business days after actual receipt of the request."
- Count: "The four business days shall be computed by excluding the day the request is received." Verified.
- Business day: "Business day does not include a Saturday, a Sunday, or a day during which the offices of the custodian of the public records are closed." Verified. The test is the custodian's own closures, so a county or city custodian can have different closed days than the state list the table uses.
- Kind: fixed, unit business, count 4, requires decide-and-notify. No after-hours or closed-day receipt rule, so both flags are false.
- Extension: 84-712(4)(c) allows a written explanation and the earliest practicable date when the request cannot be filled within four business days. No day count, so the extension count is null.
- Tolling: the requester's ten business days to respond to a cost estimate is a closing rule (the custodian need not proceed), not a pause. Not modeled.

## Holidays
- Statute quoted: Neb. Rev. Stat. 62-301(1), verified. It lists the holidays "for the purposes of the Uniform Commercial Code and section 62-301.01," so it is the enumerated list, not a state-office rule. Neb. Rev. Stat. 25-2221 gives courts a similar list.
- Official schedule: Department of Administrative Services, State Personnel Holiday Schedule (das.nebraska.gov/personnel/holiday.html). It lists holidays by rule, with no dated 2026 or 2027 list anywhere on the site. Its weekend rule is verified: a holiday on the first day of a weekend is observed the day before, and one on the second day the day after.
- The DAS list includes Arbor Day (last Friday in April), Columbus Day, and the day after Thanksgiving. It does not include Good Friday, Election Day, or Christmas Eve.
- Changed 2026-12-17: the clock counts Arbor Day and the day after Thanksgiving (openForLocalBodies in the calendar file). 84-712(4) turns on the custodian's own offices, and a local office can be open on both.
- The table applies the DAS rules to each year. The 2026 and 2027 dates in calendars/ne.json are derived from those rules, so the calendar test compares the table with its own rules. That is the weak point.
- University of Nebraska closures (Christmas break, December 25 to 29) and the Legislature's calendar are not state-office closures and are not counted.
- No dated 2024 or 2025 list was found.
- Golden cases: 7, counted by hand (eval/jurisdictions/golden/ne.json).

## Open question
Nebraska has no dated official 2026 closure list, only the DAS rules. The table is built from those rules. If a dated DAS list is required, drop NE: remove the holiday and calendar rules (or the file), and it returns to unbuilt. The clock itself, 84-712(4), is verified either way.
