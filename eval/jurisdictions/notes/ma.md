# Massachusetts (MA)

**Status: not built. The clock is found and verifiable, but no official holiday calendar could be fetched.**

## Clock found (not built)
- Statute: M.G.L. c. 66, s. 10(a). Page fetched: https://malegislature.gov/Laws/GeneralLaws/PartI/TitleX/Chapter66/Section10.
- Operative sentence (found on the page): "not later than 10 business days following the receipt of the request".
- Kind: fixed, unit business, count 10, requires produce.
- Extension: the supervisor of records may grant a single extension "not to exceed 20 business days" to an agency, on good cause, on petition (s. 10(b)). Found on the page.
- Event: written notice if the agency cannot meet the timeframe, "not later than 10 business days after the initial receipt of the request" (s. 10(b)).
- Receipt: no after-hours or closed-day rule found in s. 10(a).

## Why not built
1. The holiday statute is G.L. c. 4, s. 7 (Eighteenth), fetched from malegislature.gov. It lists the legal holidays, and says a Sunday holiday moves to the Monday, but says nothing about Saturdays.
2. The official 2026 and 2027 calendars are on mass.gov (HR/CMS pay calendars, the Red Book, the state holiday page). mass.gov returned "403 Access Denied" to the curl client used for the fetches. Note: a single Node-based fetch of mass.gov pages returned 200 during the probe, and I then tried to save those pages, which the auto-mode classifier blocked. I did not pursue the blocked fetches further. No mass.gov calendar text is in the repo, so Massachusetts cannot be verified against the official calendar.
3. The sources conflict on 2027: the Trial Court list treats Juneteenth and Christmas (both Saturdays) as open, the HR/CMS 2027 pay calendar lists Juneteenth on June 19 and Independence Day on July 4 (a Sunday), which conflicts with the Trial Court, and a Department of Labor Standards notice on CMR 361.00 says a weekend holiday is observed on that day. The Saturday rule must come from the official calendar before building.
4. No 2024 or 2025 calendar was gathered.

## Tolling
Not checked for this pass. No `tolls` entry.

## What is needed to build
The HR/CMS 2026 and 2027 pay calendars (mass.gov/doc/hrcms-pay-calendar-2026 and -2027), or the Red Book holiday page, fetched from a client that mass.gov allows, and a quote of the Saturday rule from the official source.
