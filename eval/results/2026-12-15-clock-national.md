# National clock test: Pennsylvania OOR premature dismissals, scored 2026-12-15

Silcrow's Pennsylvania clock (`src/clock/jurisdictions/pa.json`, every rule verified against the official text) was scored once against the dates the Pennsylvania Office of Open Records (OOR) itself states, under the pre-registered protocol (`eval/clock-national/PROTOCOL.md`).
- **Labels:** gpt-oss-120b on Vertex labeled the rows, with a word-for-word quote check against each decision.
- **Scored:** 237 rows from 237 Final Determinations. Five more rows give only a deemed-denial date: they're listed in set C and not scored.
- **Selected subset:** every row comes from an appeal OOR dismissed as premature (filed before the deadline ran out). The score says how often Silcrow's date matches OOR's on those orders. It isn't the clock's accuracy on all Pennsylvania requests.

## 1. The safety line: later than OOR, the harmful direction

**Full clock** (the date Silcrow shows a clerk): Silcrow's date was later than OOR's on **10 of 237** rows, and exact or earlier on the other 227.
- Set A (five business days): 5 of 92 later.
- Set B (30-day extension): 5 of 145 later.

Count only, from OOR's own received date: 14 of 237 later (A 8 of 92, B 6 of 145).

The 10 full-clock rows that came out later, each read in OOR's own words. The score stays 10; these explain it and correct nothing.

| Docket | Set | OOR due | Silcrow | Why |
|---|---|---|---|---|
| AP 2026-0250 | B | 2026-01-28 | 2026-02-11 | Labeler error: January 28 is the date the district *invoked* its extension, not a due date. |
| AP 2026-2395 | B | 2026-06-17 | 2026-07-16 | Labeler error: no extension was involved. OOR's date reflects the district's Monday-to-Thursday summer hours, which closed it on Fridays. |
| AP 2026-0355 | A | 2026-01-26 | 2026-01-27 | OOR counted the day of receipt as day one ("five (5) business days from January 20"). 1 Pa.C.S. 1908 excludes the first day. |
| AP 2026-3785 | A | 2026-09-10 | 2026-09-11 | The same: day of receipt (Sep 3) counted as day one, with Labor Day skipped. |
| AP 2026-3826 | A | 2026-09-11 | 2026-09-14 | The same: day of receipt (Sep 4) counted as day one, with Labor Day skipped. |
| AP 2026-0547 | A | 2026-02-17 | 2026-02-18 | A local agency open on Presidents' Day (Feb 16), a Commonwealth closure (protocol ambiguity 1). |
| AP 2026-0560 | A | 2026-02-17 | 2026-02-18 | The same Presidents' Day difference, counted from the Feb 10 receipt OOR used. |
| AP 2026-4712 | B | 2026-11-13 | 2026-11-14 | A local agency open on Columbus Day (Oct 12), a Commonwealth closure; then 30 days. |
| AP 2026-1202 | B | 2026-04-22 | 2026-04-24 | The agency's extension notice named a date before the 30-day maximum. Silcrow shows the statutory maximum; the agency's own date governs. |
| AP 2026-1758 | B | 2026-05-20 | 2026-05-23 | The same: the extension date the agency set, before the 30-day maximum. |

## 2. Count only: exact rates

From OOR's own received date, so this tests the counting alone:
- **Set A, five business days: 78 of 92 exact.**
- **Set B, 30-day extension: 91 of 145 exact.** Of B's 48 earlier rows, 41 are the case protocol ambiguity 5 named in advance: Silcrow's 30th day fell on a weekend or holiday, and OOR's date is the next open day, the roll-forward 1 Pa.C.S. 1908 gives. Silcrow doesn't roll the extension forward, which gives the earlier date.

## 3. Full clock: exact rates

- **Set A: 47 of 92 exact.**
- **Set B: 74 of 145 exact.**

Pennsylvania's statute counts from the date received and has no after-hours or closed-day rule, so Silcrow counts from the day a request arrives. OOR moves weekend, holiday and after-hours requests to the next business day. That makes Silcrow one business day early on those rows by design: 60 of the 65 rows where OOR moved receipt (42 the labeler flagged as moved, plus 23 where the sent date differs from OOR's received date), and 36 of set A's 40 earlier rows.

## The six-way breakdown, exactly as `score.mjs` printed it

```
1. Exact deadline accuracy
   A. five business days, last day stated, full clock: 47 of 92 exact, 5 later than OOR, 40 earlier
   A. five business days, last day stated, count only: 78 of 92 exact, 8 later than OOR, 6 earlier
   B. 30-day extension, last day stated, full clock: 74 of 145 exact, 5 later than OOR, 66 earlier
   B. 30-day extension, last day stated, count only: 91 of 145 exact, 6 later than OOR, 48 earlier
2. Receipt normalization (OOR moved receipt: after hours, weekend or holiday)
   rows where OOR moved receipt, full clock: 3 of 65 exact, 2 later than OOR, 60 earlier
   rows where OOR moved receipt, count only: 51 of 65 exact, 6 later than OOR, 8 earlier
   rows where it didn't, full clock: 118 of 172 exact, 8 later than OOR, 46 earlier
   rows where it didn't, count only: 118 of 172 exact, 8 later than OOR, 46 earlier
3. Holidays crossed (a Commonwealth closure between receipt and OOR's due date)
   crossing one or more, full clock: 55 of 117 exact, 4 later than OOR, 58 earlier
   crossing one or more, count only: 70 of 117 exact, 7 later than OOR, 40 earlier
   crossing none, full clock: 66 of 120 exact, 6 later than OOR, 48 earlier
   crossing none, count only: 99 of 120 exact, 7 later than OOR, 14 earlier
4. Extensions: set B above (145 rows)
5. Abstentions
   Silcrow gave no date on 0 of 237 scored rows
   labeler: 245 decisions skipped, 23 rows dropped by the quote check, 19 CONFLICTING (listed, not scored)
   C. deemed-denied date only (listed, not scored): 5 rows
6. Wrong but confident (Silcrow showed a date that isn't OOR's), full clock
   116 of 237: 10 later than OOR (the harmful kind), 106 earlier
```

## Rows quarantined after scoring (Dec 16)

A review after scoring found six rows whose labels can't be trusted as a test of the clock. They stay in every number above; nothing here changes the frozen score.

| Docket | Set | Full clock | Why |
|---|---|---|---|
| AP 2026-0016 | A | earlier (count only: later) | The received date the labeler took, April 16, 2026, is the day the City found the request in its junk mail folder. OOR's December 8, 2025 date counts from the November 30 submission. |
| AP 2026-0250 | B | later | Labeler error, above: January 28 is the date the district invoked its extension. |
| AP 2026-0560 | A | later | OOR gives February 17 as a floor ("at the earliest"), and says the request "will be considered received on February 16, 2026, when the AORO returns to the office." The label pairs that received date with the floor. |
| AP 2026-1048 | A | earlier | The sentence the labeler quoted for the received date says "The appeal was received", not the request. |
| AP 2026-2395 | B | later | Labeler error, above: no extension, and summer hours closed the district on Fridays. |
| AP 2026-4461 | A | earlier | The township's office is open on Thursdays only, so OOR's November 6 date isn't a five-business-day count the clock could match. |

Three of the six are among the 10 later rows (0250, 0560, 2395).

## What the blind test changed (post-hoc, Dec 16)

The blind run showed that Silcrow didn't roll a 30-day extension's last day past a weekend or holiday, which 1 Pa.C.S. 1908 requires. The engine now does (rule `extension-roll` in `src/clock/jurisdictions/pa.json`, merged in 4cd7942). The same 237 rows, the same labels and the same scorer, with the fix:

```
$ node --no-warnings eval/clock-national/score.mjs --with-1908
1. Exact deadline accuracy
   A. five business days, last day stated, full clock: 47 of 92 exact, 5 later than OOR, 40 earlier
   A. five business days, last day stated, count only: 78 of 92 exact, 8 later than OOR, 6 earlier
   B. 30-day extension, last day stated, full clock: 112 of 145 exact, 5 later than OOR, 28 earlier
   B. 30-day extension, last day stated, count only: 132 of 145 exact, 6 later than OOR, 7 earlier
6. Wrong but confident (Silcrow showed a date that isn't OOR's), full clock
   78 of 237: 10 later than OOR (the harmful kind), 68 earlier
```

Set B goes from 74 to 112 of 145 exact on the full clock and from 91 to 132 of 145 on the count only. Set A doesn't change. The 10 rows later than OOR are the same 10 (compared row by row between `results-rows.json` and `results-rows-1908.json`). Wrong but confident goes from 116 to 78 of 237. The fix doesn't move the date for a clerk's own closure days, and doesn't skip Good Friday, Flag Day or Election Day, so it can give a date a day early, never late. This rerun came after we saw the misses, so it isn't a blind score; the blind score above stays the result.

## State-only closures (post-hoc, Dec 17)

The table used to skip every day the Commonwealth's offices close. It now counts three of them, because a local agency can be open: Presidents' Day, Columbus Day and the day after Thanksgiving. OOR has gone both ways. It counted Presidents' Day as a working day for a local agency in AP 2026-0547 and skipped it in AP 2026-0643. Silcrow takes the earlier date when a day is disputed. The same 237 rows with today's rule:

```
$ node --no-warnings eval/clock-national/score.mjs --current
   A. five business days, last day stated, full clock: 48 of 92 exact, 3 later than OOR, 41 earlier
   B. 30-day extension, last day stated, full clock: 108 of 145 exact, 4 later than OOR, 33 earlier
```

Later than OOR goes from 10 to 7 (AP 2026-0547, 0560 and 4712 now match). Exact goes from 159 to 156: those three now match, and six rows that matched are now early. This rerun came after we saw the misses, so it isn't a blind score. The blind score at the top stays the result, and the scorer now reads the rule as it was then from `eval/clock-national/pa-as-scored.json`.

## Commits

- Protocol: a4ece9a, amended before labeling in cbf2bbe (amendment 1), 056c7e4 (seen file ids) and c12b678 (amendment 2).
- Inventory: 3c97845.
- Answer key: 0f70534 (labels.json sha256 77723da0f1d965ac4ca76324fd94104431dcaad6a250564761c00aaf6f7a3e91).
- Scored once at b79ab91, after `shasum -a 256 -c eval/clock-national/labels.sha256` said OK for all six files. Per-row output: `eval/clock-national/results-rows.json`.

Results cite docket numbers and agencies. Where a requester's name appeared inside a quoted sentence, it reads [Requester].

## Every miss, with OOR's own sentences

118 scored rows where either score isn't exact. Days are calendar days from OOR's date; + is later than OOR.

| Docket | Set | OOR due | Full clock | Count only | Received, OOR's words | Due, OOR's words |
|---|---|---|---|---|---|---|
| AP 2025-3634 | B | 2026-01-07 | 2026-01-04 (-3 d) | 2026-01-04 (-3 d) | The appeal indicates that the Request, which was received by the Elizabeth Forward School District (“District”) on November 26, 2025, was deemed denied. | Under that extension, the District has 30 calendar days, or until January 7, 2026, to respond. |
| AP 2025-3939 | A | 2025-12-29 | 2025-12-29 (0 d) | 2025-12-30 (+1 d) | could not have been received by the School District’s Open Records Officer until the next possible business day, December 22, 2025. | or until 11:59:59 p.m. on December 29, 2025, at the earliest. |
| AP 2025-3947 | B | 2026-01-28 | 2026-01-25 (-3 d) | 2026-01-25 (-3 d) | The Open Records Officer for the Office received the Request on December 18, 2025. | Under the extension, the Office had five business days, followed by thirty calendar days, from December 18, 2025, to respond to the Request, or until January 28, 2026. |
| AP 2025-3955 | B | 2026-01-28 | 2026-01-25 (-3 d) | 2026-01-25 (-3 d) | The Open Records Officer for the Office received the Request on December 18, 2025. | Under the extension, the Office had five business days, followed by thirty calendar days, from December 18, 2025, to respond to the Request, or until January 28, 2026. |
| AP 2025-3961 | B | 2026-01-26 | 2026-01-25 (-1 d) | 2026-01-25 (-1 d) | The appeal states that the Request was filed on December 18, 2025 | As a result, the PSP has until January 26, 2026 to respond to the Request. |
| AP 2026-0012 | A | 2026-01-05 | 2026-01-02 (-3 d) | 2026-01-05 (0 d) | therefore the Request was received by the agency on the next business day, December 26, 2025. | As a result, the PSP has until 11:59:59 p.m. on January 5, 2026 to respond to the Request. |
| AP 2026-0016 | A | 2025-12-08 | 2025-12-05 (-3 d) | 2026-04-23 (+136 d) | An email from [Requester] was discovered on April 16, 2026, in the RTK general email junk mail folder. | The City did not respond within five business days, or by December 8, 2025. |
| AP 2026-0062 | A | 2025-12-31 | 2025-12-29 (-2 d) | 2025-12-31 (0 d) | The Request was submitted to Hampton Township (“Township”) on December 23, 2025. | As a result, the Township had until December 31, 2025 to respond to the Request. |
| AP 2026-0104 | A | 2026-01-12 | 2026-01-09 (-3 d) | 2026-01-12 (0 d) | The Request was submitted to the Monessen City School District (“School District”) on January 4, 2026, a Sunday; therefore, it is considered to have been filed on the next business day, January 5, 2026. | the School District had until January 12, 2026 at 11:59:59 p.m. to respond to the Request. |
| AP 2026-0149 | B | 2026-02-17 | 2026-02-15 (-2 d) | 2026-02-15 (-2 d) | The Request was submitted to the Wilmington Area School District (“District”) on January 9, 2026. | As a result, the District has until February 17, 2026 to respond to the Request. |
| AP 2026-0250 | B | 2026-01-28 | 2026-02-11 (+14 d) | 2026-02-27 (+30 d) | the District did not receive the Request until January 21, 2026 | timely invoked a thirty-day extension to respond on January 28, 2026 |
| AP 2026-0317 | B | 2026-02-23 | 2026-02-22 (-1 d) | 2026-02-22 (-1 d) | The appeal states that the Request was filed on January 15, 2026 | As a result, the Borough has until February 23, 2026 to respond to the Request. |
| AP 2026-0346 | A | 2026-01-27 | 2026-01-26 (-1 d) | 2026-01-27 (0 d) | The appeal indicates the Request was emailed to the Agency on January 18, 2026, a Sunday, and therefore, is considered received on the next business day, January 20, 2026, because the County was closed on January 19, 2026 in observance of the Martin Luther King, Jr. holiday. | the County had until 11:59:59 p.m. of January 27, 2026 to respond to the Request. |
| AP 2026-0352 | A | 2026-01-27 | 2026-01-26 (-1 d) | 2026-01-27 (0 d) | The Request was submitted to Valley View School District (“District”) on January 20, 2026. | As a result, the District had until 11:59:59 p.m. on January 27, 2026 to respond to the Request. |
| AP 2026-0355 | A | 2026-01-26 | 2026-01-27 (+1 d) | 2026-01-27 (+1 d) | The Request was submitted to the Woodland Hills School District (“District) on January 20, 2026. | The District had five (5) business days from January 20, 2026 to respond to the Request, or until 11:59:59 p.m. on January 26, 2026. |
| AP 2026-0388 | A | 2026-01-29 | 2026-01-28 (-1 d) | 2026-01-29 (0 d) | The Request was submitted to Allegheny County (“County”) on January 22, 2026. | The County had five (5) business days from January 22, 2026 to respond to the Request, or until 11:59:59 p.m. of January 29, 2026. |
| AP 2026-0421 | A | 2026-02-03 | 2026-01-21 (-13 d) | 2026-02-03 (0 d) | The Request was received by the Philadelphia Housing Authority (“Authority”) on January 27, 2026. | The Authority had five (5) business days upon receipt of the Request to respond, or until February 3, 2026. |
| AP 2026-0450 | B | 2026-02-19 | 2026-02-13 (-6 d) | 2026-02-19 (0 d) | the City’s Agency Open Records Officer did not receive a copy of the Request until January 12, 2026 | Accordingly, the response deadline is February 19, 2026. |
| AP 2026-0455 | A | 2026-02-04 | 2026-02-03 (-1 d) | 2026-02-04 (0 d) | The Request was emailed to the Office on January 27, 2026 at 6:40 p.m.; and therefore, is considered received by the Office on the next business day, January 28, 2026. | The Office had five (5) business days from January 28, 2026 to respond to the Request, or until 11:59:59 p.m. on February 4, 2026. |
| AP 2026-0457 | B | 2026-03-05 | 2026-03-01 (-4 d) | 2026-03-05 (0 d) | The Request was emailed to Steelton Borough (“Borough”) on January 24, 2026, a Saturday, and is considered to have been received by the Borough on the next business day, January 27, 2026. | Under the extension, the Borough has five (5) business days, followed by thirty (30) calendar days, from January 27, 2026 to respond to the Request, or until on or about March 5, 2026. |
| AP 2026-0474 | A | 2026-02-09 | 2026-02-04 (-5 d) | 2026-02-04 (-5 d) | The Request was submitted to the Township on January 28, 2026. | As such, the Township had until February 9, 2026, to respond to the Request. |
| AP 2026-0547 | A | 2026-02-17 | 2026-02-18 (+1 d) | 2026-02-18 (+1 d) | The Request was submitted to the Aston Townshp (“Township”) on February 10, 2026. | the Township has until February 17, 2026, at the earliest, to respond to the Request. |
| AP 2026-0560 | A | 2026-02-17 | 2026-02-18 (+1 d) | 2026-02-23 (+6 d) | will be considered received on February 16, 2026 | or until February 17, 2026 at the earliest |
| AP 2026-0578 | B | 2026-03-09 | 2026-03-07 (-2 d) | 2026-03-07 (-2 d) | The appeal states that the Request was filed on January 29, 2026 | As a result, the PSP has until March 9, 2026 to respond to the Request. |
| AP 2026-0600 | B | 2026-03-16 | 2026-03-11 (-5 d) | 2026-03-14 (-2 d) | The Request was received by Adams County (“County”) on February 5, 2026. | As a result, the County has until March 16, 2026 to respond to the Request. |
| AP 2026-0605 | B | 2026-02-23 | 2026-02-22 (-1 d) | 2026-02-22 (-1 d) | The Request was submitted to the New Stanton Borough (“Borough”) on January 15, 2026. | As a result, the Borough has until February 23, 2026 to respond to the Request. |
| AP 2026-0607 | A | 2026-02-17 | 2026-02-13 (-4 d) | 2026-02-17 (0 d) | The Request was emailed to the agency on February 8, 2026, a Sunday; therefore, it is considered received the next business day or February 9, 2026 in this instance. | As a result, DCNR has until 11:59:59 p.m. of February 17, 2026 to respond to the Request. |
| AP 2026-0643 | A | 2026-02-18 | 2026-02-18 (0 d) | 2026-02-19 (+1 d) | however, the District did not receive a copy of the Request until February 11, 2026. | The District has five business days from February 11, 2026 or until 11:59:59 p.m. on February 18, 2026 to respond to the Request. |
| AP 2026-0658 | B | 2026-03-09 | 2026-03-08 (-1 d) | 2026-03-08 (-1 d) | The Agency Open Records Officer (“AORO”) for the Department received the Request on January 30, 2026. | Under the extension, the Department had five business days, followed by thirty calendar days, from January 30, 2026, to respond to the Request, or until March 9, 2026. |
| AP 2026-0660 | B | 2026-02-27 | 2026-02-19 (-8 d) | 2026-02-27 (0 d) | The Agency Open Records Officer (“AORO”) for the Department received the Request on January 21, 2026. | Under the extension, the Department had five business days, followed by thirty calendar days, from January 21, 2026, to respond to the Request, or until February 27, 2026. |
| AP 2026-0668 | A | 2026-02-19 | 2026-02-18 (-1 d) | 2026-02-19 (0 d) | As indicated by the appeal file, the Request was submitted to the agency after business hours of February 10, 2026; as a result, the Request was received the next business day, February 11, 2026. | As a result, the Authority has until 11:59:59 p.m. of February 19, 2026 to respond to the Request. |
| AP 2026-0682 | B | 2026-03-23 | 2026-03-22 (-1 d) | 2026-03-22 (-1 d) | The Request was submitted to the Pennyslvania Leadership Charter School (“Charter School”) on February 12, 2026. | As a result, the Charter School has until March 23, 2026 to respond to the Request. |
| AP 2026-0683 | B | 2026-02-26 | 2026-02-25 (-1 d) | 2026-02-26 (0 d) | therefore, the Request was considered received by the agency on the next business day, Tuesday, January 20, 2026. | As a result, the Authority has until February 26, 2026 to respond to the Request. |
| AP 2026-0760 | B | 2026-03-30 | 2026-03-28 (-2 d) | 2026-03-28 (-2 d) | The Request was submitted to the City of New Castle (“City”) on February 19, 2026. | As a result, the City has until March 30, 2026 to respond to the Request. |
| AP 2026-0776 | A | 2026-03-02 | 2026-02-27 (-3 d) | 2026-03-02 (0 d) | The Request was submitted to Baldwin Borough (“Borough”) on February 23, 2026. | As a result, the Borough has until 11:59:59 p.m. on March 2, 2026 to respond to the Request. |
| AP 2026-0779 | A | 2026-03-03 | 2026-03-02 (-1 d) | 2026-03-03 (0 d) | The Request was submitted to the City of New Castle (“City”) on February 24, 2026. | As a result, the City has until 11:59:59 p.m. of March 3, 2026 to respond to the Request. |
| AP 2026-0780 | A | 2026-03-02 | 2026-02-27 (-3 d) | 2026-03-02 (0 d) | The Request was received by the Pennyslvania State Police (“PSP”) on February 23, 2026. | As a result, the PSP has until 11:59:59 p.m. on March 2, 2026 to respond to the Request. |
| AP 2026-0782 | B | 2026-03-27 | 2026-03-26 (-1 d) | 2026-03-27 (0 d) | The Open Records Office for the PSP received the Request on February 18, 2026. | Under the extension, the PSP had five business days, followed by thirty calendar days, from February 18, 2026, to respond to the Request, or until March 27, 2026. |
| AP 2026-0785 | B | 2026-04-01 | 2026-03-29 (-3 d) | 2026-04-01 (0 d) | The Request was received by the City of Harrisburg (“City”) on February 23, 2026. | Under the extension, the City has five (5) business days, followed by thirty (30) calendar days, from February 23, 2026 to respond to the Request, or until April 1, 2026. |
| AP 2026-0862 | A | 2026-03-09 | 2026-03-06 (-3 d) | 2026-03-09 (0 d) | The Request was received by Barrett Township on March 2, 2026. | The Township has five (5) business days from March 2, 2026 to respond to the Request, or until 11:59:59 p.m. on March 9, 2026. |
| AP 2026-0898 | A | 2026-03-10 | 2026-03-09 (-1 d) | 2026-03-10 (0 d) | The Request was submitted to Salem Township (“Township”) on March 3, 2026. | As a result, the Township has until 11:59:59 p.m. on March 10, 2026 to respond to the Request. |
| AP 2026-0900 | B | 2026-03-30 | 2026-03-28 (-2 d) | 2026-03-28 (-2 d) | The Request was received by the Dauphin County (“County”) Open Records Officer on February 19, 2026. | Pursuant to the extension, the County had until March 30, 2026, to issue its final response. |
| AP 2026-0940 | B | 2026-04-13 | 2026-04-11 (-2 d) | 2026-04-11 (-2 d) | The Request was submitted to the Knoch School District (“District”) on March 5, 2026. | As a result, the District has until April 13, 2026 to respond to the Request. |
| AP 2026-1024 | A | 2026-03-16 | 2026-03-13 (-3 d) | 2026-03-16 (0 d) | The Request is dated March 8, 2026, which is a Sunday, and the next business day is March 9, 2026. | the Township has until 11:59:59 p.m. on March 16, 2026 to respond to the Request. |
| AP 2026-1048 | A | 2026-03-18 | 2026-03-17 (-1 d) | 2026-03-17 (-1 d) | The appeal was received by the North Schuylkill School District’s (“District”) Agency Open Records Officer (“AORO”) on March 10, 2026. | The District had five business days from that date to respond to the Request, or until 11:59:59 p.m. on March 18, 2026. |
| AP 2026-1051 | B | 2026-04-06 | 2026-03-28 (-9 d) | 2026-04-04 (-2 d) | The Request was submitted to the Borough on February 26, 2026. | As a result, the Borough had until April 6, 2026 to respond to the Request. |
| AP 2026-1071 | A | 2026-03-19 | 2026-03-18 (-1 d) | 2026-03-19 (0 d) | The Request was received by Ivyland Borough (“Borough”) on March 12, 2026. | As a result, the Borough has until 11:59:59 p.m. on March 19, 2026 to respond to the Request. |
| AP 2026-1202 | B | 2026-04-22 | 2026-04-24 (+2 d) | 2026-04-24 (+2 d) | The Request was filed on March 18, 2026 | it has until April 22, 2026 to respond |
| AP 2026-1217 | B | 2026-04-06 | 2026-04-05 (-1 d) | 2026-04-05 (-1 d) | The appeal states that the Request was filed on February 27, 2026 | Under that extension, the Department has until April 6, 2026 to respond. |
| AP 2026-1262 | B | 2026-05-07 | 2026-04-09 (-28 d) | 2026-05-07 (0 d) | The Office received the Request on March 31, 2026. | Under the extension, the Office had five business days, followed by thirty calendar days, from March 31, 2026, to respond to the Request, or until May 7, 2026. |
| AP 2026-1375 | B | 2026-05-07 | 2026-04-24 (-13 d) | 2026-04-25 (-12 d) | The Request was received by Tuscarora Township (“Township”) on March 19, 2026. | As a result, the Township has until May 7, 2026 to respond to the Request. |
| AP 2026-1391 | A | 2026-04-09 | 2026-04-06 (-3 d) | 2026-04-07 (-2 d) | the District received the Request on March 31, 2026. | As a result, the District had until April 9, 2026 to respond to the Request. |
| AP 2026-1441 | A | 2026-04-09 | 2026-04-08 (-1 d) | 2026-04-09 (0 d) | therefore,the Request is considered received the next business day, April 2, 2026. | the Company has until 11:59:59 p.m.on April 9, 2026 to respond to the Request. |
| AP 2026-1466 | B | 2026-05-11 | 2026-05-09 (-2 d) | 2026-05-09 (-2 d) | The appeal states that the Request was submitted on April 2, 2026. | On April 9, 2026, the Pennsylvania Parole Board (“Board”) invoked a thirty-day extension and has until May 11, 2026, to respond to the Request. |
| AP 2026-1656 | B | 2026-05-26 | 2026-05-23 (-3 d) | 2026-05-23 (-3 d) | The Request was submitted to Mayfield Borough (“Borough”) on April 16, 2026. | As a result, the Borough has until May 26, 2026 to respond to the Request. |
| AP 2026-1683 | B | 2026-05-26 | 2026-05-23 (-3 d) | 2026-05-23 (-3 d) | The appeal states that the Request was filed on April 16, 2026, and deemed denied. | Under that extension, the PSP has until May 26, 2026, to respond. |
| AP 2026-1720 | B | 2026-04-29 | 2026-04-24 (-5 d) | 2026-04-29 (0 d) | The Request is dated March 18, 2026; however, the Request was received by the Agency on March 23, 2026. | As a result, the Committee has until April 29, 2026 to respond to the Request. |
| AP 2026-1758 | B | 2026-05-20 | 2026-05-23 (+3 d) | 2026-05-23 (+3 d) | The Request was filed on April 16, 2026 | the Office had until May 20, 2026 to respond |
| AP 2026-1759 | A | 2026-05-04 | 2026-05-01 (-3 d) | 2026-05-04 (0 d) | The Request was emailed on Sunday, April 26, 2026; and therefore, is considered received by the agency on the next business day, Monday, April 27, 2026. | As a result, the Township has until May 4, 2026 to respond to the Request. |
| AP 2026-1972 | A | 2026-05-21 | 2026-05-20 (-1 d) | 2026-05-21 (0 d) | The Request is dated May 13, 2026 and was emailed to the Township after close of business hours on May 13, 2026; therefore, the Request is considered received by the Township on the next business day, May 14, 2026. | The Township had five (5) business days from May 14, 2026 to respond to the Request, or until 11:59:59 p.m. on May 21, 2026. |
| AP 2026-2056 | B | 2026-06-22 | 2026-06-19 (-3 d) | 2026-06-19 (-3 d) | The Request was submitted to Modena Borough (“Borough”) on May 13, 2026. | As a result, the Borough has until 11:59:59 p.m. on June 22, 2026 to respond to the Request. |
| AP 2026-2057 | B | 2026-06-22 | 2026-06-19 (-3 d) | 2026-06-20 (-2 d) | The Request is dated May 13, 2026, however, as indicated by the Borough’s May 21, 2026 extension notice, the Request was received by the Borough on May 14, 2026. | As a result, the Borough has until 11:59:59 p.m. on June 22, 2026 to respond to the Request. |
| AP 2026-2070 | A | 2026-05-26 | 2026-05-22 (-4 d) | 2026-05-26 (0 d) | The Requests were emailed to the District on May 17, 2026, a Sunday; therefore, they are considered received for purposes of this Final Determination on the next business day, Monday, May 18, 2026. | As a result, the District had, at least, until 11:59:59 p.m. on May 26, 2026 to respond to the Requests. |
| AP 2026-2119 | B | 2026-06-01 | 2026-05-31 (-1 d) | 2026-05-31 (-1 d) | The Request was submitted to the Monongahela City Police Department (“Department”) on April 24, 2026. | As a result, the Department has until June 1, 2026 to respond to the Request. |
| AP 2026-2124 | A | 2026-06-04 | 2026-06-02 (-2 d) | 2026-06-04 (0 d) | Here, the Township received the Request on May 28, 2026. | As a result, the Township’s response was not due until June 4, 2026. |
| AP 2026-2137 | A | 2026-06-02 | 2026-06-01 (-1 d) | 2026-06-02 (0 d) | The Request was received by the Pennsylvania Department of State (“Department”) on May 26, 2026. | As a result, the Department has until 11:59:59 p.m. on June 2, 2026 to respond to the Request. |
| AP 2026-2150 | B | 2026-07-02 | 2026-07-01 (-1 d) | 2026-07-02 (0 d) | the Agency Open Records Officer (“AORO”), Danica Hoppes, did not receive the Request until May 26, 2026. | Under that extension, the Department had until July 2, 2026, to respond; |
| AP 2026-2164 | B | 2026-07-06 | 2026-07-04 (-2 d) | 2026-07-04 (-2 d) | The Request was received by the Columbia-Montour Area Vocational Technical School (“[Requester]”) on May 28, 2026. | As a result, [Requester] has five (5) business days, followed by thirty (30) calendar days, to issue a final response to the Request, or until the end of the day (11:59:59 p.m.) on July 6, 2026. |
| AP 2026-2167 | A | 2026-06-02 | 2026-06-01 (-1 d) | 2026-06-02 (0 d) | The Request was submitted to the Yeadon Borough (“Borough”) on May 26, 2026. | As a result, the Borough had until 11:59:59 p.m. on June 2, 2026 to respond to the Request. |
| AP 2026-2215 | A | 2026-06-08 | 2026-06-05 (-3 d) | 2026-06-08 (0 d) | The Request was received by Homestead Borough (“Borough”) on June 1, 2026. | As a result, the Borough has until 11:59:59 p.m. on June 8, 2026 to respond to the Request. |
| AP 2026-2227 | B | 2026-07-06 | 2026-07-03 (-3 d) | 2026-07-03 (-3 d) | The Requests were submitted to the East Stroudsburg Area School District (“District”) on May 27, 2026 | As a result, the District has until July 6, 2026 to respond to the Requests. |
| AP 2026-2228 | B | 2026-07-06 | 2026-07-03 (-3 d) | 2026-07-03 (-3 d) | The Requests were submitted to the East Stroudsburg Area School District (“District”) on May 27, 2026 | As a result, the District has until July 6, 2026 to respond to the Requests. |
| AP 2026-2274 | B | 2026-06-29 | 2026-06-20 (-9 d) | 2026-06-28 (-1 d) | the Department did not receive the Request until May 21, 2026 | the Department has until June 29, 2026 to respond |
| AP 2026-2281 | A | 2026-06-11 | 2026-06-10 (-1 d) | 2026-06-10 (-1 d) | The Request was submitted to Dublin Borough (“Borough”) on June 3, 2026. | As a result, the Borough had until June 11, 2026 to respond to the Request. |
| AP 2026-2331 | B | 2026-07-13 | 2026-07-12 (-1 d) | 2026-07-12 (-1 d) | The Request was submitted to the PSP on June 5, 2026. | the PSP has until July 13, 2026, to provide a response to the Request. |
| AP 2026-2337 | B | 2026-06-15 | 2026-06-14 (-1 d) | 2026-06-17 (+2 d) | Therefore, the Request is considered received by the agency on the next business day, Monday, May 11, 2026. | As a result, the CMAVTS had, at the very least, until June 15, 2026 to respond. |
| AP 2026-2378 | B | 2026-07-06 | 2026-07-03 (-3 d) | 2026-07-03 (-3 d) | The Requests were received by Big Spring School District (“District”) on May 27, 2026, | Under the extensions, the District has five (5) business days, followed by thirty (30) calendar days, from May 27, 2026 to respond to the Requests, or until July 6, 2026. |
| AP 2026-2395 | B | 2026-06-17 | 2026-07-16 (+29 d) | 2026-07-16 (+29 d) | the Request was received by the School District on June 9, 2026 | the School District had until June 17, 2026 to respond to the Request. |
| AP 2026-2448 | B | 2026-06-22 | 2026-06-19 (-3 d) | 2026-06-19 (-3 d) | The Request was received by the Pennsylvania State Police (“PSP”) on May 13, 2026. | As a result, the PSP had until 11:59:59 p.m. of June 22, 2026 to respond to the Request. |
| AP 2026-2495 | A | 2026-06-23 | 2026-06-22 (-1 d) | 2026-06-23 (0 d) | The appeal file indicates the Request was emailed to the Department on Saturday, June 13, 2026; therefore it is considered to have been received on the next business day, Monday, June 15, 2026. | As a result, the Department had until June 23, 2026 to respond to the Request. |
| AP 2026-2615 | A | 2026-06-30 | 2026-06-29 (-1 d) | 2026-06-30 (0 d) | The Request was emailed to the District after hours (5:08 p.m.) on June 22, 2026 and is deemed to have been received no sooner than the next business day, June 23, 2026. | The District had five (5) business days upon receipt of the Request to respond, or until 11:59:59 p.m. on June 30, 2026. |
| AP 2026-2693 | B | 2026-07-29 | 2026-07-26 (-3 d) | 2026-07-29 (0 d) | The Request was emailed to the District on June 19, 2026, which was observed as a federal holiday, and is deemed to have been received no sooner than the next business day, June 22, 2026. | As a result, the School District has until July 29, 2026 to respond to the Requests. |
| AP 2026-2694 | B | 2026-07-29 | 2026-07-26 (-3 d) | 2026-07-29 (0 d) | The Request was emailed to the District on June 19, 2026, which was observed as a federal holiday, and is deemed to have been received no sooner than the next business day, June 22, 2026. | As a result, the School District has until July 29, 2026 to respond to the Requests. |
| AP 2026-2777 | A | 2026-07-13 | 2026-07-10 (-3 d) | 2026-07-13 (0 d) | not deemed to have been received prior to the next business day, July 6, 2026 | As a result, the City has until July 13, 2026 to respond to the Request. |
| AP 2026-2781 | B | 2026-07-13 | 2026-07-12 (-1 d) | 2026-07-12 (-1 d) | The Request was submitted to Aston Township (“Township”) on June 5, 2026. | As a result, the Township has until July 13, 2026 to respond. |
| AP 2026-2865 | B | 2026-08-12 | 2026-08-09 (-3 d) | 2026-08-12 (0 d) | The Request was submitted to the Borough on July 4, 2026, a Saturday, and is considered to have been filed on the next business day, Monday, July 6, 2026. | As a result, the Borough has until August 12, 2026 to respond to the Request. |
| AP 2026-2895 | B | 2026-08-14 | 2026-08-13 (-1 d) | 2026-08-14 (0 d) | The Request is dated July 7, 2026 but was received by the Township on July 8, 2026. | Under the extension, the Township has five (5) business days, followed by thirty (30) calendar days, from July 8, 2026 to respond to the Request, or until August 14, 2026. |
| AP 2026-2969 | B | 2026-07-27 | 2026-07-26 (-1 d) | 2026-07-26 (-1 d) | The Request was submitted to the Highlands School District (“School District”) on June 19, 2026. | As a result, the School District has until July 27, 2026 to respond to the Request. |
| AP 2026-3027 | B | 2026-08-17 | 2026-08-15 (-2 d) | 2026-08-15 (-2 d) | The Request was submitted to the PSP on July 9, 2026. | it invoked a thirty-day extension to allow it to respond to the Request by August 17, 2026. |
| AP 2026-3095 | A | 2026-07-30 | 2026-07-29 (-1 d) | 2026-07-30 (0 d) | The Open Records Officer did not receive the request until the following day, July 23, 2026. | Because the request is to be considered received by the Borough on July 23, 2026, the Borough had until July 30, 2026 to respond. |
| AP 2026-3108 | B | 2026-08-31 | 2026-08-29 (-2 d) | 2026-08-29 (-2 d) | The Request was submitted to Rochester Borough (“Borough”) on July 23, 2026. | As a result, the Borough has until August 31, 2026 to respond to the Request. |
| AP 2026-3273 | B | 2026-08-10 | 2026-08-08 (-2 d) | 2026-08-08 (-2 d) | The Request was submitted to the Pennsylvania Human Relations Commission (“Commission”) on July 1, 2026. | Under the extension, the Commission had five (5) business days, followed by thirty (30) calendar days, from July 1, 2026 to respond to the Request, or until 11:59:59 p.m. on August 10, 2026. |
| AP 2026-3372 | B | 2026-09-23 | 2026-09-10 (-13 d) | 2026-09-23 (0 d) | first received by the Township’s Open Records Officer on August 17, 2026 | Under the extension, the Township has five (5) business days, followed by thirty (30) calendar days, from August 17, 2026 to respond to the Requests, or until September 23, 2026. |
| AP 2026-3387 | A | 2026-08-24 | 2026-08-14 (-10 d) | 2026-08-24 (0 d) | The Open Records Officer did not receive the request until August 17, 2026. | Because the Request was received by the Township on August 17, 2026, the Township had until August 24, 2026 to respond. |
| AP 2026-3565 | B | 2026-09-28 | 2026-09-27 (-1 d) | 2026-09-27 (-1 d) | The Request was received by Middletown Borough (“Borough”) on August 21, 2026. | As a result, the Borough has until September 28, 2026 to respond to the Request. |
| AP 2026-3622 | B | 2026-09-28 | 2026-09-27 (-1 d) | 2026-09-27 (-1 d) | The Request was received by Middletown Borough (“Borough”) on August 21, 2026. | As a result, the Borough has until September 28, 2026 to respond to the Request. |
| AP 2026-3632 | B | 2026-09-28 | 2026-09-26 (-2 d) | 2026-09-26 (-2 d) | The Request was received by Wayne Township (“Township”) on August 20, 2026. | Under the extension, the Township has five (5) business days, followed by thirty (30) calendar days, from August 20, 2026 to respond to the Request, or until September 28, 2026. |
| AP 2026-3785 | A | 2026-09-10 | 2026-09-11 (+1 d) | 2026-09-11 (+1 d) | The Request was submitted to Hampden Township (“Township”) on September 3, 2026. | As a result, the Township has until September 10, 2026 to respond to the Request. |
| AP 2026-3826 | A | 2026-09-11 | 2026-09-14 (+3 d) | 2026-09-14 (+3 d) | The Request was submitted to the Susquehanna Regional Transportation Authority (“Authority”) on September 4, 2026. | The Authority had five (5) business days upon receipt of the Request to respond, or until 11:59:59 p.m. on September 11, 2026. |
| AP 2026-3863 | B | 2026-10-13 | 2026-10-10 (-3 d) | 2026-10-10 (-3 d) | the City did not receive the Request until September 2, 2026 | the City has until October 13, 2026 to respond to the Request |
| AP 2026-3897 | A | 2026-09-18 | 2026-09-14 (-4 d) | 2026-09-15 (-3 d) | the Township did not receive the Request until September 8, 2026 | a response was due on or before September 18, 2026 |
| AP 2026-3898 | A | 2026-09-15 | 2026-09-14 (-1 d) | 2026-09-15 (0 d) | the Request is being treated as received by the Township on or after September 8, 2026. | As a result, the Township had until 11:59:59 p.m. on September 15, 2026 to respond to the Request. |
| AP 2026-3976 | B | 2026-09-21 | 2026-09-20 (-1 d) | 2026-09-20 (-1 d) | The Request was received by Cumberland County (“County”) on August 14, 2026. | Under the extension, the County had five (5) business days, followed by thirty (30) calendar days, from August 14, 2026 to respond to the Request, or until September 21, 2026. |
| AP 2026-3978 | B | 2026-10-26 | 2026-10-10 (-16 d) | 2026-10-24 (-2 d) | the Township received the Request on September 17, 2026 | it has until October 26, 2026 to issue a final response |
| AP 2026-4017 | B | 2026-10-13 | 2026-10-11 (-2 d) | 2026-10-11 (-2 d) | The Requests were received by the Pennsylvania State Police (“PSP”) on September 3, 2026. | Under the extensions, the PSP has five (5) business days, followed by thirty (30) calendar days, from September 3, 2026 to respond to the Requests, or until October 13, 2026. |
| AP 2026-4034 | B | 2026-09-23 | 2026-09-20 (-3 d) | 2026-09-23 (0 d) | The Request was submitted on Sunday, August 16, 2026, and would have been received by the School District on Monday, August 17, 2026, at the earliest. | Under the extension, the School District had five (5) business days, followed by thirty (30) calendar days, from August 17, 2026 to respond to the Request, or until September 23, 2026. |
| AP 2026-4100 | B | 2026-10-16 | 2026-10-15 (-1 d) | 2026-10-15 (-1 d) | The Request was received by Rice Township (“Township”) on September 8, 2026. | Pursuant to the extension, the Township has until October 16, 2026, to issue its final response. |
| AP 2026-4181 | A | 2026-09-28 | 2026-09-25 (-3 d) | 2026-09-28 (0 d) | and is considered to have been received the next business day, Monday, September 21, 2026. | Thus, Aspira, Inc. of Pennsylvania (“ASPIRA”) had until 11:59:59 PM on September 28, 2026, to respond. |
| AP 2026-4461 | A | 2026-11-06 | 2026-10-08 (-29 d) | 2026-10-08 (-29 d) | The Request was received by the Open Records Officer for Lehigh Township1 (“Township”) on October 1, 2026 | the Township had until November 6, 2026 to respond to the Request. |
| AP 2026-4596 | A | 2026-10-19 | 2026-10-14 (-5 d) | 2026-10-19 (0 d) | the Township did not receive the Request until October 12, 2026. | the Township had until October 19, 2026, to respond. |
| AP 2026-4659 | B | 2026-10-26 | 2026-10-16 (-10 d) | 2026-10-16 (-10 d) | The appeal states that the Request was submitted on September 9, 2026 | As a result, the Township had until October 26, 2026 to respond to the Request. |
| AP 2026-4712 | B | 2026-11-13 | 2026-11-14 (+1 d) | 2026-11-14 (+1 d) | The Request was received by Carroll Township (“Township”) on October 7, 2026. | the Township has until November 13, 2026 to respond |
| AP 2026-4759 | B | 2026-11-25 | 2026-11-05 (-20 d) | 2026-11-25 (0 d) | the record establishes that the Office received the Request on October 19, 2026,1 | As a result, the Office has until November 25, 2026 to respond to the Request. |
| AP 2026-4871 | B | 2026-11-23 | 2026-11-22 (-1 d) | 2026-11-22 (-1 d) | The appeal states that the Request was filed on October 16, 2026 and deemed denied on October 23, 2026. | As a result, the Department has until November 23, 2026 to respond to the Request. |
| AP 2026-5081 | B | 2026-12-14 | 2026-12-12 (-2 d) | 2026-12-12 (-2 d) | The Request was received on November 4, 2026, and the Authority invoked a timely extension to respond on November 5, 2026. | The Authority is granted five business days, plus 30 calendar days, from its receipt of the Request to respond, or until on or about December 14, 2026, depending on whether the Authority’s offices were closed for the Veterans’ Day holiday. |
| AP 2026-5082 | B | 2026-12-07 | 2026-12-06 (-1 d) | 2026-12-06 (-1 d) | The Request was received on October 30, 2026, and the Authority invoked a timely extension to respond on November 5, 2026. | The Authority is granted five business days, plus 30 calendar days, from its receipt of the Request to respond, or until December 7, 2026 |
| AP 2026-5242 | B | 2026-11-30 | 2026-11-25 (-5 d) | 2026-11-25 (-5 d) | The Request was received by the City (“City”) of Philadelphia Parks and Recreation Department (“Department”) on October 19, 2026. | The City had until November 30, 2026, to issue its final response. |
| AP 2026-5335 | B | 2026-11-19 | 2026-11-18 (-1 d) | 2026-11-19 (0 d) | Therefore the Request is deemed to have been received the next business day, October 13, 2026, and the City’s response deadline is calculated from that date. | As a result, the City had until 11:59:59 p.m. on November 19, 2026 to respond to the Request. |

## The 19 CONFLICTING rows (listed, not scored)

The determination states two different received dates, or two different due dates, for the same request. Dates shown are from the body text.

| Docket | Agency | Received | Due | Received, OOR's words | Due, OOR's words |
|---|---|---|---|---|---|
| AP 2025-2664 | City of Philadelphia Mayor's Office | 2025-08-14 | 2025-09-22 | The Open Records Officer for the Office received the Request on August 14, 2025. | or until 11:59 p.m. on September 22, 2025. |
| AP 2026-0713 | East Union Township | 2026-02-11 | 2026-03-20 | The Request was emailed to East Union Township (“Township”) on February 11, 2026. | Under the extension, the Township has five (5) business days, followed by thirty (30) calendar days, from February 11, 2026 to respond to the Request, or until March 20, 2026 at the earliest. |
| AP 2026-1139 | Muncy Township | 2026-03-16 | 2026-03-23 | The Requests were submitted to Muncy Township (“Township”) on March 16, 2026. | or until 11:59:59 p.m. on March 23, 2026. |
| AP 2026-1546 | Fayette County District Attorney's Office | 2026-04-10 | 2026-04-17 | The Request was submitted to the Fayette County District Attorney’s Office (“Office”) on April 10, 2026. | As a result, the Office has until 11:59:59 p.m. on April 17, 2026 to respond to the Request. |
| AP 2026-2006 | Farrell City | 2026-04-13 | 2026-05-20 | The Request was submitted to Farrell City (“City”) on April 13, 2026. | As a result, the City has until 11:59:59 p.m. on May 20, 2026. |
| AP 2026-2172 | Hellertown Borough | 2026-05-01 | 2026-06-08 | The Request was submitted to Hellertown Borough (“Borough”) on May 1, 2026. | As a result, the Borough has until 11:59:59 p.m. on June 8, 2026 to respond to the Request. |
| AP 2026-2357 | Big Spring School District | 2026-06-08 | 2026-07-16 | The appeal states that the Request was filed on June 8, 2026 | As a result, the District has until July 16, 2026 to respond to the Request. |
| AP 2026-2451 | Leechburg Borough | 2026-05-18 | 2026-06-25 | The Request was received by Leechburg Borough (“Borough”) on May 18, 2026. | the Borough has until June 25, 2026 to respond to the Request. |
| AP 2026-2594 | Johnstown City | 2026-06-22 | 2026-06-29 | Thus, the Request was received by the City on June 22, 2026, at the earliest. | the City had until the end of the day on June 29, 2026 to respond to the Request |
| AP 2026-2644 | East Stroudsburg Area School District | 2026-06-25 | 2026-08-03 | The Request was received by East Stroudsburg Area School District (“School District”) on June 25, 2026. | or until August 3, 2026. |
| AP 2026-2728 | East Union Township | 2026-06-30 | 2026-07-08 | The Requests were submitted to the East Union Township (“Township”) on June 30, 2026. | As a result, the Township had until July 8, 2026 to respond to the Requests. |
| AP 2026-2729 | East Union Township | 2026-06-30 | 2026-07-08 | The Requests were submitted to the East Union Township (“Township”) on June 30, 2026. | As a result, the Township had until July 8, 2026 to respond to the Requests. |
| AP 2026-2730 | East Union Township | 2026-06-30 | 2026-07-08 | The Requests were submitted to the East Union Township (“Township”) on June 30, 2026. | As a result, the Township had until July 8, 2026 to respond to the Requests. |
| AP 2026-2809 | Kline Township | 2026-06-15 | 2026-07-22 | The Request was submitted to Kline Township (“Township”) on June 15, 2026. | or until on or about July 22, 2026. |
| AP 2026-3025 | Montgomery Township Police Department | 2026-07-17 | 2026-08-24 | the Department’s Agency Open Records Officer (“AORO”) received the Request on July 17, 2026. | Under the extension, the Department has five business days, plus thirty calendar days from July 24, 2026, to issue a final response to the Request, or until August 24, 2026, in this instance. |
| AP 2026-3150 | Downingtown Area School District | 2026-07-27 | 2026-09-02 | The Open Records Officer for the Downingtown Area School District (“District”) received the Request on July 27, 2026. | Under the extension, the District had until September 2, 2026, to respond to the Request. |
| AP 2026-3672 | Pennsylvania Department of Corrections | 2026-08-14 | 2026-09-21 | The Open Records Officer received the Request August 14, 2026. | the Department has until September 21, 2026 to respond to the Request |
| AP 2026-3704 | Pennsylvania Game Commission | 2026-08-31 | 2026-10-08 | Commission has submitted evidence that the Request was not filed until August 31, 2026 | Commission’s deadline to respond does not run until October 8, 2026 |
| AP 2026-3997 | Leechburg Borough | 2026-08-13 | 2026-09-21 | The appeal states that the Request (“Request”) was filed on August 13, 2026 and received by Leechburg Borough (“Borough”) on the same date. | As a result, the Borough had until September 21, 2026 to respond to the Request. |

## Set C: deemed-denied date only (listed, not scored)

| Docket | Agency | Set | Received (OOR) | Sent | Moved | OOR due | Silcrow, full clock | Silcrow, count only |
|---|---|---|---|---|---|---|---|---|
| AP 2025-2879 | Methacton School District | C | 2025-09-25 | 2025-09-24 |  | 1016-10-01 | 2025-10-01  | 2025-10-02  |
| AP 2025-3157 | Penn Hills Municipality | C | 2025-09-24 |  |  | 2025-10-31 | 2025-10-31  | 2025-10-31  |
| AP 2026-1033 | Upper Dublin School District | C | 2026-03-17 | 2026-03-09 |  | 2026-03-16 | 2026-03-16  | 2026-03-24  |
| AP 2026-1182 | Pennsylvania Parole Board | C | 2026-03-13 |  |  | 2026-03-20 | 2026-03-20  | 2026-03-20  |
| AP 2026-2420 | West Wheatfield Township | C | 2026-06-09 |  |  | 2026-06-16 | 2026-06-16  | 2026-06-16  |

## Dropped by the quote check

AP 2025-3530 (received date not in its quote); AP 2026-0236 (receivedQuote not found word for word); AP 2026-0519 (dueQuote not found word for word); AP 2026-1677 (receivedQuote not found word for word); AP 2026-1797 (received date not in its quote); AP 2026-1993 (dueQuote not found word for word); AP 2026-2227 (receivedQuote not found word for word); AP 2026-2228 (receivedQuote not found word for word); AP 2026-2332 (receivedQuote not found word for word); AP 2026-2335 (receivedQuote not found word for word); AP 2026-2602 (receivedQuote not found word for word); AP 2026-2720 (dueQuote not found word for word); AP 2026-2801 (dueQuote not found word for word); AP 2026-2815 (dueQuote not found word for word); AP 2026-2825 (dueQuote not found word for word); AP 2026-2936 (a date is missing or malformed); AP 2026-3328 (dueQuote not found word for word); AP 2026-3456 (dueQuote not found word for word); AP 2026-3686 (dueQuote not found word for word); AP 2026-3714 (dueQuote not found word for word); AP 2026-3862 (dueQuote not found word for word); AP 2026-3905 (receivedQuote not found word for word); AP 2026-4938 (receivedQuote not found word for word).

## Skipped by the labeler

245 determinations, each because it doesn't state both dates. The labeler's reasons, as given: "no due date stated" 104; "no received date stated" 65; "no received and due dates stated" 30; "no received or due date stated" 20; "no received date and due/deemed‑denied date stated" 4; "no received and due date stated" 3; "no received date and no due/deemed‑denied date stated" 3; "missing received date" 3; "missing received or due date" 2; "missing received and/or due date" 2; "no due or received date stated" 2; "no received date and due/deemed‑denied date both stated" 1; "no received date and due date both stated" 1; "no received date" 1; "no explicit due or deemed‑denied date stated" 1; "no specific received or due date stated" 1; "no specific received and due dates stated" 1; "no received date and due/deemed‑denial date stated" 1. Every skipped docket is in `eval/clock-national/labels.json`.

## Every scored row

| Docket | Agency | Set | Received (OOR) | Sent | Moved | OOR due | Silcrow, full clock | Silcrow, count only |
|---|---|---|---|---|---|---|---|---|
| AP 2025-3634 | Elizabeth Forward School District | B | 2025-11-26 |  |  | 2026-01-07 | 2026-01-04 earlier | 2026-01-04 earlier |
| AP 2025-3885 | Pennsylvania State Police | B | 2025-12-15 |  |  | 2026-01-21 | 2026-01-21 exact | 2026-01-21 exact |
| AP 2025-3939 | River Valley School District | A | 2025-12-22 | 2025-12-21 | yes | 2025-12-29 | 2025-12-29 exact | 2025-12-30 **later** |
| AP 2025-3947 | Delaware County District Attorney's Office | B | 2025-12-18 |  |  | 2026-01-28 | 2026-01-25 earlier | 2026-01-25 earlier |
| AP 2025-3955 | Delaware County District Attorney's Office | B | 2025-12-18 |  |  | 2026-01-28 | 2026-01-25 earlier | 2026-01-25 earlier |
| AP 2025-3961 | Pennsylvania State Police | B | 2025-12-18 |  |  | 2026-01-26 | 2026-01-25 earlier | 2026-01-25 earlier |
| AP 2026-0012 | Pennsylvania State Police | A | 2025-12-26 | 2025-12-25 | yes | 2026-01-05 | 2026-01-02 earlier | 2026-01-05 exact |
| AP 2026-0016 | City of Philadelphia Law Department | A | 2026-04-16 | 2025-11-30 | yes | 2025-12-08 | 2025-12-05 earlier | 2026-04-23 **later** |
| AP 2026-0052 | Pennsylvania State Police | B | 2025-12-29 |  |  | 2026-02-05 | 2026-02-05 exact | 2026-02-05 exact |
| AP 2026-0062 | Hampton Township | A | 2025-12-23 | 2025-12-19 |  | 2025-12-31 | 2025-12-29 earlier | 2025-12-31 exact |
| AP 2026-0071 | Wilkinsburg Borough | B | 2025-12-01 |  |  | 2026-01-07 | 2026-01-07 exact | 2026-01-07 exact |
| AP 2026-0099 | East Pennsboro Township | B | 2025-12-03 |  |  | 2026-01-09 | 2026-01-09 exact | 2026-01-09 exact |
| AP 2026-0104 | Monessen City School District | A | 2026-01-05 | 2026-01-04 | yes | 2026-01-12 | 2026-01-09 earlier | 2026-01-12 exact |
| AP 2026-0121 | Pennsylvania State Police | A | 2026-01-05 |  |  | 2026-01-12 | 2026-01-12 exact | 2026-01-12 exact |
| AP 2026-0149 | Wilmington Area School District | B | 2026-01-09 |  |  | 2026-02-17 | 2026-02-15 earlier | 2026-02-15 earlier |
| AP 2026-0250 | Pittsburgh School District | B | 2026-01-21 | 2026-01-05 |  | 2026-01-28 | 2026-02-11 **later** | 2026-02-27 **later** |
| AP 2026-0314 | Altoona Housing Authority | A | 2026-01-16 |  |  | 2026-01-26 | 2026-01-26 exact | 2026-01-26 exact |
| AP 2026-0317 | South Coatesville Borough | B | 2026-01-15 |  |  | 2026-02-23 | 2026-02-22 earlier | 2026-02-22 earlier |
| AP 2026-0345 | Stowe Township | A | 2026-01-19 | 2026-01-18 | yes | 2026-01-26 | 2026-01-26 exact | 2026-01-26 exact |
| AP 2026-0346 | Allegheny County | A | 2026-01-20 | 2026-01-18 | yes | 2026-01-27 | 2026-01-26 earlier | 2026-01-27 exact |
| AP 2026-0352 | Valley View School District | A | 2026-01-20 | 2026-01-18 | yes | 2026-01-27 | 2026-01-26 earlier | 2026-01-27 exact |
| AP 2026-0355 | Woodland Hills School District | A | 2026-01-20 |  |  | 2026-01-26 | 2026-01-27 **later** | 2026-01-27 **later** |
| AP 2026-0377 | Pennsylvania Office of State Inspector General | A | 2026-01-21 |  |  | 2026-01-28 | 2026-01-28 exact | 2026-01-28 exact |
| AP 2026-0388 | Allegheny County | A | 2026-01-22 | 2026-01-21 | yes | 2026-01-29 | 2026-01-28 earlier | 2026-01-29 exact |
| AP 2026-0421 | Philadelphia Housing Authority | A | 2026-01-27 | 2026-01-13 |  | 2026-02-03 | 2026-01-21 earlier | 2026-02-03 exact |
| AP 2026-0435 | Allegheny County District Attorney's Office | B | 2026-01-05 |  |  | 2026-02-11 | 2026-02-11 exact | 2026-02-11 exact |
| AP 2026-0450 | Harrisburg City | B | 2026-01-12 | 2026-01-07 |  | 2026-02-19 | 2026-02-13 earlier | 2026-02-19 exact |
| AP 2026-0454 | City of Philadelphia Law Department | A | 2026-01-27 |  |  | 2026-02-03 | 2026-02-03 exact | 2026-02-03 exact |
| AP 2026-0455 | Philadelphia County District Attorney's Office | A | 2026-01-28 | 2026-01-27 | yes | 2026-02-04 | 2026-02-03 earlier | 2026-02-04 exact |
| AP 2026-0457 | Steelton Borough | B | 2026-01-27 | 2026-01-24 | yes | 2026-03-05 | 2026-03-01 earlier | 2026-03-05 exact |
| AP 2026-0474 | West Salem Township | A | 2026-01-28 |  |  | 2026-02-09 | 2026-02-04 earlier | 2026-02-04 earlier |
| AP 2026-0547 | Aston Township | A | 2026-02-10 |  |  | 2026-02-17 | 2026-02-18 **later** | 2026-02-18 **later** |
| AP 2026-0560 | West Jefferson Hills School District | A | 2026-02-16 | 2026-02-10 | yes | 2026-02-17 | 2026-02-18 **later** | 2026-02-23 **later** |
| AP 2026-0578 | Pennsylvania State Police | B | 2026-01-29 |  |  | 2026-03-09 | 2026-03-07 earlier | 2026-03-07 earlier |
| AP 2026-0600 | Adams County | B | 2026-02-05 | 2026-02-02 |  | 2026-03-16 | 2026-03-11 earlier | 2026-03-14 earlier |
| AP 2026-0605 | New Stanton Borough | B | 2026-01-15 |  |  | 2026-02-23 | 2026-02-22 earlier | 2026-02-22 earlier |
| AP 2026-0607 | Pennsylvania Department of Conservation and Natural Resources | A | 2026-02-09 | 2026-02-08 | yes | 2026-02-17 | 2026-02-13 earlier | 2026-02-17 exact |
| AP 2026-0643 | West Jefferson Hills School District | A | 2026-02-11 | 2026-02-10 |  | 2026-02-18 | 2026-02-18 exact | 2026-02-19 **later** |
| AP 2026-0658 | Tredyffrin Township Police Department | B | 2026-01-30 |  |  | 2026-03-09 | 2026-03-08 earlier | 2026-03-08 earlier |
| AP 2026-0660 | Tredyffrin Township Police Department | B | 2026-01-21 | 2026-01-12 |  | 2026-02-27 | 2026-02-19 earlier | 2026-02-27 exact |
| AP 2026-0668 | Reading Parking Authority | A | 2026-02-11 | 2026-02-10 | yes | 2026-02-19 | 2026-02-18 earlier | 2026-02-19 exact |
| AP 2026-0682 | Pennsylvania Leadership Charter School | B | 2026-02-12 |  |  | 2026-03-23 | 2026-03-22 earlier | 2026-03-22 earlier |
| AP 2026-0683 | Butler County Housing Authority | B | 2026-01-20 | 2026-01-17 | yes | 2026-02-26 | 2026-02-25 earlier | 2026-02-26 exact |
| AP 2026-0722 | Blairsville Borough | B | 2026-02-17 |  |  | 2026-03-26 | 2026-03-26 exact | 2026-03-26 exact |
| AP 2026-0760 | New Castle City | B | 2026-02-19 |  |  | 2026-03-30 | 2026-03-28 earlier | 2026-03-28 earlier |
| AP 2026-0763 | Mercersburg Water Authority | A | 2026-02-20 |  |  | 2026-02-27 | 2026-02-27 exact | 2026-02-27 exact |
| AP 2026-0776 | Baldwin Borough | A | 2026-02-23 | 2026-02-21 | yes | 2026-03-02 | 2026-02-27 earlier | 2026-03-02 exact |
| AP 2026-0778 | Scranton School District | A | 2026-02-20 |  |  | 2026-02-27 | 2026-02-27 exact | 2026-02-27 exact |
| AP 2026-0779 | New Castle City | A | 2026-02-24 | 2026-02-23 | yes | 2026-03-03 | 2026-03-02 earlier | 2026-03-03 exact |
| AP 2026-0780 | Pennsylvania State Police | A | 2026-02-23 | 2026-02-22 | yes | 2026-03-02 | 2026-02-27 earlier | 2026-03-02 exact |
| AP 2026-0782 | Pennsylvania State Police | B | 2026-02-18 | 2026-02-17 |  | 2026-03-27 | 2026-03-26 earlier | 2026-03-27 exact |
| AP 2026-0785 | Harrisburg City | B | 2026-02-23 | 2026-02-21 | yes | 2026-04-01 | 2026-03-29 earlier | 2026-04-01 exact |
| AP 2026-0807 | Pennsylvania Western University | B | 2026-02-04 |  |  | 2026-03-13 | 2026-03-13 exact | 2026-03-13 exact |
| AP 2026-0860 | Williams Township (Northampton) | B | 2026-03-02 |  |  | 2026-04-08 | 2026-04-08 exact | 2026-04-08 exact |
| AP 2026-0862 | Barrett Township | A | 2026-03-02 | 2026-02-28 | yes | 2026-03-09 | 2026-03-06 earlier | 2026-03-09 exact |
| AP 2026-0898 | Salem Township (Luzerne) | A | 2026-03-03 | 2026-03-02 | yes | 2026-03-10 | 2026-03-09 earlier | 2026-03-10 exact |
| AP 2026-0900 | Dauphin County | B | 2026-02-19 |  |  | 2026-03-30 | 2026-03-28 earlier | 2026-03-28 earlier |
| AP 2026-0907 | Pennsylvania State Police | B | 2026-03-02 |  |  | 2026-04-08 | 2026-04-08 exact | 2026-04-08 exact |
| AP 2026-0940 | Knoch School District | B | 2026-03-05 |  |  | 2026-04-13 | 2026-04-11 earlier | 2026-04-11 earlier |
| AP 2026-0941 | Forks Township (Northampton) | A | 2026-03-05 |  |  | 2026-03-12 | 2026-03-12 exact | 2026-03-12 exact |
| AP 2026-0948 | Wheatfield Township | B | 2026-02-09 |  |  | 2026-03-19 | 2026-03-19 exact | 2026-03-19 exact |
| AP 2026-0949 | Salem Township (Luzerne) | B | 2026-03-02 |  |  | 2026-04-08 | 2026-04-08 exact | 2026-04-08 exact |
| AP 2026-0962 | Darby Township | B | 2026-02-03 |  |  | 2026-03-12 | 2026-03-12 exact | 2026-03-12 exact |
| AP 2026-0968 | Pennsylvania State Police | B | 2026-03-03 |  |  | 2026-04-09 | 2026-04-09 exact | 2026-04-09 exact |
| AP 2026-1024 | Warminster Township | A | 2026-03-09 | 2026-03-08 | yes | 2026-03-16 | 2026-03-13 earlier | 2026-03-16 exact |
| AP 2026-1048 | North Schuylkill School District | A | 2026-03-10 |  |  | 2026-03-18 | 2026-03-17 earlier | 2026-03-17 earlier |
| AP 2026-1050 | Mount Pocono Borough | B | 2026-02-13 |  |  | 2026-03-25 | 2026-03-25 exact | 2026-03-25 exact |
| AP 2026-1051 | Mount Pocono Borough | B | 2026-02-26 | 2026-02-19 |  | 2026-04-06 | 2026-03-28 earlier | 2026-04-04 earlier |
| AP 2026-1059 | Mount Joy Borough | A | 2026-03-12 |  |  | 2026-03-19 | 2026-03-19 exact | 2026-03-19 exact |
| AP 2026-1065 | Lorain Borough | A | 2026-03-12 |  |  | 2026-03-19 | 2026-03-19 exact | 2026-03-19 exact |
| AP 2026-1071 | Ivyland Borough | A | 2026-03-12 | 2026-03-11 | yes | 2026-03-19 | 2026-03-18 earlier | 2026-03-19 exact |
| AP 2026-1081 | Pennsylvania Department of Insurance | A | 2026-03-13 |  |  | 2026-03-20 | 2026-03-20 exact | 2026-03-20 exact |
| AP 2026-1202 | Westmoreland County Transit Authority | B | 2026-03-18 |  |  | 2026-04-22 | 2026-04-24 **later** | 2026-04-24 **later** |
| AP 2026-1203 | Emmaus Borough | B | 2026-03-09 |  |  | 2026-04-15 | 2026-04-15 exact | 2026-04-15 exact |
| AP 2026-1214 | West Chester Borough Police Department | B | 2026-03-04 |  |  | 2026-04-10 | 2026-04-10 exact | 2026-04-10 exact |
| AP 2026-1217 | Pennsylvania Department of General Services | B | 2026-02-27 |  |  | 2026-04-06 | 2026-04-05 earlier | 2026-04-05 earlier |
| AP 2026-1228 | Tinicum Township (Delaware) | A | 2026-03-24 |  |  | 2026-03-31 | 2026-03-31 exact | 2026-03-31 exact |
| AP 2026-1231 | Pennsylvania Department of Health | A | 2026-03-20 |  |  | 2026-03-27 | 2026-03-27 exact | 2026-03-27 exact |
| AP 2026-1262 | Philadelphia County District Attorney's Office | B | 2026-03-31 | 2026-03-03 |  | 2026-05-07 | 2026-04-09 earlier | 2026-05-07 exact |
| AP 2026-1301 | Monongahela City | A | 2026-03-24 |  |  | 2026-03-31 | 2026-03-31 exact | 2026-03-31 exact |
| AP 2026-1357 | Johnstown City | A | 2026-03-30 |  |  | 2026-04-06 | 2026-04-06 exact | 2026-04-06 exact |
| AP 2026-1375 | Tuscarora Township (Juniata) | B | 2026-03-19 | 2026-03-18 | yes | 2026-05-07 | 2026-04-24 earlier | 2026-04-25 earlier |
| AP 2026-1384 | Apollo Borough | B | 2026-03-30 |  |  | 2026-05-06 | 2026-05-06 exact | 2026-05-06 exact |
| AP 2026-1391 | Scranton School District | A | 2026-03-31 | 2026-03-30 |  | 2026-04-09 | 2026-04-06 earlier | 2026-04-07 earlier |
| AP 2026-1402 | Johnstown City | B | 2026-03-30 |  |  | 2026-05-06 | 2026-05-06 exact | 2026-05-06 exact |
| AP 2026-1441 | Third District Volunteer Fire Company | A | 2026-04-02 | 2026-04-01 | yes | 2026-04-09 | 2026-04-08 earlier | 2026-04-09 exact |
| AP 2026-1466 | Pennsylvania Parole Board | B | 2026-04-02 |  |  | 2026-05-11 | 2026-05-09 earlier | 2026-05-09 earlier |
| AP 2026-1496 | Schuylkill County | B | 2026-04-06 |  |  | 2026-05-13 | 2026-05-13 exact | 2026-05-13 exact |
| AP 2026-1551 | Johnstown City | B | 2026-04-06 |  |  | 2026-05-13 | 2026-05-13 exact | 2026-05-13 exact |
| AP 2026-1625 | Pennsylvania Office of Administration (Commonwealth) | B | 2026-03-16 |  |  | 2026-04-22 | 2026-04-22 exact | 2026-04-22 exact |
| AP 2026-1655 | Allegheny County | B | 2026-03-17 |  |  | 2026-04-23 | 2026-04-23 exact | 2026-04-23 exact |
| AP 2026-1656 | Mayfield Borough | B | 2026-04-16 |  |  | 2026-05-26 | 2026-05-23 earlier | 2026-05-23 earlier |
| AP 2026-1683 | Pennsylvania State Police | B | 2026-04-16 |  |  | 2026-05-26 | 2026-05-23 earlier | 2026-05-23 earlier |
| AP 2026-1703 | Robesonia Borough | A | 2026-04-21 |  |  | 2026-04-28 | 2026-04-28 exact | 2026-04-28 exact |
| AP 2026-1708 | Robesonia Borough | B | 2026-04-21 |  |  | 2026-05-28 | 2026-05-28 exact | 2026-05-28 exact |
| AP 2026-1713 | City of Philadelphia Department of Prisons | A | 2026-04-17 |  |  | 2026-04-24 | 2026-04-24 exact | 2026-04-24 exact |
| AP 2026-1714 | Cumberland Valley School District | B | 2026-03-25 |  |  | 2026-05-01 | 2026-05-01 exact | 2026-05-01 exact |
| AP 2026-1720 | Blair County Sanitary Administrative Committee | B | 2026-03-23 | 2026-03-18 |  | 2026-04-29 | 2026-04-24 earlier | 2026-04-29 exact |
| AP 2026-1758 | Montgomery County District Attorney's Office | B | 2026-04-16 |  |  | 2026-05-20 | 2026-05-23 **later** | 2026-05-23 **later** |
| AP 2026-1759 | New Garden Township | A | 2026-04-27 | 2026-04-26 | yes | 2026-05-04 | 2026-05-01 earlier | 2026-05-04 exact |
| AP 2026-1767 | Forest Hills Borough | B | 2026-04-27 |  |  | 2026-06-03 | 2026-06-03 exact | 2026-06-03 exact |
| AP 2026-1786 | Philadelphia School District | B | 2026-04-20 |  |  | 2026-05-27 | 2026-05-27 exact | 2026-05-27 exact |
| AP 2026-1798 | Pittsburgh Water and Sewer Authority | A | 2026-04-29 |  |  | 2026-05-06 | 2026-05-06 exact | 2026-05-06 exact |
| AP 2026-1799 | Steelton Borough | B | 2026-04-28 |  |  | 2026-06-04 | 2026-06-04 exact | 2026-06-04 exact |
| AP 2026-1818 | Pottstown Borough | B | 2026-04-27 |  |  | 2026-06-03 | 2026-06-03 exact | 2026-06-03 exact |
| AP 2026-1870 | Pennsylvania State Police | A | 2026-05-06 |  |  | 2026-05-13 | 2026-05-13 exact | 2026-05-13 exact |
| AP 2026-1902 | Elizabeth Township (Allegheny) | B | 2026-05-05 |  |  | 2026-06-11 | 2026-06-11 exact | 2026-06-11 exact |
| AP 2026-1924 | Pennsylvania State Police | B | 2026-05-06 |  |  | 2026-06-12 | 2026-06-12 exact | 2026-06-12 exact |
| AP 2026-1969 | Pennsylvania State Police | A | 2026-05-13 |  |  | 2026-05-20 | 2026-05-20 exact | 2026-05-20 exact |
| AP 2026-1972 | Clinton Township (Wayne) | A | 2026-05-14 | 2026-05-13 | yes | 2026-05-21 | 2026-05-20 earlier | 2026-05-21 exact |
| AP 2026-1989 | Phoenixville Area School District | B | 2026-05-11 |  |  | 2026-06-17 | 2026-06-17 exact | 2026-06-17 exact |
| AP 2026-2004 | Cameron County School District | B | 2026-04-15 |  |  | 2026-05-22 | 2026-05-22 exact | 2026-05-22 exact |
| AP 2026-2027 | Allentown City | A | 2026-05-14 |  |  | 2026-05-21 | 2026-05-21 exact | 2026-05-21 exact |
| AP 2026-2035 | Apollo Borough | B | 2026-04-20 |  |  | 2026-05-27 | 2026-05-27 exact | 2026-05-27 exact |
| AP 2026-2056 | Modena Borough | B | 2026-05-13 |  |  | 2026-06-22 | 2026-06-19 earlier | 2026-06-19 earlier |
| AP 2026-2057 | Modena Borough | B | 2026-05-14 | 2026-05-13 |  | 2026-06-22 | 2026-06-19 earlier | 2026-06-20 earlier |
| AP 2026-2070 | Big Spring School District | A | 2026-05-18 | 2026-05-17 | yes | 2026-05-26 | 2026-05-22 earlier | 2026-05-26 exact |
| AP 2026-2119 | Monongahela City Police Department | B | 2026-04-24 |  |  | 2026-06-01 | 2026-05-31 earlier | 2026-05-31 earlier |
| AP 2026-2124 | Union Township (Adams) | A | 2026-05-28 | 2026-05-26 |  | 2026-06-04 | 2026-06-02 earlier | 2026-06-04 exact |
| AP 2026-2126 | Pennsylvania Department of Corrections | B | 2026-04-29 |  |  | 2026-06-05 | 2026-06-05 exact | 2026-06-05 exact |
| AP 2026-2135 | Lancaster City | A | 2026-05-27 |  |  | 2026-06-03 | 2026-06-03 exact | 2026-06-03 exact |
| AP 2026-2137 | Pennsylvania Department of State | A | 2026-05-26 | 2026-05-23 | yes | 2026-06-02 | 2026-06-01 earlier | 2026-06-02 exact |
| AP 2026-2150 | Pennsylvania Department of Health | B | 2026-05-26 | 2026-05-22 | yes | 2026-07-02 | 2026-07-01 earlier | 2026-07-02 exact |
| AP 2026-2153 | East Stroudsburg Area School District | B | 2026-05-22 |  |  | 2026-07-01 | 2026-07-01 exact | 2026-07-01 exact |
| AP 2026-2164 | Columbia-Montour Area Vocational Technical School | B | 2026-05-28 |  |  | 2026-07-06 | 2026-07-04 earlier | 2026-07-04 earlier |
| AP 2026-2167 | Yeadon Borough | A | 2026-05-26 | 2026-05-25 | yes | 2026-06-02 | 2026-06-01 earlier | 2026-06-02 exact |
| AP 2026-2215 | Homestead Borough | A | 2026-06-01 | 2026-05-31 | yes | 2026-06-08 | 2026-06-05 earlier | 2026-06-08 exact |
| AP 2026-2226 | East Stroudsburg Area School District | B | 2026-05-22 |  |  | 2026-07-01 | 2026-07-01 exact | 2026-07-01 exact |
| AP 2026-2227 | East Stroudsburg Area School District | B | 2026-05-27 |  |  | 2026-07-06 | 2026-07-03 earlier | 2026-07-03 earlier |
| AP 2026-2228 | East Stroudsburg Area School District | B | 2026-05-27 |  |  | 2026-07-06 | 2026-07-03 earlier | 2026-07-03 earlier |
| AP 2026-2247 | New Castle City | B | 2026-05-04 |  |  | 2026-06-10 | 2026-06-10 exact | 2026-06-10 exact |
| AP 2026-2274 | Pennsylvania Department of Corrections | B | 2026-05-21 | 2026-05-14 |  | 2026-06-29 | 2026-06-20 earlier | 2026-06-28 earlier |
| AP 2026-2281 | Dublin Borough | A | 2026-06-03 |  |  | 2026-06-11 | 2026-06-10 earlier | 2026-06-10 earlier |
| AP 2026-2319 | St. Marys City | A | 2026-06-05 |  |  | 2026-06-12 | 2026-06-12 exact | 2026-06-12 exact |
| AP 2026-2331 | Pennsylvania State Police | B | 2026-06-05 |  |  | 2026-07-13 | 2026-07-12 earlier | 2026-07-12 earlier |
| AP 2026-2337 | Columbia-Montour Area Vocational Technical School | B | 2026-05-11 | 2026-05-09 | yes | 2026-06-15 | 2026-06-14 earlier | 2026-06-17 **later** |
| AP 2026-2371 | East Pikeland Township Police Department | A | 2026-06-09 |  |  | 2026-06-16 | 2026-06-16 exact | 2026-06-16 exact |
| AP 2026-2372 | Manheim Township (Lancaster) | A | 2026-06-11 |  |  | 2026-06-18 | 2026-06-18 exact | 2026-06-18 exact |
| AP 2026-2378 | Big Spring School District | B | 2026-05-27 |  |  | 2026-07-06 | 2026-07-03 earlier | 2026-07-03 earlier |
| AP 2026-2395 | Big Spring School District | B | 2026-06-09 |  |  | 2026-06-17 | 2026-07-16 **later** | 2026-07-16 **later** |
| AP 2026-2448 | Pennsylvania State Police | B | 2026-05-13 |  |  | 2026-06-22 | 2026-06-19 earlier | 2026-06-19 earlier |
| AP 2026-2495 | Pennsylvania Department of Environmental Protection | A | 2026-06-15 | 2026-06-13 | yes | 2026-06-23 | 2026-06-22 earlier | 2026-06-23 exact |
| AP 2026-2507 | Clifton Heights Borough | A | 2026-06-15 |  |  | 2026-06-23 | 2026-06-23 exact | 2026-06-23 exact |
| AP 2026-2514 | Pennsylvania State Police | A | 2026-06-15 |  |  | 2026-06-23 | 2026-06-23 exact | 2026-06-23 exact |
| AP 2026-2524 | Reading School District | A | 2026-06-16 |  |  | 2026-06-24 | 2026-06-24 exact | 2026-06-24 exact |
| AP 2026-2581 | Montgomery County | A | 2026-06-22 |  |  | 2026-06-29 | 2026-06-29 exact | 2026-06-29 exact |
| AP 2026-2599 | Blacklick Township | A | 2026-06-22 |  |  | 2026-06-29 | 2026-06-29 exact | 2026-06-29 exact |
| AP 2026-2615 | Berks County Conservation District | A | 2026-06-23 | 2026-06-22 | yes | 2026-06-30 | 2026-06-29 earlier | 2026-06-30 exact |
| AP 2026-2633 | Pennsylvania Department of Corrections | B | 2026-06-08 |  |  | 2026-07-15 | 2026-07-15 exact | 2026-07-15 exact |
| AP 2026-2650 | Northampton County Housing Authority | B | 2026-06-29 |  |  | 2026-08-06 | 2026-08-06 exact | 2026-08-06 exact |
| AP 2026-2693 | Highlands School District | B | 2026-06-22 | 2026-06-19 | yes | 2026-07-29 | 2026-07-26 earlier | 2026-07-29 exact |
| AP 2026-2694 | Highlands School District | B | 2026-06-22 | 2026-06-19 | yes | 2026-07-29 | 2026-07-26 earlier | 2026-07-29 exact |
| AP 2026-2754 | Chester County Intermediate Unit 24 | A | 2026-07-01 |  |  | 2026-07-09 | 2026-07-09 exact | 2026-07-09 exact |
| AP 2026-2774 | Forward Township (Allegheny) | A | 2026-07-02 |  |  | 2026-07-10 | 2026-07-10 exact | 2026-07-10 exact |
| AP 2026-2777 | Harrisburg City | A | 2026-07-06 | 2026-07-03 | yes | 2026-07-13 | 2026-07-10 earlier | 2026-07-13 exact |
| AP 2026-2781 | Aston Township | B | 2026-06-05 |  |  | 2026-07-13 | 2026-07-12 earlier | 2026-07-12 earlier |
| AP 2026-2800 | Salem Township (Luzerne) | A | 2026-07-06 |  |  | 2026-07-13 | 2026-07-13 exact | 2026-07-13 exact |
| AP 2026-2803 | Coal Township | A | 2026-07-08 |  |  | 2026-07-15 | 2026-07-15 exact | 2026-07-15 exact |
| AP 2026-2844 | Upper Providence Township Police Department | B | 2026-07-06 |  |  | 2026-08-12 | 2026-08-12 exact | 2026-08-12 exact |
| AP 2026-2865 | Dormont Borough | B | 2026-07-06 | 2026-07-04 | yes | 2026-08-12 | 2026-08-09 earlier | 2026-08-12 exact |
| AP 2026-2879 | Coal Township | A | 2026-07-08 |  |  | 2026-07-15 | 2026-07-15 exact | 2026-07-15 exact |
| AP 2026-2892 | Radnor Township | B | 2026-07-08 |  |  | 2026-08-14 | 2026-08-14 exact | 2026-08-14 exact |
| AP 2026-2895 | Abington Township | B | 2026-07-08 | 2026-07-07 |  | 2026-08-14 | 2026-08-13 earlier | 2026-08-14 exact |
| AP 2026-2957 | Erie City Police Department | B | 2026-07-13 |  |  | 2026-08-19 | 2026-08-19 exact | 2026-08-19 exact |
| AP 2026-2969 | Highlands School District | B | 2026-06-19 |  |  | 2026-07-27 | 2026-07-26 earlier | 2026-07-26 earlier |
| AP 2026-2981 | Pennsylvania Department of Corrections | B | 2026-07-13 |  |  | 2026-08-19 | 2026-08-19 exact | 2026-08-19 exact |
| AP 2026-3003 | Erie City Police Department | B | 2026-07-13 |  |  | 2026-08-19 | 2026-08-19 exact | 2026-08-19 exact |
| AP 2026-3027 | Pennsylvania State Police | B | 2026-07-09 |  |  | 2026-08-17 | 2026-08-15 earlier | 2026-08-15 earlier |
| AP 2026-3049 | Hegins Township | B | 2026-07-14 |  |  | 2026-08-20 | 2026-08-20 exact | 2026-08-20 exact |
| AP 2026-3078 | Pennsylvania Department of Corrections | A | 2026-07-21 |  |  | 2026-07-28 | 2026-07-28 exact | 2026-07-28 exact |
| AP 2026-3079 | Aston Ambulance Authority | B | 2026-07-14 |  |  | 2026-08-20 | 2026-08-20 exact | 2026-08-20 exact |
| AP 2026-3095 | Scottdale Borough | A | 2026-07-23 | 2026-07-22 |  | 2026-07-30 | 2026-07-29 earlier | 2026-07-30 exact |
| AP 2026-3108 | Rochester Borough | B | 2026-07-23 |  |  | 2026-08-31 | 2026-08-29 earlier | 2026-08-29 earlier |
| AP 2026-3111 | Pennsylvania State Police | B | 2026-07-20 |  |  | 2026-08-26 | 2026-08-26 exact | 2026-08-26 exact |
| AP 2026-3114 | Pennsylvania Department of Environmental Protection | B | 2026-07-06 |  |  | 2026-08-12 | 2026-08-12 exact | 2026-08-12 exact |
| AP 2026-3145 | Montgomery County | B | 2026-06-30 |  |  | 2026-08-07 | 2026-08-07 exact | 2026-08-07 exact |
| AP 2026-3168 | Reading City Police Department | B | 2026-06-29 |  |  | 2026-08-06 | 2026-08-06 exact | 2026-08-06 exact |
| AP 2026-3226 | Delaware County | B | 2026-06-29 |  |  | 2026-08-06 | 2026-08-06 exact | 2026-08-06 exact |
| AP 2026-3231 | Homer City Borough | A | 2026-07-30 |  |  | 2026-08-06 | 2026-08-06 exact | 2026-08-06 exact |
| AP 2026-3234 | Blacklick Township | A | 2026-07-31 |  |  | 2026-08-07 | 2026-08-07 exact | 2026-08-07 exact |
| AP 2026-3272 | Munhall Borough | A | 2026-08-03 |  |  | 2026-08-10 | 2026-08-10 exact | 2026-08-10 exact |
| AP 2026-3273 | Pennsylvania Human Relations Commission (PHRC) | B | 2026-07-01 |  |  | 2026-08-10 | 2026-08-08 earlier | 2026-08-08 earlier |
| AP 2026-3283 | Downingtown Area School District | B | 2026-08-03 |  |  | 2026-09-09 | 2026-09-09 exact | 2026-09-09 exact |
| AP 2026-3290 | Chester City | B | 2026-07-21 |  |  | 2026-08-27 | 2026-08-27 exact | 2026-08-27 exact |
| AP 2026-3294 | Donegal Township (Washington) | B | 2026-07-06 |  |  | 2026-08-12 | 2026-08-12 exact | 2026-08-12 exact |
| AP 2026-3295 | Donegal Township (Washington) | B | 2026-07-06 |  |  | 2026-08-12 | 2026-08-12 exact | 2026-08-12 exact |
| AP 2026-3363 | Pennsylvania Department of Transportation | A | 2026-08-10 |  |  | 2026-08-17 | 2026-08-17 exact | 2026-08-17 exact |
| AP 2026-3372 | East Union Township | B | 2026-08-17 | 2026-08-04 |  | 2026-09-23 | 2026-09-10 earlier | 2026-09-23 exact |
| AP 2026-3387 | Cumru Township | A | 2026-08-17 | 2026-08-07 |  | 2026-08-24 | 2026-08-14 earlier | 2026-08-24 exact |
| AP 2026-3556 | Arnold City | B | 2026-07-27 |  |  | 2026-09-02 | 2026-09-02 exact | 2026-09-02 exact |
| AP 2026-3565 | Middletown Borough | B | 2026-08-21 |  |  | 2026-09-28 | 2026-09-27 earlier | 2026-09-27 earlier |
| AP 2026-3591 | Lower Merion School District | A | 2026-08-24 |  |  | 2026-08-31 | 2026-08-31 exact | 2026-08-31 exact |
| AP 2026-3622 | Middletown Borough | B | 2026-08-21 |  |  | 2026-09-28 | 2026-09-27 earlier | 2026-09-27 earlier |
| AP 2026-3626 | Pennsylvania State Police | B | 2026-08-24 |  |  | 2026-09-30 | 2026-09-30 exact | 2026-09-30 exact |
| AP 2026-3627 | Pennsylvania State Police | B | 2026-08-24 |  |  | 2026-09-30 | 2026-09-30 exact | 2026-09-30 exact |
| AP 2026-3632 | Wayne Township | B | 2026-08-20 |  |  | 2026-09-28 | 2026-09-26 earlier | 2026-09-26 earlier |
| AP 2026-3649 | Hatboro Borough | B | 2026-08-18 |  |  | 2026-09-24 | 2026-09-24 exact | 2026-09-24 exact |
| AP 2026-3650 | City of Philadelphia Office of Innovation and Technology | A | 2026-09-04 |  |  | 2026-09-14 | 2026-09-14 exact | 2026-09-14 exact |
| AP 2026-3681 | Radnor Township School District | B | 2026-08-10 |  |  | 2026-09-16 | 2026-09-16 exact | 2026-09-16 exact |
| AP 2026-3692 | West Hazleton Borough | B | 2026-08-04 |  |  | 2026-09-10 | 2026-09-10 exact | 2026-09-10 exact |
| AP 2026-3721 | Pennsylvania State Police | B | 2026-08-26 |  |  | 2026-10-02 | 2026-10-02 exact | 2026-10-02 exact |
| AP 2026-3785 | Hampden Township | A | 2026-09-03 |  |  | 2026-09-10 | 2026-09-11 **later** | 2026-09-11 **later** |
| AP 2026-3804 | Pennsylvania State Police | B | 2026-08-24 |  |  | 2026-09-30 | 2026-09-30 exact | 2026-09-30 exact |
| AP 2026-3826 | Susquehanna Regional Transportation Authority | A | 2026-09-04 |  |  | 2026-09-11 | 2026-09-14 **later** | 2026-09-14 **later** |
| AP 2026-3827 | Susquehanna Regional Transportation Authority | A | 2026-09-08 |  |  | 2026-09-15 | 2026-09-15 exact | 2026-09-15 exact |
| AP 2026-3863 | Harrisburg City | B | 2026-09-02 |  |  | 2026-10-13 | 2026-10-10 earlier | 2026-10-10 earlier |
| AP 2026-3897 | Rice Township | A | 2026-09-08 | 2026-09-04 |  | 2026-09-18 | 2026-09-14 earlier | 2026-09-15 earlier |
| AP 2026-3898 | Rice Township | A | 2026-09-08 | 2026-09-06 | yes | 2026-09-15 | 2026-09-14 earlier | 2026-09-15 exact |
| AP 2026-3919 | Northampton Township (Bucks) | A | 2026-09-08 |  |  | 2026-09-15 | 2026-09-15 exact | 2026-09-15 exact |
| AP 2026-3920 | Northampton Township (Bucks) | A | 2026-09-08 |  |  | 2026-09-15 | 2026-09-15 exact | 2026-09-15 exact |
| AP 2026-3952 | Garrett Borough | B | 2026-08-10 |  |  | 2026-09-16 | 2026-09-16 exact | 2026-09-16 exact |
| AP 2026-3976 | Cumberland County | B | 2026-08-14 |  |  | 2026-09-21 | 2026-09-20 earlier | 2026-09-20 earlier |
| AP 2026-3978 | Fawn Township (York) | B | 2026-09-17 | 2026-09-02 |  | 2026-10-26 | 2026-10-10 earlier | 2026-10-24 earlier |
| AP 2026-4017 | Pennsylvania State Police | B | 2026-09-03 |  |  | 2026-10-13 | 2026-10-11 earlier | 2026-10-11 earlier |
| AP 2026-4025 | Blossburg Borough | B | 2026-08-17 |  |  | 2026-09-23 | 2026-09-23 exact | 2026-09-23 exact |
| AP 2026-4034 | Shaler Area School District | B | 2026-08-17 | 2026-08-16 | yes | 2026-09-23 | 2026-09-20 earlier | 2026-09-23 exact |
| AP 2026-4042 | Cambria County | B | 2026-09-08 |  |  | 2026-10-15 | 2026-10-15 exact | 2026-10-15 exact |
| AP 2026-4100 | Rice Township | B | 2026-09-08 |  |  | 2026-10-16 | 2026-10-15 earlier | 2026-10-15 earlier |
| AP 2026-4181 | Aspira, Inc of Pennsylvania | A | 2026-09-21 | 2026-09-20 | yes | 2026-09-28 | 2026-09-25 earlier | 2026-09-28 exact |
| AP 2026-4461 | Lehigh Township (Wayne) | A | 2026-10-01 |  |  | 2026-11-06 | 2026-10-08 earlier | 2026-10-08 earlier |
| AP 2026-4596 | Newport Township | A | 2026-10-12 | 2026-10-06 |  | 2026-10-19 | 2026-10-14 earlier | 2026-10-19 exact |
| AP 2026-4659 | Bridgeton Township | B | 2026-09-09 |  |  | 2026-10-26 | 2026-10-16 earlier | 2026-10-16 earlier |
| AP 2026-4703 | Pennsylvania State Police | B | 2026-10-13 |  |  | 2026-11-19 | 2026-11-19 exact | 2026-11-19 exact |
| AP 2026-4704 | Pennsylvania State Police | B | 2026-10-13 |  |  | 2026-11-19 | 2026-11-19 exact | 2026-11-19 exact |
| AP 2026-4712 | Carroll Township (York) | B | 2026-10-07 |  |  | 2026-11-13 | 2026-11-14 **later** | 2026-11-14 **later** |
| AP 2026-4759 | Pennsylvania Office of General Counsel | B | 2026-10-19 | 2026-09-29 |  | 2026-11-25 | 2026-11-05 earlier | 2026-11-25 exact |
| AP 2026-4804 | Pennsylvania State Police | B | 2026-10-14 |  |  | 2026-11-20 | 2026-11-20 exact | 2026-11-20 exact |
| AP 2026-4869 | City of Philadelphia Parks and Recreation Department | B | 2026-09-29 |  |  | 2026-11-05 | 2026-11-05 exact | 2026-11-05 exact |
| AP 2026-4870 | City of Philadelphia Managing Director's Office | B | 2026-09-29 |  |  | 2026-11-05 | 2026-11-05 exact | 2026-11-05 exact |
| AP 2026-4871 | West Hills Regional Police Department | B | 2026-10-16 |  |  | 2026-11-23 | 2026-11-22 earlier | 2026-11-22 earlier |
| AP 2026-4898 | Pittsburgh City | B | 2026-10-13 |  |  | 2026-11-19 | 2026-11-19 exact | 2026-11-19 exact |
| AP 2026-5081 | Westfall Municipal Authority | B | 2026-11-04 |  |  | 2026-12-14 | 2026-12-12 earlier | 2026-12-12 earlier |
| AP 2026-5082 | Westfall Municipal Authority | B | 2026-10-30 |  |  | 2026-12-07 | 2026-12-06 earlier | 2026-12-06 earlier |
| AP 2026-5153 | Pennsylvania State Police | B | 2026-11-02 |  |  | 2026-12-09 | 2026-12-09 exact | 2026-12-09 exact |
| AP 2026-5242 | City of Philadelphia Parks and Recreation Department | B | 2026-10-19 |  |  | 2026-11-30 | 2026-11-25 earlier | 2026-11-25 earlier |
| AP 2026-5335 | Arnold City | B | 2026-10-13 | 2026-10-11 | yes | 2026-11-19 | 2026-11-18 earlier | 2026-11-19 exact |
| AP 2026-5803 | Bradford City Police Department | B | 2026-11-16 |  |  | 2026-12-23 | 2026-12-23 exact | 2026-12-23 exact |
