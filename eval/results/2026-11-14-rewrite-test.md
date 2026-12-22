# Rewrite kill test for the ranking rule (2026-11-14)

Result: **pass**. With each request reworded by someone who had not seen the corpus, 63 of 64 responsive records landed in the first ten, and 1 of 64 landed in the score-0 group.

## Why this test

The ranking rule (`3*kw + title + wi + sib`) was written by the same author who wrote the request texts, the page titles and the work item summaries, with all eight request texts in view. Its headline (25 of 25 labeled, 7 of 7 held-out in the first ten) could just be that author's vocabulary matching itself. This test changes only the request wording.

## Method

1. A node one-liner printed only the `requestText` of each request in `eval/labels.json` and `eval/heldout.json`. Those 8 strings, and nothing else, went to a fresh model session with no tools, which wrote two plain-language rewrites of each "the way an ordinary member of the public might phrase the same request". The rewrites are in `eval/rewrites.json`. They were saved before anyone on this run read the ranking memo or code.
2. `eval/rank/rank.mjs` and `eval/rank/lib.mjs` are copies of our earlier development scripts (not in this repo). Two changes only: `ROOT` points at this repo, and `REWRITE=0|1` swaps each request's text for that rewrite. Scope, labels, recorded keyword hits, the stopword list, the stemmer, the weights and the tie-break are unchanged.
3. The frozen rule ran once per rewrite set: `REWRITE=0 node eval/rank/rank.mjs labels`, then `heldout`, then the same with `REWRITE=1`.

## Pass criteria (set before the run)

- At least 9 in 10 responsive records in the first ten, across all 16 rewrites.
- At most 1 in 10 responsive records in the score-0 group.

## Numbers

| Request text | Set | Responsive in first 10 | Responsive in score-0 group | Precision at 5 | Last-rank sum |
|---|---|---|---|---|---|
| Original | labeled (6) | 25 of 25 | 0 of 25 | 21 of 30 | 32 of 155 |
| Original | held-out (2) | 7 of 7 | 0 of 7 | 7 of 10 | 9 of 36 |
| Rewrite A | labeled (6) | 25 of 25 | 0 of 25 | 21 of 30 | 34 of 155 |
| Rewrite A | held-out (2) | 7 of 7 | 0 of 7 | 7 of 10 | 10 of 36 |
| Rewrite B | labeled (6) | 24 of 25 | 1 of 25 | 22 of 30 | 57 of 155 |
| Rewrite B | held-out (2) | 7 of 7 | 0 of 7 | 7 of 10 | 10 of 36 |
| **Both rewrites** | **all 16** | **63 of 64** | **1 of 64** | 57 of 80 | |
| Request text zeroed (floor) | labeled (6) | 19 of 25 | 12 of 25 | 17 of 30 | 134 of 155 |

Ties that survive the tie-breakers are scored pessimistically (non-responsive first), as in the original run.

## The one miss

R2 rewrite B ("...change orders, inspection notes, and the bills.") puts P205, "Q3 contractor invoices", last of 33 with score 0. The original request said "invoices"; the rewrite said "bills". The page's only work item is W07, "Contractor invoice reconciliation, Q3", which also says invoice. No keyword hit, no shared word, no sibling evidence, so nothing lifts it. This is the floor case in miniature: when the requester's words and the agency's words don't meet, the rule has nothing to go on.

## Limits

- The rewriter was asked to keep the same ask, so topic nouns survive (Elm Street, SecureEntry, permit portal, snow plows, fuel cards). A real requester usually names the topic too, but one who doesn't would push results toward the floor row.
- R2 rewrite A is close to the original wording. Rewrite B for every request is the more distant one, and it's where the miss happened.
- 16 rewrites of 8 requests on a corpus we wrote. 63 of 64 is compatible with a real miss rate several times higher.
- The floor (19 of 25 in the first ten, 12 of 25 in the score-0 group with request text zeroed) is the number to print next to the headline. The score-0 group is not safe to skip.

## Decision

Build the ranking as ordering only: no score shown, no hidden or collapsed group, no bulk decide, nothing pre-decided.
