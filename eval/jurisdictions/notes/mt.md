# Montana (MT)

**Status: built as src/clock/jurisdictions/mt.json as a conditional clock. Clock and both production events verified by verify.mjs (2026-12-15). No counted date is ever shown, so no holiday or calendar rule is used. No golden file (see below).**

## Clock
- MCA 2-6-1006(3)(a)(i), https://leg.mt.gov/bills/mca/title_0020/chapter_0060/part_0100/section_0060/0020-0060-0100-0060.html. Quote: "A public agency that is not a local government shall respond to a public information request by acknowledging receipt of the request within 5 business days of the agency's designated contact person receiving the request."
- clock.kind conditional. Condition, in the statute's words: "A public agency that is not a local government". Requires acknowledge. This binds state agencies only.
- Local governments: 2-6-1006(2) says only "respond in a timely manner", a non-numeric duty, so no clock for that branch.
- Receipt: no after-hours or closed-day rule in 2-6-1006, so both flags are false.

## Production deadlines (events, not counted)
These correct the first pass, which said the statute set no production deadline for state agencies.
- 2-6-1006(3)(a)(i)(B): "providing a specified public record to the requesting person within 5 working days of the agency's acknowledgment of receipt of the request if the request is for a single, specific, clearly identifiable, and readily available public record". Not for requests only for a specified person or property (3)(a)(ii).
- 2-6-1006(3)(b)(i)(A): "90 days of the agency's acknowledgment of the request", which may go to 6 months under (3)(b)(i)(B) with written notice that 90 days is not feasible.
- Both shown as events with their own verified rules (produce, produce90).

## Business-day and holiday text (not used by the clock)
- MCA 1-1-216(2)(c): "All other days are business days." Fetched at https://leg.mt.gov/bills/mca/title_0010/chapter_0010/part_0020/section_0160/0010-0010-0020-0160.html. Not used by the file.
- MCA 1-1-216(1) lists legal holidays, including state general election day. Not used, since no date is counted.

## Calendar not gathered
The first pass found no usable official 2026 closure list for Montana: app.mt.gov omits Veterans' Day and the Nov 3 general election, and the HR holiday policy has no dates and omits general election day. Not needed for a conditional clock, but it blocks any later counted clock for Montana.

## No golden file
A conditional clock never counts a date, so there is nothing to count by hand. The golden test is built around counted dates. If we want a golden file anyway, it would list the condition cases with no due date.

## Open point
The statute's (3)(a)(i) acknowledgment is the only numeric deadline for state agencies. Whether the screen should show it as a first deadline is a product decision, not a legal one.
