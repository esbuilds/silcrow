# Idaho (id)

Statute: Idaho Code 74-103(2), https://legislature.idaho.gov/statutesrules/idstat/Title74/T74CH1/SECT74-103/ (the legislature's own site). Quote: "A public agency or custodian shall either grant or deny a resident's request to examine or copy public records within three (3) working days of the date of the receipt of the request for examination or copying."

Clock kind: fixed. Unit: working days (3), because the statute says "working days" and the holiday table applies. Requires: decide-and-notify (grant or deny).

Nonresident requests: the same subsection sets 21 days (calendar, from receipt) for a request from a person who is not a resident and not employed by a resident. The clock here is the resident clock, the earlier of the two, so a nonresident request shows an earlier date than the statute gives. Not modeled; the 21-day sentence should be quoted if the app adds a residency input.

Receipt: the statute counts from the date of receipt. No after-hours or closed-day rule was found, so both flags are false.

Extension: the statute says that if more time is needed to locate or retrieve the records, the agency notifies the requester in writing and provides the records "no later than ten (10) working days following the person's request" for a resident (thirty-five days for a nonresident). The engine counts an extension from the first due date, so the modeled extension is 7 working days after the 3-working-day deadline. That puts the extended date at 10 working days after the request, which is what the statute says. The quote in rule "extension" is the statute's own sentence.

Holidays: Idaho Code 73-108 lists Jan 1, MLK Day (third Monday in January), Washington's Birthday (third Monday in February), Memorial Day (last Monday in May), July 4, Labor Day (first Monday in September), Columbus Day (second Monday in October), Nov 11, Thanksgiving (fourth Thursday in November) and Dec 25, plus holidays set by the President or governor. The statute moves a Saturday holiday to the preceding Friday and a Sunday holiday to the following Monday; the table uses that observed rule.

Calendar decisions:
- The Secretary of State's 2026 state holiday list (https://sos.idaho.gov/state-holidays/) includes Juneteenth (Friday, June 19, 2026). The statute does not list it. The table follows the official list and enters June 19, 2026 as a one-off closure.
- The same SOS list shows Independence Day on Saturday, July 4, 2026, with no Friday observance. The statute's Saturday rule makes Friday, July 3 a holiday, and the table uses the statute.
- The calendar rule quotes a sentence from that page's Christmas entry ("Recognized as a statewide holiday and widely celebrated across Idaho."), because the page has no sentence that says offices close. That is a weak quote; the table itself is the page's list. A clerk should not rely on this quote for legal weight.
- Only 2026 is matched. The SOS page showed only the upcoming year. 2024, 2025 and 2027 are not yet copied from an official page, so the test covers 2026 only. A 2027 list was seen in a search snippet, not fetched, and was not used.
- The governor's proclamations and the America250 executive order (EO 2026-06) are not in the table; the search did not confirm any closure from them.

Golden cases: 7 hand counts in eval/jurisdictions/golden/id.json plus one extension case. All pass.

Verify: clock, extension, holidays and calendar all verified (quote found at the official URL).

Unresolved: 2024, 2025 and 2027 calendars; nonresident 21-day clock; the weak calendar quote.
