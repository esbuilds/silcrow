# Oregon (or)

**Status: unverified.** The clock rule (ORS 192.324(2)) and the information toll rule (ORS 192.329(4)(a)) cannot be verified by eval/jurisdictions/verify.mjs as the page is served. The Legislature's ORS 192 page (https://www.oregonlegislature.gov/bills_laws/ors/ors192.html) is encoded in windows-1252: the apostrophe in "public body's" is byte 0x92. verify.mjs decodes pages as UTF-8, so every quote containing an apostrophe fails. The quote was not altered to pass. No UTF-8 or PDF copy of ORS chapter 192 exists on the same domain (the .pdf path returns 404). The Oregon clock stays unbuilt until a UTF-8 copy is available or the verifier handles windows-1252.

**Statute.** ORS 192.324(2): "the public body shall within five business days after receiving the request acknowledge receipt of the request or complete the public body's response to the request." This sentence applies to an individual identified in the body's procedure under ORS 192.324(7)(a); the file records that limit in the receipt note.

**Clock kind.** Fixed: five business days. Requires: acknowledge (or complete). The response may be an acknowledgment, which is why requires is acknowledge rather than produce.

**Event (verified).** ORS 192.329(5): "As soon as reasonably possible but not later than 10 business days after the date by which a public body is required to acknowledge receipt of the request under ORS 192.324, a public body shall:" This is the second hard deadline (completion), shown as an event, rule "complete". It is not counted in the clock.

**Tolls.**
- Fees (verified): ORS 192.329(3)(a), "If a public body has informed a requester of a fee permitted under ORS 192.324 (4), the obligation of the public body to complete its response to the request is suspended until the requester has paid the fee, the fee has been waived by the public body pursuant to ORS 192.324 (5) or the fee otherwise has been ordered waived." Toll "fees", rule "toll-fees".
- Information or clarification (unverified, apostrophe): ORS 192.329(4)(a), rule "toll-information". The statute suspends the duty to complete the response until the requester provides the information or affirmatively declines.

**Receipt.** No after-hours or closed-day rule in ORS 192.324. The clock counts from the date received.

**Holidays.** Three sources.
- ORS 187.010 (verified, rules "holidays" and "observed"): Sunday to the following Monday, Saturday to the preceding Friday.
- DAS Policy 60.010.01 (verified, rule "calendar"): the paid-holiday list, which includes "The Friday after Thanksgiving Day."
- DAS 2026 Holiday Closures page (verified, rule "calendar-2026"): the 2026 dates, including Friday July 3 and Friday November 27.

Disagreement: the Friday after Thanksgiving is on the DAS list and not in ORS 187.010. Changed 2026-12-17: the clock counts it (openForLocalBodies in the calendar file). ORS 192.311(1) defines a business day as one that isn't a weekend or legal holiday and on which a paid employee reports to work, and the Friday isn't a legal holiday. The file used to say chapter 192 doesn't define the term, which was wrong. The Oregon Judicial Department's courts close on ten statutory holidays without it, so its 2027 list differs on that day only.

**Years.** 2026 matches the DAS list exactly. 2027 is computed from the same rules and cross-checked against the Judicial Department's 2027 list. The DAS 2027 calendar PDF has shaded holidays that could not be read from its text. No DAS list for 2024 or 2025 was found in readable form, so those years are absent.

**Extension.** None in ORS 192.324 or 192.329 with a count.

**Golden cases.** Four hand counts. All four match the engine with the rules forced to verified.

**Unresolved.** The clock must be verified before OR is built. Resolve the encoding problem first, then rerun verify for "or".
