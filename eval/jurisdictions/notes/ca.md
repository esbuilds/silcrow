# California (ca)

**Status: built December 17, 2026, with two versions of the rule. Everything below "Earlier passes" is history.**

## The rule, by the date a request was received
- Through December 31, 2026: 10 days, extension up to 14 days. From January 1, 2027: 10 business days, extension up to 14 business days (AB 1821, Stats. 2026, ch. 899). Both are Gov. Code 7922.535(a) and (b).
- **Pending requests are our choice, not the law's.** The chaptered bill has three sections and says nothing about a request already pending on January 1, 2027. Silcrow keeps the 10-day rule for one received before that date. It gives the earlier date: 10 calendar days never end after 10 business days, and the same goes for the extension.
- After hours on December 31 counts as received on December 31, so the old rule applies.
- How it works: ca.json lists `versions`, and `ruleOn` (src/clock/engine.js) picks one by the received date. The file has no clock of its own, so code that forgets to pick a version shows no date.

## Sources
All from the Legislature's official bulk files at downloads.leginfo.legislature.ca.gov, read section by section and checked word for word by verify.mjs.
- pubinfo_2025.zip: 7922.535 as in force January 1, 2026 (Stats. 2025, ch. 34), and Code Civ. Proc. 12a.
- pubinfo_2023.zip: 7922.535 as in force January 1, 2022. The deadline sentence is the same. The extension sentence says the same thing in other words ("No notice shall specify a date that would result in an extension for more than 14 days"), so it's quoted as its own rule.
- pubinfo_2027.zip: 7922.535 as amended January 1, 2027, Gov. Code 6700 and 6701, and Code Civ. Proc. 12b.
- verify.mjs reads only the byte ranges it needs, since an archive runs to 1.3 GB. It checks each file against the zip's CRC-32 and records the file's SHA-256, the archive's size and its date.

## Choices that give the earlier date
- **Weekends under the old rule.** Code Civ. Proc. 12a moves a last day on a weekend or holiday to the next open day. The clock leaves it where it falls. Moving it would also start the extension from the moved day, which could run past 24 days from receipt.
- **Holidays under the new rule.** Eight are skipped: New Year's Day, Presidents' Day, Memorial Day, Independence Day, Labor Day, Veterans Day, Thanksgiving and Christmas. All are in 6700(a) and apply to cities and counties.
- **Martin Luther King, Jr. Day counts as a business day.** 6700(a)(23)(B) says it doesn't apply to a city, county or district unless adopted locally. An office that closes enters it as a closure (Code Civ. Proc. 12b).
- The other days in 6700 count too, such as Juneteenth, Lincoln Day, Columbus Day and the lunar holidays. Section 6702 lets a city choose its closures, so an office may be open on them. The Friday after Thanksgiving isn't in 6700.
- 6701 moves a Sunday holiday to Monday, and a Saturday one to Friday only for November 11.

## Not covered
- No holiday table after 2029, as for every state.
- "Business day" isn't defined in the sections read.

Tests: test/v20-data-california.test.js.

# Earlier passes

**Status: not built (third pass).** leginfo.legislature.ca.gov still refuses every client, so no section text was read.

**What was tried.** Two attempts with verify.mjs's own fetch (node, browser User-Agent): codes_displaySection.xhtml?lawCode=GOV&sectionNum=7922.535 and codes_displayText.xhtml?lawCode=GOV. Both returned HTTP 403 from a Cloudflare front. An earlier curl attempt also returned 403.

**Third pass (Dec 15).** eval/jurisdictions/render.mjs on codes_displaySection.xhtml?lawCode=GOV&sectionNum=7922.535: robots.txt allows it, but the page a fresh headless Chromium gets is Cloudflare's "Just a moment..." challenge, so nothing was saved. Not retried and not worked around.

**Bulk download.** downloads.leginfo.legislature.ca.gov serves an index of pubinfo_YYYY.zip files. The section text is inside those zip archives, and verify.mjs reads only HTML and PDF responses, so a zip cannot be checked for a quote. The bulk route cannot be used with the verifier as it stands.

**Unit.** Still open. The research reports give "within 10 days from receipt of the request" with no business-day qualifier. Gov. Code 7922.535 was not read, so the unit, the 14-day extension in subsection (b), and any roll-forward rule remain unknown.

**Next step.** An official HTML or PDF copy of Gov. Code 7922.535 on a domain the verifier can fetch, or a decision to allow the Legislature's bulk zip with a different reader. Then decide the unit and check Gov. Code and Code of Civil Procedure for a roll-forward rule.

**Fourth pass (Dec 15): verified from the official bulk download, held until January 1, 2027.**
- Source: https://downloads.leginfo.legislature.ca.gov/pubinfo_2027.zip (the Legislature's official bulk download; no robots.txt, no challenge). Fetched 2026-12-15T23:27:07.668Z, zip SHA-256 0d1459ab1ba68b440dc49b20d393703a7cb8a29660898c9ac03988355543707d. Section in LAW_SECTION_TBL_8653.lob; history "Amended by Stats. 2026, Ch. 899, Sec. 1. (AB 1821) Effective January 1, 2027." Saved extract: eval/jurisdictions/rendered/downloads.leginfo.legislature.ca.gov-*.json (rule URL https://downloads.leginfo.legislature.ca.gov/pubinfo_2027.zip#GOV/7922.535).
- verify.mjs now reads a rule URL of the form <zip>#<CODE>/<section> (zipSection, fetchZipSection; test in test/jurisdictions.test.js). Both quotes below were found through that path.
- Clock, Gov. Code 7922.535(a): "Each agency, upon a request for a copy of records, shall, within 10 business days from receipt of the request, determine whether the request, in whole or in part, seeks copies of disclosable public records in the possession of the agency and shall promptly notify the person making the request of the determination and the reasons therefor."
- Extension, 7922.535(b): "The notice shall not specify a date that would result in an extension for more than 14 business days."
- Why held: the text before January 1, 2027 said 10 days (calendar), and only the new text is in the zip. Shipping business days now would show a date later than the law allows for requests received through December 31. Our call: leave CA unbuilt until the new rule takes effect.
- For January 1: write ca.json with unit business, count 10, requires decide-and-notify, extension 14 business, rules clock and extension at the zip URL above, then run verify.mjs ca. Still to settle then: the holiday table. Gov. Code 6700 lists the state holidays, including lunar-calendar days (Lunar New Year, Eid al-Fitr, Eid al-Adha, Diwali) the schema can't express, and 6700(b) lets a state MOU control; use the CalHR closure calendar as the table, the earlier deadline. Receipt: no after-hours or closed-day rule in 7922.535, so both flags false. CCP 12a (a last day on a Saturday or holiday moves to the next day) doesn't matter for a business-day count.
- Read from the same zip for that work: Gov. Code 6700, 6707, 6800; CCP 10, 12, 12a, 135.
