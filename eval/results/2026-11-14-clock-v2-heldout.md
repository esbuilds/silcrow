# Clock v2 on a fresh held-out set of AG decisions (2026-11-14)

**Result: 23 of 26 match. 2 misses give a later deadline than the AG did. 1 is earlier.**

**Update, same day: this set is now spent.** Clock v2.1 stopped skipping Good Friday after these misses were seen. The 23 of 26 above belongs to v2. v2.1 scores 25 of 26 here, but it was fitted after seeing this set, so that is not a test score (see `eval/results/2026-11-14-clock-v2.md`).

The 45 rows in `eval/ag-cases.json` were in view while clock v2 was written, so 42 of 45 there is a training score. This set is the test.

## How the set was built

- Source: the 80 decisions in our extract of AG decision text (development notes, not in this repo) in which the AG states a day count or a deadline against a calendar date.
- Left out: every decision already in `eval/ag-cases.json`. Also 26-ORD-065, 26-ORD-072 and 26-ORD-121, which were read while building v2.
- Also left out: decisions with no exact count ("more than five business days", "several days"), decisions where the receipt date can't be read from the text (25-ORD-307's first request, 26-ORD-287, 26-ORD-484), decisions that state no deadline (26-ORD-161, 26-ORD-180, 26-ORD-462, 26-ORD-479), and 26-ORD-183, where only the parties state the arithmetic. 26-ORD-278 was dropped because it prints 2018 for 2026.
- That leaves 26 rows from 25 decisions (25-ORD-064 gives two, one for each receipt time the AG names). Each row was labelled from the AG's own sentence, quoted in the `said` field of `eval/clock-heldout-ag.json`.
- Where the AG names a deadline, the row checks `dueDate`. Where the AG says "date D was the Nth business day after receipt", the row checks the count between the two dates directly, so no row depends on our own subtraction.
- The labels were committed (0d664af) before the clock ran on them. The clock is v2 exactly as committed in f10b1c3 and was not changed after the run.

Rerun: `node --no-warnings eval/score-clock-heldout.js`.

## Misses

| Decision | AG | Clock v2 | Direction | Why |
|---|---|---|---|---|
| 24-ORD-109 | Apr 4 2024 is 5 business days after Mar 28 | 4 | **later than the AG** | The AG counted Good Friday, Mar 29 2024, as a business day. v2 skips Good Friday. |
| 24-ORD-256 | Mar 29 2024 is 7 business days after Mar 20 | 6 | **later than the AG** | Same day, Good Friday 2024. |
| 25-ORD-045 | Jan 9 2025 is the 10th business day after Dec 20 2024 | 12 | earlier than the AG | The Governor's extra days for Christmas 2024 and New Year 2025 are not in the table (only 2025 to 2027 are). |

A count row where the clock finds fewer business days than the AG means the clock would give a later deadline across the same dates. That's the unsafe direction.

## What this means

Good Friday is another day the AG has counted both ways. 26-ORD-214 (2026) calls it "a legal holiday" and moved a receipt date past it. 24-ORD-109 and 24-ORD-256 (2024) count it as a business day, and KRS 18A.190(1)(c) closes state offices for half of it. v2 chose to skip it after seeing only 26-ORD-214. That breaks v2's own rule of taking the earlier deadline when the AG has gone both ways. The fix is to count Good Friday as a business day. It is **not applied here**, because changing the clock after seeing this set would turn the set into training data. Apply it only together with a new held-out check.

## Old clock on the same set

Clock v1 (KRS 2.110 dates, no receipt rule) scores 20 of 26 here, and all 6 of its misses are earlier than the AG: the after-hours rows it cannot take as input (25-ORD-064 after hours, 25-ORD-277, 26-ORD-387), presidential election day 2024 (25-ORD-313), the observed Jul 3 2026 (26-ORD-361), and 25-ORD-045. None of the KRS 2.110-only days that made v1 run late fall inside these 26 windows, so this set does not retest that bug.
