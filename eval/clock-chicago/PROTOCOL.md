# Chicago clock test, pre-registered 2026-12-17

Purpose: score Silcrow's Illinois clock (`src/clock/jurisdictions/il.json`, five business days, 5 ILCS 140/3(d)) against due dates an Illinois public body wrote down itself: the City of Chicago's FOIA request logs. Nobody has scored this clock before. One protocol, one score, every kind of miss published.

This file, `fetch.mjs` and `score.mjs` are committed before the data is fetched. What was known when they were written is listed below.

## Source and terms

The logs are on the Chicago Data Portal, https://data.cityofchicago.org, one dataset per department. Read on 2026-12-17:

- Data Terms of Use, https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html. The City "voluntarily provides the data on this website as a service to the public", "as is", and "makes no warranty, representation, or guaranty as to the content, accuracy, timeliness, or completeness of any of the data". It "may require a user of this data to terminate any and all display, distribution or other use of any or all of the data". Nothing in the terms bars automated use. A secondary or derivative application must carry the disclaimer quoted at the end of this file.
- https://data.cityofchicago.org/robots.txt asks every crawler for a one-second delay and doesn't block `/resource/`, the portal's public API. `fetch.mjs` sends one request at a time, 1.5 s apart.

## Privacy

The logs also hold requesters' names and the text of their requests. `fetch.mjs` asks the API for the row id and the two dates only, so neither is ever downloaded. `data.csv` holds a row id, a dataset id, a received date and a due date. A test fails if a line holds anything else.

## Which departments

The portal's catalog lists 46 datasets named "FOIA Request Log". A dataset is in when it has a received date column and a due date column, and was last updated in 2023 or later. That leaves 15 (`datasets.json`). Rows received in 2023 or later, from the portal's own counts:

| Dataset | Department | Rows |
|---|---|---|
| 7zkx-3pp7 | Human Resources | 1,813 |
| wjkc-agnm | Police | 46,967 |
| 7avf-ek45 | Finance | 7,940 |
| 5ztz-espx | Planning and Development | 6,806 |
| ybhx-inqb | Business Affairs & Consumer Protection | 2,882 |
| 4h87-zdcp | Health | 2,733 |
| u9qt-tv7d | Transportation | 2,439 |
| p4j4-pzyn | Water | 1,935 |
| 72qm-3bwf | City Clerk | 1,255 |
| bcyv-67qk | Procurement Services | 584 |
| 9hg4-5wbw | Housing | 355 |
| ngnv-dvxx | Public Building Commission | 206 |
| fhb6-wwuu | Ethics | 184 |
| n379-5uzu | Chicago Public Library | 73 |
| ikdf-ernx | Cultural Affairs & Special Events | 492 (all years; the dates are text) |

The total is about 76,664. Police is more than half of it, so every headline line is also given without Police. The Public Building Commission is a separate public body that publishes its log on the same portal.

## Which years

Requests received from 2023-01-01 to the day of the fetch. The clock's holiday table starts in 2023 (`holidaySet` in `src/clock/engine.js`), so for an older request Silcrow skips weekends and no holidays. A score there would test a date the clock wasn't built to give. The older rows are left out for that reason and aren't fetched.

## Rows not scored

Checked in this order, each counted in the results:

1. The 20 rows read to learn the date format (`seen.json`).
2. A blank or unreadable received or due date.
3. Received after the day of the fetch (the logs hold years such as 2925 and 3021).
4. Due before received. Silcrow's date would be later than the city's on every one of these, the unsafe direction, so their count is given next to the headline.
5. Due more than 365 days after received.

A row with a blank received date has no year, so the fetch never returns it, except from Cultural Affairs. Everything else is scored, including a row due the day it was received.

## Scoring

Silcrow's date is `dueDate(il, received)`, the date a clerk sees after entering the city's received date. The logs give no time of day, so nothing is marked after hours. For each row:

- **exact**: the same day as the city's due date;
- **later**: Silcrow's date is after the city's. This is the unsafe direction, and it leads the report;
- **earlier**: Silcrow's date is before the city's.

Reported over all rows, without Police, by department and by year received.

## Extensions

None of the 15 logs has a column that says a due date was extended, or that a request was commercial. So those rows can't be set aside on the city's word, and the first headline line scores every row against the five-day clock. An extended due date shows up there as "earlier". A second line leaves out rows whose city date is exactly 10 business days (3(d) plus the 3(e) extension) or 21 business days (the commercial and recurrent requester periods, 5 ILCS 140/3.1 and 3.2) after receipt. That line picks its rows by the city's date, so it's never quoted without the first.

## Sorting the misses

Each miss gets the first rule in `CAUSES` (`score.mjs`) that reproduces the city's date: the city's holiday list, receipt on a closed day, receipt moved to the next business day, a holiday not skipped, the day of receipt counted as day one, ten business days, 21 business days, five calendar days, due the same day, a due date on a weekend or city holiday, or nothing. It's a label. It says which count gives that date, and it can't say why the city wrote it. With one holiday in the window, "a holiday not skipped" and "day of receipt counted" give the same date, and the first label wins.

The city's holidays are the 13 on its 2026 list, https://www.chicago.gov/city/en/narr/misc/city-holidays.html, read 2026-12-17. No city list for 2023 to 2025 was found, so the same rules are applied to those years. That's an assumption, and it touches the labels only, never the score.

## Known before the run

- The 20 rows in `seen.json` were read. Several had due dates well past five business days. That's why the extension section exists.
- Silcrow follows the State's closure list. The city's 2026 list differs in three places. The city closes on Pulaski Day (first Monday in March), where Silcrow counts a business day and should come out a day **earlier**. The city is open the day after Thanksgiving and on General Election Day, where Silcrow skips a day and should come out a day **later**. Requests received in the week before those days (November 2023, 2024, 2025 and 2026) are where unsafe misses are expected.
- Silcrow counts a weekend receipt from the day it arrived. A department that counts from the next open day will be a day later than Silcrow.

## Order of operations

1. Commit this protocol, `datasets.json`, `seen.json`, `fetch.mjs`, `score.mjs`, `il-as-scored.json` (a byte copy of `il.json`) and the test.
2. Run `fetch.mjs` once. Write `freeze.sha256` over `data.csv`, `inventory.json`, `datasets.json`, `seen.json`, `score.mjs`, `il-as-scored.json`, `il.json` and `src/clock/engine.js`. Commit, with the data hash in the message.
3. `shasum -a 256 -c eval/clock-chicago/freeze.sha256` must say OK for every file. Then run `score.mjs` once into `score-output.txt`.
4. Write `eval/results/2026-12-17-clock-chicago.md` and commit it with the output.

The clock isn't changed for this test, before or after. If a miss shows a clock bug, it's reported. A fix never gets rescored on this set.

## Amendment 1, 2026-12-17, before any data was saved

The first run of `fetch.mjs` stopped when the portal answered 500 on the Health dataset. The script writes its files only at the end, so nothing was saved, and it had printed row counts only. It now waits 10 s and asks again, up to three times, when the server fails. Nothing else changed.

## What the score can and can't say

The city's due date is the agency's own count, typed or generated by its staff. It isn't a court's ruling or the Attorney General's. Agreement means Silcrow counts the way Chicago does. Disagreement says the two differ, and the statute decides who's right.

## Disclaimer the terms require

"This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at this site is being used at one's own risk."
