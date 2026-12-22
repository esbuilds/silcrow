# Fresh clock test, scored 2026-12-12

Protocol: `eval/clock-fresh-PROTOCOL.md` (pre-registered in bc5b39e on 2026-11-18). This scores clock v2.1 only. It's not a held-out score for v1 or v2.

## Score, exactly as printed

```
$ shasum -a 256 -c eval/clock-fresh.sha256
src/clock/kentucky.js: OK
src/clock/ky-holidays.js: OK
eval/clock-fresh-ag.json: OK
$ node --no-warnings eval/score-clock-heldout.js eval/clock-fresh-ag.json
6 of 6 match (0 later than the AG)
```

M is 6, under 10: a small set. Report it as "6 of 6 fresh 2026 rulings, plus 3 of 3 from 2023".

## Commit order

1. bc5b39e (2026-11-18): protocol, scorer and clock hashes frozen. The clock files' hashes still matched on Dec 12, and no commit since bc5b39e touches `src/clock/` or `eval/score-clock-heldout.js`.
2. 02646f0 (2026-12-12): answer key `eval/clock-fresh-ag.json`, labels sha256 b6d06febc06d8a969ab6d6e94587d7530cd3ce1c14b251659f996622bcead8c8 appended to `eval/clock-fresh.sha256`.
3. The score above was run with HEAD at 02646f0, after that commit. This file is the next commit.

Correction to the 02646f0 message: it says "7 rows from 6 AG decisions". The key holds 6 rows from 5 decisions (26-ORD-520 covers two requests). The file is identical to the Dec 8 `labels-verified.json`, and the brief it followed had the same miscount. The file and its hash are what was committed and scored. Only the message miscounts.

## The set

We ran `node eval/clock-fresh-fetch.mjs` on Dec 8 and again on Dec 12 (output in our development notes, not in this repo). The Dec 12 run listed the same 36 decisions, 26-ORD-506 to 26-ORD-542 with 26-OMD-511 and 26-OMD-513 and no 527, and every PDF was byte-identical to Dec 8. On Dec 12 the AG's index still ended at 26-ORD-542, dated 11/25/2026. So nothing new was posted between Dec 8 and the close of the set on Dec 11, and no new rows were labeled.

Labeler: Perplexity, which never saw `src/clock/`. Every quote was checked against its PDF text (development notes, not in this repo).

## Every row

All six match. The clock's value equals the AG's.

| Decision | Agency | Kind | Received | AG says | Quote |
|---|---|---|---|---|---|
| 26-ORD-512 | Louisville Metro Government | count | 2026-09-16 | 9 business days to 2026-09-29 | "Here, the record on appeal confirms that Metro received the Appellant's request on September 16 but had not responded as of September 29, nine business days later, when the Appellant contacted Metro via its online platform." |
| 26-ORD-514 | University of Kentucky | due | 2026-05-22 | due 2026-06-01 | "Here, the University's response was due on the fifth business day after May 22, which was June 1." |
| 26-ORD-515 | University of Kentucky | due | 2026-05-21, after hours | due 2026-06-01 | "Because the Appellant submitted his request at 10:08 p.m. on May 21, the University is deemed to have received it the following business day, on May 22. Here, the University's response was due on the fifth business day after May 22, which was June 1." |
| 26-ORD-520 (first request) | Casey County Fiscal Court | due | 2026-09-21 | due 2026-09-28 | "the Fiscal Court does not dispute that it received the Appellant's September 17 requests on September 21 and 22, respectively, as the Appellant maintains on appeal; the Fiscal Court's responses were due five business days later, on September 28 and 29, respectively." |
| 26-ORD-520 (second request) | Casey County Fiscal Court | due | 2026-09-22 | due 2026-09-29 | same quote |
| 26-ORD-538 | City of Fort Thomas | count | 2026-07-21 | 3 business days to 2026-07-24 | "On July 21, 2026, Allison Alessandro ("the Appellant") made a request to the City ... On July 24, three business days following receipt of the request, the City responded in writing" |

## Misses

None.

## Skipped

31 decisions, each "nodates": the decision gives no due date and no business-day count between two dates. 26-ORD-518 and 26-ORD-536 state the five-day rule in general terms with no dates. VERIFY.md says 30 skipped; the inventory minus the 5 labeled decisions is 31.

26-ORD-506, 507, 508, 509, 510, 26-OMD-511, 26-OMD-513, 26-ORD-516, 517, 518, 519, 521, 522, 523, 524, 525, 526, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 539, 540, 541, 542.
