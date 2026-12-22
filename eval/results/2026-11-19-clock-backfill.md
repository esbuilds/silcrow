# Clock backfill on 2023 AG decisions, run 2026-11-19

Pre-registered in `eval/clock-backfill-PROTOCOL.md`. Rows: `eval/clock-backfill-ag.json`. Clock: v2.1, frozen at the hashes in `eval/clock-backfill.sha256`.

**3 of 3 match (0 later than the AG)**

Holiday set: the clock's own dates plus `holidaysFor(2022)`, `holidaysFor(2023)` and `holidaysFor(2024)`. 2023 closures used: 2023-01-02, 2023-01-16, 2023-05-29, 2023-07-04, 2023-09-04, 2023-11-10, 2023-11-23, 2023-12-25.

| Decision | Agency | Received | After hours | AG | Clock | Result | The decision says |
|---|---|---|---|---|---|---|---|
| 23-ORD-079 | Cabinet for Health and Family Services | 2023-02-12 | yes | 2023-02-20 | 2023-02-20 | match | On February 12, 2023, David McAnally ("Appellant") requested records [...] Here, because the Appellant submitted his request electronically on a Sunday, it was received by the Cabinet the following day, Monday, February 13, 2023. Thus, the Cabinet was required to respond by February 20, 2023. |
| 23-ORD-228 | Kentucky State Police | 2023-07-21 | no | 2023-07-28 | 2023-07-28 | match | Because KSP received the request on July 21, 2023, its response was due five business days later on July 28, 2023. |
| 23-ORD-320 | Kentucky Board of Cosmetology | 2023-10-10 | no | 2023-10-17 | 2023-10-17 | match | On October 10, 2023, attorney Courtney Graham ("Appellant") requested copies of five categories of records [...] Under KRS 61.880(1), the Board's response to the Appellant's request was due on October 17, 2023. |

Everything above this line is what `eval/score-clock-backfill.js` wrote, unedited. The rest was added by hand after the run.

## How to read it

3 rows is under 10. This says the clock agreed with the Attorney General on the three 2023 decisions that state both dates in so many words. It doesn't say much about how often it would agree across 2023.

None of the three rows falls near Thanksgiving, Christmas or New Year's, where the Governor's extra days for 2022 and 2023 are missing from the clock's table. The early misses the protocol expected had no row to show up in, so this run doesn't test those days.

23-ORD-079 is the one row that tests a choice the clock made. The due date, February 20, 2023, was Washington's Birthday. The decision's footnote 1 says state offices weren't closed and it was "a normal business day, not a 'legal holiday' for purposes of KRS 61.880(1)". The clock leaves KRS 2.110-only days out of its closures and got the same date. The row also uses the after-hours rule: sent on a Sunday, received on Monday.

One labeling judgment call: 23-ORD-320 gives the date of the request and no separate date of receipt. It was kept, with a note on the row, before the scorer existed. Without it the score is 2 of 2.

## Coverage

- Index: https://www.ag.ky.gov/Resources/orom/2023-OROM/Pages/default.aspx, fetched 2026-11-19. 338 files named `23-ORD-*.pdf`, all downloaded and converted. The walk reached the end of the index (23-ORD-350) without getting to 30 rows.
- 318 decisions had no sentence that passed the filter and weren't read.
- 20 decisions were candidates. 3 became rows.

## Skipped candidates

| Decision | Why |
|---|---|
| 23-ORD-003 | Names the day after the fifth business day, no due date |
| 23-ORD-013 | Date the agency set for itself under KRS 61.872(5) |
| 23-ORD-036 | Date the agency set for itself |
| 23-ORD-070 | Received date, no due date |
| 23-ORD-093 | Extension the requester agreed to |
| 23-ORD-134 | Dates the agency set for itself under KRS 61.872(5) |
| 23-ORD-192 | Date the agency set for itself; a business-day count, no due date |
| 23-ORD-233 | No due date |
| 23-ORD-277 | No due date |
| 23-ORD-295 | Date the agency set for itself under KRS 61.872(5) |
| 23-ORD-302 | Says the response went out on "the fifth business day after the Department received the request" (received September 20, mailed September 27, 2023). A count, no due date in words |
| 23-ORD-311 | Date the agency set for itself under KRS 61.872(5) |
| 23-ORD-313 | Date the agency set for itself under KRS 61.872(5) |
| 23-ORD-317 | No due date |
| 23-ORD-333 | No due date |
| 23-ORD-336 | No due date |
| 23-ORD-348 | Date the agency set for itself |

## Limits

- The filter needed a month name and a due-date phrase in one sentence. It passed 20 of 338, far fewer than expected. Decisions that give only a business-day count ("eight business days later") were out of scope by the protocol, and they're most of what 2023 has. A second backfill on count rows would need its own protocol, written before anyone looks at them.
- The labeler had read the clock's code before labeling (disclosed in the protocol). Dates were copied from the quoted sentences.
- The scorer was tried once on `eval/clock-heldout-ag.json` before the run, as the protocol allows, and printed the known 25 of 26. It ran on the backfill rows once.

## Commits

- Protocol: 7f91370
- Answer key (labels and hashes): 6120d69. Labels SHA-256 `22e9f133fe312e06157da8945e11668f802d6625e5f62111baedd682d9c302fe`.
- Scorer and this file: the commit after 6120d69 on branch `f1119-c56-eval`.
