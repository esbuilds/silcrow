# Maryland (md)

Statute: Md. Code, General Provisions 4-203, fetched from https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=ggp&enactments=false&section=4-203 (the General Assembly's own site). The page is a live statute page; the plain version used by the verifier matched.

Clock (chosen): 4-203(a)(1), "the custodian shall grant or deny the application promptly, but not more than 30 days after receiving the application." Calendar days, fixed, requires decide-and-notify. Why this one: it is the first hard deadline the statute sets on every request. The statute uses "working days" where it means business days, and plain "days" elsewhere, so this is calendar days. No roll-forward was modeled because no computation-of-time rule was quoted; a deadline on a weekend or holiday is shown as the 30th day.

Events shown beside the clock (not counted):
- 4-203(b)(2), delay notice: "If the custodian reasonably believes that it will take more than 10 working days to produce the public record, the custodian shall indicate in writing or by electronic mail within 10 working days after receipt of the request:" (rule "delay", verified).
- 4-203(c)(1)(i), denial statement: "within 10 working days, give the applicant a written statement that gives: ..." This sentence was not added as a rule; it can be added as an event if the app shows denial steps.
- 4-203(b)(3): failure to produce in accordance with (b) is a denial, unless the custodian has complied with (b)(2) and is working with the applicant in good faith.
- 4-203(a)(2): requests under section 4-356 have 50 days. Not modeled.

Extension: 4-203(d)(1), "Any time limit imposed under this section: (1) with the consent of the applicant, may be extended for not more than 30 days;" The extension needs the applicant's consent. Modeled as 30 calendar days; the engine adds it to the 30-day date.

Receipt: no after-hours or closed-day rule in 4-203, so both flags are false and the clock counts from receipt by the custodian. This is the earlier deadline.

Holidays: none used. The clock counts calendar days, so the table is empty and the holiday words are a placeholder. No Maryland holiday calendar was built or verified.

Golden cases: 4 hand counts plus one extension case, in eval/jurisdictions/golden/md.json. They pass.

Verify: clock, delay and extension all verified.

Unresolved: the computation-of-time rule (whether a day that falls on a weekend or holiday moves forward) was not checked. The Maryland General Provisions section on computation of time (1-203) was fetched and did not contain the words searched for, so it was not quoted. If a roll-forward rule is found, add it with rollForward and rebuild the table.
