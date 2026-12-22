# New Hampshire (NH)

**Update, 2026-12-17: built since December 16, so the status below is history.** The clock now counts the day after Thanksgiving. The Division of Personnel's memoranda close state offices that day, but RSA 288:1 doesn't name it and a local body can be open. Limit: RSA 288:2 moves a Sunday holiday to Monday and says nothing about a Saturday one, so a local body open on the Friday (next, December 24, 2027) has a deadline one business day earlier than this clock's.

**Status: not built. The clock is found, but the executive-branch holiday calendar could not be fetched.**

## Clock found (not built)
- Statute: RSA 91-A:4, IV(b). Fetched from gc.nh.gov: "If a public body or agency is unable to make a governmental record available for immediate inspection and copying the public body or agency shall, within 5 business days of a request: (1) Make such record available; (2) Deny the request; or (3) Provide a written statement of the time reasonably necessary to determine whether the request shall be granted or denied and the reason for the delay..."
- Kind: fixed, unit business, count 5, requires decide-and-notify.
- Event: the written statement of time (option 3) is a delay notice with no count.
- The "A determination shall be made within 10 business days" sentence is in paragraph VIII, the cost-estimate dispute process under RSA 91-A:7-b, not a general response deadline. It is not used as a clock or an event.
- Receipt: no after-hours or closed-day rule in RSA 91-A:4.

## Why not built
1. The executive-branch calendar is the Department of Administrative Services (2026 holiday calendar PDF at das.nh.gov) and the Employee Portal's State Holiday Schedule with 2026 and 2027 printable lists. Both return "403 Access Denied" to automated clients (curl and the fetch used by the verifier). The verifier cannot confirm the quotes, so the calendar cannot be verified.
2. Known content from search snippets only, not used for the table: the DAS 2026 memo lists New Year's Day through Christmas, with Independence Day observed Friday, July 3, and says Columbus Day and Juneteenth are not paid holidays and offices stay open. The Judicial Branch 2026 schedule lists both, which is why the executive list was preferred.
3. The state holiday statute (RSA 288:1 or the paid-holiday rule) was not fetched.
4. No 2024 or 2025 calendar was gathered.

## Receipt and tolling
No after-hours or closed-day receipt rule in RSA 91-A:4. No tolling rule checked.

## What is needed to build
The DAS 2026 and 2027 holiday pages (employeeportal.nh.gov, or the DAS memo) fetched from a client the state allows, and the quote of the holiday statute.
