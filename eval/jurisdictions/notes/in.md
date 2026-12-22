# Indiana (in)

Statute: Indiana Code 5-14-3, PDF from https://iga.in.gov/ic/2026/Title_5/Article_14/Chapter_3.pdf (the General Assembly's own site; text extracted with pdftotext).

Settling the disagreement (the outside reports differed between 24 hours and 7 days): the two numbers are different triggers in IC 5-14-3-9.
- 9(b)(2): a denial of disclosure occurs when the person is physically present in the office, makes the request by telephone, or requests enhanced access, and "(2) twenty-four (24) hours elapse after any employee of the public agency refuses to permit inspection and copying of a public record when a request has been made;". This is in-person or phone. It is an event in the file, not a count, because 24 hours is not a calendar-date count.
- 9(c): "If a person requests a copy or copies of a public record by mail, by facsimile, or through an electronic portal under section 3.3 of this chapter, a denial of disclosure does not occur until seven (7) days have elapsed from the date the public agency receives the request." This is the clock: calendar days, from receipt, requires decide-and-notify. The clock is a deemed-denial date, not a deadline to respond.

Email is not named in 9(c). The statute names mail, facsimile and the electronic portal under section 3.3. Email requests are not covered by the seven-day sentence or by the 24-hour sentence as written. For a Silcrow email intake the statute gives no day count; this is an open question. The file does not apply the seven days to email.

Other events in the statute, not modeled:
- IC 5-14-3-3 (section number not confirmed in this pass): if the agency does not deny the request, "within a reasonable time after the request is received by the agency the public agency shall either: (1) provide the requested copies to the person making the request;" This is the agency's real response duty for a request that is not denied, and it is qualitative. Because it is not a number, it would make the clock "none" if it were the first duty; the file keeps the deemed-denial date as the clock by our choice and notes this.
- 9(c) and 9(b)(2) are the only deemed-denial timing rules found in section 9.
- 4.4 has its own 24-hour and 7-day paragraph for requests in the record-confirmation context; it is not the general rule and is not modeled.

Receipt: the statute counts from the date the agency receives the request. No after-hours or closed-day rule is in 9(c). Both flags are false, so the clock counts from receipt, the earlier deadline.

Holidays: none used. The seven-day clock counts calendar days, so no holiday table is built.

Extension: none in the statute for this clock; not modeled.

Golden cases: 3 hand counts in eval/jurisdictions/golden/in.json; they pass.

Verify: clock and deemed24 verified (quotes found at the official PDF).

Unresolved: email requests (not named in 9(c)); the section number of the reasonable-time sentence should be confirmed; whether a seven-day deemed denial counts as a "due date" for the app's purposes is an open question.
