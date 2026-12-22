# Fresh clock test, pre-registered 2026-11-18

Purpose: give clock v2.1 its first independent score. v2.1 was changed after seeing `clock-heldout-ag.json`, so that set is spent (README, Clock).

## What's frozen today

- The clock: `src/clock/kentucky.js` and `src/clock/ky-holidays.js`. SHA-256 of both is in `eval/clock-fresh.sha256`. If either file changes before the run, the run is void and gets reported as void.
- The scorer: `eval/score-clock-heldout.js` as committed today.
- No tuning. Whatever the score is, it gets reported. A miss is never fixed in v2.1 and rerun on this set.

## Which decisions

Every Kentucky AG decision numbered **26-ORD-506 or 26-OMD-506 and later**, listed on https://www.ag.ky.gov/Resources/orom/Pages/2026-OROM.aspx by the end of **Friday, December 11, 2026**.

On 2026-11-18 the index ended at 26-ORD-505 (Nov 5) and `26-ORD-506.pdf` returned 404, so the set is empty today. Nothing in it has been seen by anyone working on the clock.

A decision becomes a row only if its text states one of:

- **due**: the date the agency received the request (or was deemed to receive it) and the date its response was due. Row: `{"ord", "agency", "kind": "due", "received", "afterHours", "due", "said"}`.
- **count**: two dates and the number of business days between them as the AG counted them. Row: `{"ord", "agency", "kind": "count", "received", "date", "n", "said"}`.

Labeling rules, matching `clock-heldout-ag.json`:

- `said` quotes the decision's own sentence(s). No row without a quote.
- If the decision says the request came after hours, on a weekend or on a closed day and was deemed received later, set `received` to the date the requester sent it and `afterHours: true` (see 26-ORD-387 in `clock-heldout-ag.json`). Otherwise `afterHours: false`.
- A decision that gives no due date and no business-day count is skipped, and its number is listed under "Skipped" in the results file with one word on why.
- One decision can give at most two rows (one per request if it covers two).
- The labeler doesn't run the clock, open `src/clock/`, or compute any date while labeling.

## Order of operations

1. Label every qualifying decision into `eval/clock-fresh-ag.json`.
2. `shasum -a 256 eval/clock-fresh-ag.json >> eval/clock-fresh.sha256`, then commit both files. Put the labels hash in the commit message. This is the answer key commit.
3. Only then: `shasum -a 256 -c eval/clock-fresh.sha256` (must say OK for all three files), then `node --no-warnings eval/score-clock-heldout.js eval/clock-fresh-ag.json`.
4. Write `eval/results/<date>-clock-fresh.md`: the score line exactly as printed, every miss with its quote, the skipped list, and the commit hashes for steps 2 and 3. Commit.

Target run: Monday, December 14, 2026, so the number can go in the README and video before Dec 22.

## Reporting

- Report "N of M, K later than the AG" whatever it is, in the README Clock section and the beat 11 card.
- If M is under 10, say so next to the score.
- If K is more than 0, the README and video say which decisions and which days, as they do for Good Friday 2024 today.
- Never call this set "held-out" for v2 or v1. It scores v2.1 only.
