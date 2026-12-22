# Louisiana (la)

Statute: La. R.S. 44:32(D)(1), https://legis.la.gov/Legis/Law.aspx?d=99691 (the legislature's own site). Active-use event: La. R.S. 44:33(B)(2), https://legis.la.gov/Legis/Law.aspx?d=99701.

Clock kind: conditional. The clock is the five-day written determination, and it applies only "in any case in which a record is requested and a question is raised by the custodian of the record as to whether it is a public record." Because the count applies only when that condition is met, no due date is computed. The clock line shows the condition and the quote.

Unit: the statute counts "days, exclusive of Saturdays, Sundays, and legal public holidays," which is the working-day count. Count 5, unit working.

Events (not counted):
- 44:33(B)(2), active use: if the record is not immediately available because it is in active use, the custodian "shall promptly certify this in writing to the applicant, and in his certificate shall fix a day and hour within three days, exclusive of Saturdays, Sundays, and legal public holidays, for the exercise of the right granted by this Chapter." Verified as rule "activeUse".
- 44:33(B)(1): if the record is not in active use, it is "immediately presented" to the applicant. Not a count; not added as a rule.

Receipt: the five days count from "the receipt of the request" (44:32(D)(1)). No after-hours or closed-day rule was found, so both flags are false.

Holidays: no table is built for Louisiana. A conditional clock computes no date, so the table is empty. A table of Louisiana legal public holidays (La. R.S. 1:55 and the state's official calendar) would be needed before a date is shown; it was not searched in this pass.

Golden: none, because no due date is computed for a conditional clock. Note for the test owner: the generic "due date moves forward" test in test/jurisdiction-clocks.test.js filters built jurisdictions by unit only, so it fails for Louisiana (dueDate returns null). That test should use the engine's counts() predicate. Not edited here.

Scope: 44:32 and 44:33 were the only sections read. The statute's provisions on whether a request may be denied or records in storage (the "storage" wording in the task) were not read in full; the conditional clock was taken from the 44:32(D)(1) text itself.
