# Chicago clock test: the City's own FOIA request logs, scored 2026-12-17

Silcrow's Illinois clock (`src/clock/jurisdictions/il.json`, five business days, 5 ILCS 140/3(d)) was scored once against the due dates fifteen City of Chicago logs give for requests received since January 1, 2023. The protocol, `eval/clock-chicago/PROTOCOL.md`, was committed before the data was fetched. The clock wasn't changed, before or after.

## The score

**Silcrow's date was later than the city's on 4,391 of 76,117 rows (5.77%).** That's the unsafe direction: a clerk following Silcrow would have had more time than the city gave itself. It was the same day on 43,299 (56.88%) and earlier on 28,427.

Another 44 rows have a due date before the received date. The protocol leaves them out as impossible, but Silcrow would be later on all of them, so counting them gives 4,435.

| | Later | Exact | Earlier | Rows |
|---|---|---|---|---|
| All rows | 4,391 (5.77%) | 43,299 (56.88%) | 28,427 | 76,117 |
| Without Police | 2,756 (9.45%) | 20,199 (69.23%) | 6,223 | 29,178 |
| Without rows on a 10 or 21 business day date | 4,391 (6.97%) | 43,299 (68.69%) | 15,347 | 63,037 |
| The same, without Police | 2,756 (10.72%) | 20,199 (78.59%) | 2,747 | 25,702 |

The last two lines pick their rows by the city's date, so don't quote them without the first. Leaving out Police, which is 62% of the rows, makes the later rate worse.

## A clock problem this found

Silcrow's Illinois holiday table follows the State's closure list. It skips the day after Thanksgiving and General Election Day, and neither is on the City of Chicago's 2026 holiday list. The protocol predicted late dates there, and they showed up. Of the 2,019 scored rows whose count skips one of those days, Silcrow was later on 1,305 and exact on 175. For 1,232 of the 1,305, counting on the city's calendar gives the city's date exactly.

So for an Illinois public body that stays open on those days, Silcrow shows a due date one business day too late. That also goes against the table's own policy. The note in `il.json` treats Pulaski Day and Good Friday as business days because that gives the earlier deadline, and it says the statute doesn't name the day after Thanksgiving at all. This is reported, not fixed, and a fix won't be rescored on this set.

As a description only, worked out after the score: on the city's calendar the same rows would be 3,248 later, 45,276 exact and 27,593 earlier.

## Why Silcrow was later

Each miss is labeled with the first counting rule that reproduces the city's date. The label can't say why the city wrote that date.

| Rows | The city's date is what you get by | Example |
|---|---|---|
| 2,393 | counting the day of receipt as day one | Human Resources, received 2025-04-08: city April 14, Silcrow April 15 |
| 1,232 | using the city's holiday list, as above | Human Resources, received 2024-11-27: city December 5, Silcrow December 6 |
| 653 | not skipping a holiday (or counting the day of receipt, which gives the same date) | Human Resources, received 2025-01-15, over MLK Day: city January 22, Silcrow January 23 |
| 42 | counting five calendar days | Human Resources, received 2025-10-01: city October 6, Silcrow October 8 |
| 17 | writing the day it was received | Human Resources, received 2025-10-24: city October 24, Silcrow October 31 |
| 9 | a due date on a weekend or city holiday, probably a typing error | Finance, received 2023-09-01: city Saturday September 9, Silcrow September 11 |
| 45 | nothing matches | Human Resources, received 2025-09-15: city September 16, Silcrow September 22 |

The first group is mostly Health (715 rows), Police (651), Business Affairs and Consumer Protection (370) and Planning and Development (351). Section 3(d) says "within 5 business days after its receipt", and Silcrow doesn't count the day of receipt. The logs don't show whether those departments count differently or logged some requests a day after they arrived.

3,449 of the 4,391 were later by one calendar day.

## Why Silcrow was earlier

| Rows | The city's date is what you get by |
|---|---|
| 7,621 | counting 10 business days, the five plus the 3(e) extension |
| 5,459 | counting 21 business days, the commercial and recurrent requester periods |
| 4,288 | counting from the next business day |
| 3,156 | counting from the next open day, for a request received on a weekend or holiday |
| 1,009 | using the city's holiday list (Pulaski Day) |
| 60 | a due date on a weekend or city holiday |
| 6,834 | nothing matches; 5,904 of these are Police |

The logs have no extension column, so the first two rows are matches on the date alone. Silcrow counts a weekend receipt from the day it arrived, by design. On the 4,421 weekend receipts it was earlier on 4,099, exact on 311 and later on 11.

## What it proves

It shows how often Silcrow's Illinois date agrees with the count one large city's staff wrote down, over 76,117 real requests, and it shows where the two differ. The city's due date is the agency's own count. It isn't a ruling by a court or the Attorney General, some of it is plainly mistyped, and the City says it doesn't warrant the data. A row where Silcrow is later isn't proof Silcrow is wrong, and a match isn't proof it's right. It says nothing about other Illinois bodies, or about requests before 2023, which Silcrow's holiday table doesn't cover.

The labels use the city's 2026 holiday list for all four years, because no list for 2023 to 2025 was found. The score doesn't depend on that.

## One sentence for a judge

On 76,117 City of Chicago records requests since 2023, Silcrow's Illinois due date was later than the city's own on 4,391, the same day on 43,299 and earlier on 28,427, and the test found two State closure days the city works through, which make Silcrow a day late.

## After this score

The score above stands as published. On the same day, after it was committed, the two State closures were taken out of `il.json`, so the clock now counts the day after Thanksgiving and General Election Day. Two cases in `eval/jurisdictions/golden/il.json` were recounted by hand. The fixed clock hasn't been scored on this set, as the protocol says. From here on `freeze.sha256` reports a different hash for `il.json`. That's the fix; `il-as-scored.json` is the file that was scored, and the test reproduces the score from it.

## Full output, exactly as `score.mjs` printed it

```
1. Silcrow's date against the city's
   all rows: 4391 later (5.77%), 43299 exact (56.88%), 28427 earlier, of 76117
   without Police: 2756 later (9.45%), 20199 exact (69.23%), 6223 earlier, of 29178
   without rows whose city date is the 10 or 21 business day date: 4391 later (6.97%), 43299 exact (68.69%), 15347 earlier, of 63037
   the same, without Police: 2756 later (10.72%), 20199 exact (78.59%), 2747 earlier, of 25702
2. By department
   Human Resources: 126 later (6.98%), 1045 exact (57.89%), 634 earlier, of 1805
   Police: 1635 later (3.48%), 23100 exact (49.21%), 22204 earlier, of 46939
   Finance: 223 later (2.82%), 7499 exact (94.95%), 176 earlier, of 7898
   Planning and Development: 508 later (7.97%), 3664 exact (57.47%), 2204 earlier, of 6376
   Business Affairs & Consumer Protection: 495 later (17.18%), 1336 exact (46.37%), 1050 earlier, of 2881
   Health: 891 later (32.60%), 974 exact (35.64%), 868 earlier, of 2733
   Transportation: 41 later (1.68%), 2117 exact (86.90%), 278 earlier, of 2436
   Water: 50 later (2.59%), 1685 exact (87.31%), 195 earlier, of 1930
   City Clerk: 81 later (6.52%), 1098 exact (88.33%), 64 earlier, of 1243
   Procurement Services: 201 later (34.60%), 121 exact (20.83%), 259 earlier, of 581
   Housing: 21 later (5.92%), 140 exact (39.44%), 194 earlier, of 355
   Public Building Commission: 7 later (3.41%), 191 exact (93.17%), 7 earlier, of 205
   Ethics: 15 later (8.57%), 118 exact (67.43%), 42 earlier, of 175
   Chicago Public Library: 18 later (24.66%), 37 exact (50.68%), 18 earlier, of 73
   Cultural Affairs & Special Events: 79 later (16.22%), 174 exact (35.73%), 234 earlier, of 487
3. By year received
   2023: 1530 later (4.83%), 18178 exact (57.42%), 11950 earlier, of 31658
   2024: 1711 later (5.57%), 16422 exact (53.46%), 12588 earlier, of 30721
   2025: 775 later (9.13%), 5138 exact (60.50%), 2580 earlier, of 8493
   2026: 375 later (7.15%), 3561 exact (67.89%), 1309 earlier, of 5245
4. Later than the city, by the rule that reproduces the city's date
   2393  day of receipt counted as day one
        e.g. row-2bms_4ysk-nugx Human Resources: received 2025-04-08, city 2025-04-14, Silcrow 2025-04-15
        e.g. row-2ii4-erau_k27b Human Resources: received 2025-03-14, city 2025-03-20, Silcrow 2025-03-21
        e.g. row-2n5n~jdvv~2ybn Human Resources: received 2024-10-22, city 2024-10-28, Silcrow 2024-10-29
   1232  holiday list: five business days on the city's calendar
        e.g. row-2rdb~k4k7.vfxh Human Resources: received 2024-11-27, city 2024-12-05, Silcrow 2024-12-06
        e.g. row-2ziw-gtxf_2r3v Human Resources: received 2023-11-20, city 2023-11-28, Silcrow 2023-11-29
        e.g. row-4hqe-afw5~8ff3 Human Resources: received 2023-11-20, city 2023-11-28, Silcrow 2023-11-29
   653  five weekdays, a holiday not skipped
        e.g. row-2ahn-kirw~fsu3 Human Resources: received 2025-10-09, city 2025-10-16, Silcrow 2025-10-17
        e.g. row-35xy.46nx-qp58 Human Resources: received 2024-07-01, city 2024-07-08, Silcrow 2024-07-09
        e.g. row-8zvu-wv8j~7d9s Human Resources: received 2025-01-15, city 2025-01-22, Silcrow 2025-01-23
   45  no rule matches
        e.g. row-7q64-uttc~grne Human Resources: received 2025-10-17, city 2025-10-21, Silcrow 2025-10-24
        e.g. row-9u4x.bmdj_5f73 Human Resources: received 2025-09-15, city 2025-09-16, Silcrow 2025-09-22
        e.g. row-bt76~8t2c-f8fy Human Resources: received 2025-09-27, city 2025-09-30, Silcrow 2025-10-03
   42  five calendar days
        e.g. row-7tv6~ftew.smhp Human Resources: received 2025-10-01, city 2025-10-06, Silcrow 2025-10-08
        e.g. row-ec4e-3xxx_z4y8 Human Resources: received 2025-10-15, city 2025-10-20, Silcrow 2025-10-22
        e.g. row-hhgi-38r8-q8ej Human Resources: received 2025-10-15, city 2025-10-20, Silcrow 2025-10-22
   17  due the day it was received
        e.g. row-83w7-mazq~fzn8 Human Resources: received 2025-10-24, city 2025-10-24, Silcrow 2025-10-31
        e.g. row-j7s6.3q6w~72ii Human Resources: received 2025-10-21, city 2025-10-21, Silcrow 2025-10-28
        e.g. row-356y.vgpi~r4jh Police: received 2024-10-24, city 2024-10-24, Silcrow 2024-10-31
   9  city date on a weekend or city holiday
        e.g. row-3gs8.jgqs.pzc3 Finance: received 2023-09-01, city 2023-09-09, Silcrow 2023-09-11
        e.g. row-5hzi-fzgj-civr Finance: received 2023-09-01, city 2023-09-09, Silcrow 2023-09-11
        e.g. row-cu5p_whja.br5w Finance: received 2023-09-01, city 2023-09-09, Silcrow 2023-09-11
   calendar days later: 1: 3449, 3: 568, 4: 196, 2: 120, 5: 23, 6: 19, 7: 13, 8: 3
   state closures the city works through, in Silcrow's count: none: 3086; General Election Day 2024-11-05: 380; Day after Thanksgiving 2023-11-24: 369; Day after Thanksgiving 2024-11-29: 341; Day after Thanksgiving 2025-11-28: 97; General Election Day 2026-11-03: 77; Day after Thanksgiving 2026-11-27: 41
   every scored row whose count skips one of those days: 1305 later (64.64%), 175 exact (8.67%), 539 earlier, of 2019
5. Earlier than the city, by the rule that reproduces the city's date
   7621  ten business days: five plus the 3(e) extension
   6834  no rule matches
   5459  21 business days: the commercial or recurrent requester period
   4288  receipt moved: five business days from the next business day
   3156  receipt on a closed day: five business days from the next open day
   1009  holiday list: five business days on the city's calendar
   60  city date on a weekend or city holiday
6. Not scored: 547 of 76664
   426  blank or unreadable date
   51  due more than a year after received
   44  due before received
   20  read to learn the format
   6  received after the day the data was frozen
7. Silcrow gave no date on 0 of 76117
```

## Record

- Protocol: eaddde5. Retry added to the fetcher before any data was saved: 39bdbfa. Data frozen: 8c8bdee. All eight hashes in `freeze.sha256` said OK, then `score.mjs` ran once for the score.
- `data.csv`: 76,664 rows, SHA-256 `96df84ca812f8fd9db4f0bf3fd9ddadf1ed055889a19d7cbf27731f066d762e3`. A row id, a dataset id and two dates per line. Requesters' names and request text were never downloaded.
- A separate Python recount, with its own counting and a hand-typed holiday list, gave the same 4,391, 43,299 and 28,427. The breakdowns by department inside each cause, and the weekend line, come from rerunning the scorer's functions on the frozen file afterwards.
- `test/v19e-data-clock-chicago.test.js` checks the hash and reproduces the output above offline.

## Not used: the FMSHRC federal FOIA log

It has received and closed dates but no due date. Scoring the federal clock against it would compare Silcrow's due date with the day the agency finished, which measures the agency's speed and not Silcrow's counting. It isn't worth using.

## Disclaimer the City's terms require

"This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at this site is being used at one's own risk."
