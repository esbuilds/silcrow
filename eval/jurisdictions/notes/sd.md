# South Dakota (sd)

**Statute.** SDCL 1-27-37(1), from the Legislature's official statute page (https://sdlegislature.gov/api/Statutes/1-27-37.html; the public statute page on sdlegislature.gov needs JavaScript, so the API page was used for the same text). The operative sentence: "The public record officer shall promptly respond to the written request but in no event later than ten business days from receipt of the request."

**Clock kind.** Fixed: ten business days. Subsection (1) lets the officer respond by providing the record, denying it, or acknowledging receipt with an estimate of the time needed. The first hard deadline is the ten-day respond-by date, so requires is decide-and-notify.

**Holidays.** SDCL 1-5-1 (rule "holidays") lists the legal holidays, and its second sentence (rule "observed") moves a holiday that falls on a Sunday to the following Monday and one that falls on a Saturday to the preceding Friday. The state employee handbook (Bureau of Human Resources, Holidays section, rule "calendar") gives the same list and observance for state employees: "The State of South Dakota recognizes the following holidays:". Handbook and statute agree. Juneteenth is on both. The handbook says "eleven legal holidays"; the list has eleven entries. The DLR closure page, which lists ten holidays and omits Juneteenth, is out of date and was not used.

**Calendar years.** The handbook gives a rule, not a year-by-year list. The 2024, 2025, 2026 and 2027 dates in calendars/sd.json are the rule applied to each year. Dates were not copied from a separate closure calendar. December 31, 2027 is included because New Year's Day 2028 falls on a Saturday and moves to the preceding Friday under the statute.

**Governor and President appointments.** 1-5-1 also makes legal any day appointed by the President or the Governor. Those one-off days are not in the table. They are not published lists, so none are modeled.

**Receipt.** SDCL 1-27-37 has no after-hours or closed-day rule, so both flags are false and the clock counts from the date received, which gives the earlier deadline.

**Clarification (1-27-37(3)).** The officer may require the requester to clarify an unclear request. If the requester does not respond within ten business days, the request is deemed withdrawn. That is a withdrawal, not a pause of the clock, so no toll is listed. The statute does not say the clock stops during clarification.

**Extension.** Subsection (2) allows additional time under (1)(c) for clarification, locating records, notifying third parties, or deciding exemptions. The statute sets no count, so the extension count is null. Any further delay is the officer's acknowledgment with an estimate.

**Events not modeled.** Subsection (5) says what happens if the officer fails to respond within ten business days; the exact effect was not copied into a rule and is not modeled. A clerk should read subsection (5) directly before relying on any consequence of a missed date.

**Verify.** clock, holidays, observed: verified. calendar (handbook): verified, with the caveat above that the handbook is a rule and not a per-year closure list.

**Unresolved.** The handbook is dated 6/24/2026 and the calendar years 2024, 2025 and 2027 are rule-derived, not copied from published lists. Confirm with the Bureau of Human Resources if a judge or agency asks for the published year list.
