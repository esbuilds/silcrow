# AG fixture row check (2026-11-14)

Independent check of our AG sample-case extract (development notes, not in this repo) by a session that did not label it. Kill test from the real-AG-data memo: pick 10 rows at random, find the AG's own sentence in the extracted text, recount the business days by hand.

**Result: PASS. 0 of 10 rows wrong. A "CLOCK LATE" row (25-ORD-059) is in the sample and holds up.**

## How the rows were picked

A seeded shuffle (seed 20261114, LCG `s = (s * 1103515245 + 12345) mod 2^31`, Fisher-Yates over indexes 0 to 40), first ten indexes: 2, 4, 5, 7, 15, 20, 22, 25, 30, 32. Text came from each decision's PDF (pdftotext output). Weekdays were confirmed with `Date.getUTCDay`, not from memory.

## Rows

| # | Decision | Row says (received, AG fifth day) | AG sentence found | Recount | Verdict |
|---|---|---|---|---|---|
| 2 | 24-ORD-058 (as submitted) | 2024-02-04, 2024-02-13 | "It is undisputed that the Board received the request on Sunday, February 4. As such, the request is deemed to have been received on the first business day thereafter, Monday, February 5." and "The Board's deadline to respond was therefore extended to the following day, Tuesday, February 13, 2024." | Day 0 Mon Feb 5; Feb 6, 7, 8, 9; Mon Feb 12 skipped (Lincoln, per the AG); Feb 13 is day 5 | correct |
| 4 | 25-ORD-041 | 2025-01-08, 2025-01-15 | "submitted her requests to the Cabinet on January 8, 2025, but had not received a response as of January 16, 2025, the sixth business day following submission" | Wed Jan 8; Jan 9, 10, 13, 14, 15 = day 5; Jan 16 = day 6 | correct (the decision's first paragraph says "January 8, 2024", a typo; the analysis says 2025) |
| 5 | 25-ORD-059 | 2025-01-29, 2025-02-05 | "submitted her requests to the Cabinet on January 29, 2025, but had not received a response as of February 6, 2025, the sixth business day following submission" | Wed Jan 29; Thu Jan 30 counted, Jan 31, Feb 3, 4, 5 = day 5; Feb 6 = day 6. The sixth day only works if Jan 30 (Roosevelt Day, KRS 2.110) counts as a business day | correct; current clock gives Feb 6, so CLOCK LATE stands |
| 7 | 25-ORD-076 | 2025-01-09, 2025-01-16 | "because the University received the Appellant's request on January 9, 2025, its final response was due on January 16, 2025" | Thu Jan 9; Jan 10, 13, 14, 15, 16 | correct |
| 15 | 25-ORD-214 (as submitted) | 2025-05-09, 2025-05-19 | "The request was submitted after business hours on May 9, 2025. Therefore, it was not received by the City until the following business day, on May 12, 2025. As such, the City's response was due on May 19, 2025." | Fri May 9 after hours, day 0 Mon May 12; May 13, 14, 15, 16, 19 | correct |
| 20 | 26-ORD-030 | 2025-11-25, 2025-12-04 | "received the Appellant's request on November 25, 2025, and responded to it on December 4, 2025, at 4:40 p.m., which was the fifth business day" and "State offices were closed on November 27 and 28, 2025, for the Thanksgiving holiday." | Tue Nov 25; Nov 26; Nov 27 and 28 closed; Dec 1, 2, 3, 4 = day 5 | correct |
| 22 | 26-ORD-038 | 2025-12-31, 2026-01-09 | "the Cabinet admits it received the Appellant's third request on December 31, 2025, and did not respond until January 12, 2026, the sixth business day." | Jan 12 is the sixth day only if Jan 1 and Fri Jan 2 are both skipped: Jan 5, 6, 7, 8, 9 = day 5; Jan 12 = day 6 | correct (derived from an ordinal) |
| 25 | 26-ORD-083 | 2026-01-15, 2026-01-23 | "The fifth business day following January 15, 2026, was January 23, 2026" with fn 1 "State offices were closed on January 19, 2026, the third Monday in January" | Thu Jan 15; Jan 16; Mon Jan 19 skipped; Jan 20, 21, 22, 23 = day 5 | correct |
| 30 | 26-ORD-168 | 2026-03-10, 2026-03-17 | "because the Appellant's amended request was sent after business hours on March 9, 2026, it is deemed to have been received by the Clerk on the following business day, March 10, 2026. Accordingly, the Clerk's response was due on March 17, 2026." | Day 0 Tue Mar 10; Mar 11, 12, 13, 16, 17 | correct |
| 32 | 26-ORD-214 | 2026-04-06, 2026-04-13 | "the Appellant submitted her request on April 2, 2026, after normal business hours. But the next day, April 3, 2026, was Good Friday, a legal holiday. Accordingly, the Appellant's request was not received by the Cabinet until Monday, April 6, 2026, and its deadline to respond was therefore April 13, 2026." | Day 0 Mon Apr 6; Apr 7, 8, 9, 10, 13 | correct |

## Things this check turned up

- 26-ORD-214 treats Good Friday 2026 as "a legal holiday" for receipt. Good Friday is not on KRS 2.110(1), and KRS 18A.190(1)(c) closes state offices for half a day only. The row as written starts from Apr 6, so it does not test this. A clock that does not skip Good Friday would deem an after-hours Apr 2 request received Apr 3 and give Apr 10: three days earlier than the AG, the safe side.
- Two of the ten rows (25-ORD-041, 26-ORD-038) and the CLOCK LATE row 25-ORD-059 rest on an ordinal ("the sixth business day"), so the fifth day is our subtraction. The subtraction checks out in all three.

## Limits

Checked against the pdftotext extractions in `real-ag-data/txt*`, not by reopening each PDF on ag.ky.gov. The memo's reconciliation pass already compared two quotes (26-ORD-370, 26-ORD-363) against the same downloads.
