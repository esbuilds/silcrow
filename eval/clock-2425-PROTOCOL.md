# Clock on 2024 and 2025 AG decisions, pre-registered 2026-12-15

Purpose: a bigger outside test of the deadline clock. The fresh test (6 of 6) and the 2023 backfill (3 of 3) are small. This walks every decision on the Attorney General's 2024 and 2025 indexes. It follows `clock-fresh-PROTOCOL.md` and `clock-backfill-PROTOCOL.md`, with an outside model doing the labeling and a script checking every quote.

This file, `eval/clock-2425-fetch.mjs`, `eval/clock-2425-label.mjs` and `eval/clock-2425-check.mjs` are committed before any decision is labeled.

## What's frozen

- The clock: `src/clock/kentucky.js` and `src/clock/ky-holidays.js`, at the hashes in `eval/clock-fresh.sha256`. Neither is edited for this test, before or after the run.
- The scorer: `eval/score-clock-heldout.js` as committed today.
- No tuning. One run. Every miss is printed and reported, and no miss is fixed and rerun on this set.

## Which decisions

Every PDF linked from these two indexes, fetched once by `eval/clock-2425-fetch.mjs`:

- https://www.ag.ky.gov/Resources/orom/2024-OROM/Pages/default.aspx (on 2026-12-15 it links 24-ORD-001 to 24-ORD-278)
- https://www.ag.ky.gov/Resources/orom/Pages/2025-OROM.aspx (25-ORD-001 to 25-ORD-422)

The fetcher stores each PDF's SHA-256 in `eval/clock-2425/inventory.json`, so anyone can fetch the same files and compare.

Excluded before labeling, and counted: any decision whose number appears in `ag-cases.json`, `clock-heldout-ag.json`, `clock-cases.json` or `clock-heldout.json`. Those were used to build or check the clock already.

## Finding candidates

The same fixed text filter as the 2023 backfill. Each PDF goes through `pdftotext -layout`; whitespace is collapsed; the text is split into sentences. A decision is a candidate when at least one sentence names a month and also matches, ignoring case:

`\bdue\b(?! to\b| process)` or `deadline` or `fifth business day` or `fifth day` or `respond(ed)? by` or `on or before`

Non-candidates are counted, not read. The filter knows nothing about what the clock would say.

## Labeling

Gemini (`gemini-4-argon` on Vertex AI, temperature 0) reads each candidate's full text, one decision per call, with the instructions in `ASK` in `eval/clock-2425-label.mjs`. They carry the backfill's row rules:

- A row needs the Attorney General's own statement of both the date the agency received the request (or the date it was sent, when the AG says it was deemed received later) and the date the first response under KRS 61.880(1) or KRS 197.025(7) was due.
- `said` is copied exactly from the decision: the sentence or sentences that carry both dates.
- After hours, weekend or closed-day requests deemed received later: `received` is the send date and `afterHours` is `true`.
- Skipped: a deadline an agency set for itself under KRS 61.872(5), any deadline other than the first response, a business-day count without a due date, a due date without a received date, and dates only a party asserts.
- At most two rows per decision. Dates are copied, never computed.

Row shape: `{"ord", "agency", "kind": "due", "received", "afterHours", "due", "said"}`, as in `clock-fresh-ag.json`.

Gemini never sees the clock, its code or its output.

## Checking the rows

`eval/clock-2425-check.mjs` drops any row that fails one of these, and prints each drop with its reason:

1. `said` appears verbatim in that decision's `pdftotext -layout` output, after collapsing runs of whitespace to one space in both. Nothing else is normalized.
2. The received date and the due date each appear in `said` as month name and day (for example "May 22").
3. The due date is after the received date, and the received date falls in 2024 or later. The clock's holiday table starts in 2024; 2023 has its own backfill.

The pdftotext output of every decision that keeps a row is committed under `eval/clock-2425/txt/`, so the verify job can rerun check 1 without fetching anything.

## Freezing and scoring

1. The checked rows go to `eval/clock-2425-ag.json`. `eval/clock-2425.sha256` gets the SHA-256 of the two clock files and of the rows. Commit both, with the rows hash in the message. This is the answer key commit.
2. Then, once: `shasum -a 256 -c eval/clock-2425.sha256` (OK for all three), then `node --no-warnings eval/score-clock-heldout.js eval/clock-2425-ag.json`.
3. `eval/results/2026-12-15-clock-2425.md`: the score line exactly as printed, every miss with its quote, counts at each stage (decisions fetched, excluded, candidates, rows proposed, rows dropped and why, rows kept), and the commit hashes.

## Reporting

- "N of M (k later than the AG)" in the README clock table, whatever it is, with every miss named.
- Expect a few dozen rows, not hundreds. If M is under 10, say so.
- Known before the run: the clock's table has the Governor's extra closing days only from late 2025 on. A 2024 decision that turns on one of those days can come out earlier than the AG. Earlier is the safe direction; later misses are counted separately.
- Limits: the filter can miss decisions that state a due date in other words; the labeler is a model, and the quote and date checks guard what it copies, not what it skips.

## Amendment 1, 2026-12-15, before any row was proposed

The first labeling run hit HTTP 429 on 29 of 36 calls and proposed no rows (`eval/clock-2425/labeling-attempt1-rate-limited.json`; the other 7 decisions gave no row). A second run, with waits between retries, got only 429s for 12 minutes, and a seven-word test prompt to `gemini-4-argon` got 429 too: this project's quota for the model was spent. We chose to go on rather than wait.

The labeler is now **gpt-oss-120b** (OpenAI's open-weight model on Vertex AI, temperature 0), with the same `ASK` text, the same candidates and the same checks. `--model gemini` runs the original labeler; if Gemini's quota returns before the deadline, its rows may be reported as a second opinion, but the frozen key is gpt-oss-120b's. No row from any model had been seen when this was written.

## Amendment 2, 2026-12-15, before any scoring

gpt-oss-120b proposed 2 rows from the 36 candidates, and both passed the three automated checks. Both break the written row rules: each quotes a deadline the agency set for itself under KRS 61.872(5), which "What makes a row" says to skip.

- 24-ORD-094: "...citing KRS 61.872(5) ... advising the Appellant that a response would be issued on or before March 1, 2024."
- 25-ORD-046: "...the University responded and notified the Appellant that it would 'follow up no later than' January 7, 2025, 'with a response or give [the Appellant] a detailed explanation of the delay...'"

Both are dropped under that rule, which leaves no rows, so nothing is scored and `eval/clock-2425.sha256` is not written. The clock was not run on either row. The other 34 candidates' skip reasons were read and none looked like a wrong skip; 24-ORD-053 states a business-day count ("nine business days") but no due date, which this protocol doesn't take.
