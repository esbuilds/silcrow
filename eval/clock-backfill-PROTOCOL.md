# Backfill clock test, pre-registered 2026-11-19

Purpose: score clock v2.1 on Attorney General decisions that no version of the clock was built from or checked against. The training file (`ag-cases.json`) and both held-out files cover decisions numbered 24, 25 and 26 only. The fresh test (`clock-fresh-PROTOCOL.md`) can't run until December 14. This one looks backward to 2023 and runs today.

This file was written and committed before any 2023 decision was opened.

## What's frozen

- The clock: `src/clock/kentucky.js` and `src/clock/ky-holidays.js`, at the hashes in `eval/clock-fresh.sha256`. Neither file is edited for this test, before or after.
- No tuning. One run. Whatever the score is, it gets reported, and no miss is fixed in v2.1 and rerun on this set.

## Which decisions

The index at https://www.ag.ky.gov/Resources/orom/2023-OROM/Pages/default.aspx, fetched 2026-11-19, links 338 files named `23-ORD-*.pdf`, the first being 23-ORD-001 and the last 23-ORD-350. They're walked in the order the index lists them. Labeling stops at 30 rows or at the end of the index, whichever comes first. If it stops at 30, the results file names the last decision read.

## Finding candidates

Reading 338 decisions by eye isn't practical, so a fixed text filter picks the ones to read. Each PDF is converted with `pdftotext -layout`, whitespace is collapsed, and the text is split into sentences. A decision is a candidate when at least one sentence names a month and also matches, ignoring case:

`\bdue\b(?! to\b| process)` or `deadline` or `fifth business day` or `fifth day` or `respond(ed)? by` or `on or before`

The labeler reads those sentences with the two sentences before each. A decision that never matches is not read and is counted, not listed. The filter can miss a decision that states a due date in other words. That shrinks the set; it doesn't pick winners, because the filter knows nothing about what the clock would say.

## What makes a row

A candidate becomes a row only if the Attorney General, in the decision's own words, states both:

- the date the agency received the request (or the date it was sent, when the decision says it was deemed received later), and
- the date the agency's response under KRS 61.880(1) (or KRS 197.025(7), the same five-day count) was due.

Row: `{"ord", "agency", "kind": "due", "received", "afterHours", "due", "said"}`, the shape of the `due` rows in `clock-heldout-ag.json`.

Rules:

- `said` quotes the decision. No row without a quote that carries both dates, or two quoted sentences that do.
- If the decision says the request came after hours, on a weekend or on a closed day and was deemed received on a later day, `received` is the date it was sent and `afterHours` is `true`. Otherwise `afterHours` is `false`.
- Only the Attorney General's own statement counts. A due date that only a requester or an agency asserts, and the decision doesn't adopt, is skipped.
- Skipped: a deadline the agency set for itself under KRS 61.872(5), a deadline for anything other than the first response (an appeal, a supplemental response, a fee), a decision that gives a business-day count but no due date, and a due date given without a received date.
- If the year isn't written next to a date, it's taken from the nearest dated sentence in the same decision, and the row says so in a `note`.
- One decision gives at most two rows, one per request.
- Every candidate that doesn't become a row is listed under "Skipped" in the results file with a few words on why.
- The labeler doesn't run the clock, or work out any due date by counting, while labeling. Dates are copied from the decision.

Disclosure: the labeler had read `src/clock/kentucky.js` and `src/clock/ky-holidays.js` before labeling, to write the injection test and this protocol. The copy-only rule and the quote on every row are the guard against that.

## The holiday set

The clock's built-in set (`KY_HOLIDAYS.dates`) starts in 2024. The scorer adds `holidaysFor(y)` for every year `y` from 2022 through 2024, using the function `ky-holidays.js` already exports. 2022 is there because the first 2023 decisions are about requests made late in 2022. Nothing else is added.

Known before the run: the Governor's extra days for 2022 and 2023 (the days after Thanksgiving, and the days around Christmas and New Year's) aren't in the clock's table, which only has them from late 2025 on. So misses where the clock is **earlier** than the Attorney General are expected around those days. An early miss tells the clerk to answer sooner than the law requires. A **later** miss is the unsafe kind, and it's counted separately.

## Order of operations

1. Commit this protocol.
2. Label into `eval/clock-backfill-ag.json`.
3. Write `eval/clock-backfill.sha256` with the SHA-256 of the two clock files and of the labels. Commit the labels and the hash file together, with the labels hash in the commit message. This is the answer key commit.
4. Only then write `eval/score-clock-backfill.js`. It may be tried on `eval/clock-heldout-ag.json`, where the answer is already public (25 of 26), to check that it runs. It isn't pointed at the backfill labels until step 5.
5. `shasum -a 256 -c eval/clock-backfill.sha256` (must say OK for all three files), then `node --no-warnings eval/score-clock-backfill.js`, once. It writes `eval/results/2026-11-19-clock-backfill.md`.
6. Commit the scorer and the results file.

## Reporting

- "N of M (k later)" goes in the README clock table, whatever it is, with every miss named in the results file next to its quote.
- If M is under 10, the README says so next to the score.
- This is a backfill, a test on older decisions. It isn't the fresh test, and it doesn't replace it.
