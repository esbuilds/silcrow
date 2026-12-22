# Delaware (de)

Statute: 29 Del. C. 10003(h)(1), https://delcode.delaware.gov/title29/c100/index.html. The quoted sentence is "The public body shall respond to a FOIA request as soon as possible, but in any event within 15 business days after the receipt thereof, either by providing access ..., denying access ..., or by advising that additional time is needed because the request is for voluminous records, requires legal advice, or a record is in storage or archived."

Clock: fixed, 15 business days, decide-and-notify. The count starts from the date of receipt, which gives the earlier deadline because the statute has no after-hours or closed-day rule. Receipt flags are false.

Extension: the statute allows more time when the request is for voluminous records, requires legal advice, or a record is in storage or archived, and the public body must give a good-faith estimate of the additional time. No day count is set, so the extension has count null and no extension date is computed.

Holidays: 1 Del. C. 501(a) lists the legal holidays. (b) moves a holiday on a Sunday to the Monday after and one on a Saturday to the Friday before. (a)(11) makes Saturdays holidays, which the weekend skip already covers. (a)(12) makes the general election day a holiday in even years. The official calendar is the Division of Human Resources State Holidays page for each year, https://dhr.delaware.gov/holidays/2026.shtml, 2027.shtml and 2025.shtml. The 2024 page returned 404, so 2024 is not in the table.

Calendar decisions for the engine owner:
- Election Day is encoded as the Tuesday after the first Monday in November, using the nth weekday entry (Tuesday, first, with years even, from 2026 to 2030). Nov 1 is never a Tuesday in 2026 through 2030, so the first Tuesday of November equals Election Day in that range.
- Return Day (Nov 5, 2026) is encoded as a closed day because the official 2026 page lists it statewide. The statute, 501(a)(13), makes Return Day a holiday only in Sussex County, after noon. Outside Sussex the offices stay open, so under the rule that a legal holiday on which offices stay open is a business day, Return Day should count as a business day statewide. That gives the earlier deadline. Counting it as a closed day gives the later deadline. The jurisdiction file follows the official list. This is an open question.
- The 2027 page lists New Year's Day 2028, observed Dec 31, 2027, and the table counts it.
- The DHR 2026 page notes that the observed Independence Day may differ for 24/7 facilities. Silcrow uses the state office date.

Verify: all five rules verified by script (clock, holidays, calendar 2026, calendar-2025, calendar-2027).

Golden: six cases hand counted (MLK, Good Friday, Election Day and Return Day, Christmas and New Year, Independence Day observed, a Friday receipt, and a weekend-adjacent case). All six pass.

Events: none. The statute has no separate acknowledgment deadline. Tolls: none. The statute does not say the clock pauses for information or fees.

Unresolved: the Return Day decision above; 2024 calendar; Election Day outside 2026 through 2030.
