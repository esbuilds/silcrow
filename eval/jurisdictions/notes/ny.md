# New York (ny)

**Status: built December 17, 2026. Everything below "Earlier passes" is history.**

## The rule
- Public Officers Law 89(3)(a): within five business days of receipt, the agency gives the record, denies the request in writing, or acknowledges it with an approximate date.
- The approximate date has no number in the law, only "reasonable under the circumstances of the request". The clock counts nothing for it.
- The twenty business days run from the acknowledgment, which Silcrow doesn't store for New York. They're shown as a line and never counted. So is 89(4)(a): a missed deadline is a denial.

## Sources
- 89 is from nysenate.gov. The site refuses scripts, so we opened the page in a browser and saved it on December 17, 2026. The page marks the text as the most recent revision, from 2022-08-19. The saved section, its date and both SHA-256 values are in rendered/.
- Two advisory opinions of the Committee on Open Government, FOIL-AO-17063 (March 21, 2008) and FOIL-AO-19879 (June 20, 2025). They're advice, not law.
- The Department of Civil Service's calendars for 2024 to 2027. They say the holidays listed are those contained in the General Construction Law.
- General Construction Law 24 itself was NOT read. The Senate's site refuses scripts and the Legislature's own site didn't answer. Section 20, on counting days, wasn't read either.

## Choices
- **The day of receipt is day one, and the opinions may differ.** Both opinions we read say so for a request that arrives during business hours. AO-17063 starts a 4 p.m. request on the next business day, so the clerk's after-hours box does that here. A third opinion, FOIL-AO-19885 (2026), may count the other way: a search summary says it ran five business days from September 16, 2025 to September 23. The site refused our script, so nobody has read it. Counting from the day of receipt gives the earlier date, September 22.
- **Martin Luther King, Jr. Day counts as a business day.** The calendars list it as a legal holiday, and AO-19879 says business days don't include legal holidays. But the same opinion's own count, January 17 to January 23, 2025, only works if January 20 counts. The text favors skipping it. The clock counts it because that gives the earlier date. An office that was closed enters a closure.
- **Lincoln's Birthday and Election Day count as business days.** Both are legal holidays on the calendars, and AO-19879's twenty-day count, January 27 to February 26, 2025, only works if February 12 is skipped. But the State makes both floating holidays for some of its staff, so an office can be open, and skipping them would give that office a late date. Counting them can make the date early. The coordinator decided this on December 17, 2026.
- A Sunday holiday moves to Monday. A Saturday one isn't moved (calendars for 2023, 2026 and 2027).

## Tests
Eleven dates were counted by hand before the engine ran (golden/ny.json), one of them the Committee's own. test/v20-data-new-york.test.js checks every received date from 2024 to December 1, 2027 against a separate count.

# Earlier passes

**Status: not built. No jurisdiction file was written.** The operative text of Public Officers Law 89(3)(a) could not be fetched from the official source, so no quote could be checked.

**What was tried.**
- https://www.nysenate.gov/legislation/laws/PBO/89 (the official Senate statute page): every scripted request, including curl with a browser user agent and the context-mode fetcher, returned HTTP 403 with a Cloudflare challenge page. This is the same block verify.mjs would hit.
- The Playwright browser route was blocked: the shared browser profile was already in use by another session, so no page could be read through it.
- The Committee on Open Government (https://dos.ny.gov/coog/foil2.html) also returned 403.
- Web search returned summaries and bill texts, plus a 2021 and a 2023 court decision quoting the subdivision. Those are secondary, so they were not used as quotes.

**Statute as the leads describe it (unverified).** POL 89(3)(a): within five business days of receipt of a written request for a record reasonably described, the agency makes the record available, denies it in writing, or furnishes a written acknowledgment with the approximate date the request will be granted or denied. Reported 2023 to 2026 bills would change the timeline (one would make a missing acknowledgment a deemed denial and cap the approximate date at thirty days). None was confirmed as enacted.

**What is needed to build it.**
1. A fetch of the official text of POL 89(3)(a) from nysenate.gov, through a browser session that can pass the challenge, or another official NY source for the same text.
2. The state's holiday list (state HR or the Governor's office) for 2024 to 2027, with the General Construction Law holiday statute as the legal basis, to decide the business-day table.
3. A decision on the first hard deadline: the five-business-day response (make available, deny, or acknowledge) is the likely clock, with the approximate-date sentence and any 20-business-day or 30-day outer limit as events.
4. Tolls and receipt rules quoted from the statute if any apply.

**Next step.** Run this state again from a session that can reach nysenate.gov.

**Third pass (Dec 15).** eval/jurisdictions/render.mjs on https://www.nysenate.gov/legislation/laws/PBO/89: a fresh headless Chromium gets Cloudflare's "Just a moment..." challenge, so nothing was saved. Not retried and not worked around.
