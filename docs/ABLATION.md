# Search ablation: keyword, graph, both

Which search finds the records, and what each one costs the clerk in pages to read. Every number below is printed by `eval/score.js` from search results frozen on 2026-11-14 (`eval/results/2026-11-14-labels.json`, `eval/results/2026-11-14-heldout.json`). No search was rerun for this page, and nothing was tuned.

Three answer keys score the same results:

- **gpt-oss-120b** (OpenAI's open-weight model), labeled blind and frozen by hash before scoring. This is the pre-registered answer key (`eval/search-outside-PROTOCOL.md`).
- **Claude**, a second outside labeler, labeled the same way and frozen in its own commit. Claude is the model family we built with, so weigh it as a second opinion.
- **Ours.** We wrote the corpus and these labels, so read them with that in mind.

The corpus is seeded and fictional: 6 custodians, 42 work items, 66 short Confluence pages, 6 labeled requests (R1 to R6) and 2 held-out requests (H1, H2).

## Labeled requests, R1 to R6

| Arm | Recall, gpt-oss key | Recall, Claude key | Recall, our key | Precision, gpt-oss key | Pages the clerk reviews |
|---|---|---|---|---|---|
| Keyword (the requester's phrase) | 8 of 16 | 7 of 23 | 8 of 25 | 8 of 10 | 10 |
| Teamwork Graph | 14 of 16 | 22 of 23 | 23 of 25 | 14 of 151 | 151 |
| Both, as the panel runs them | all 16 | 23 of 23 | 25 of 25 | 16 of 155 | 155 |

## Held out, H1 and H2

| Arm | Recall, gpt-oss key | Recall, Claude key | Recall, our key | Precision, gpt-oss key | Pages the clerk reviews |
|---|---|---|---|---|---|
| Keyword | 3 of 7 | 2 of 6 | 3 of 7 | 3 of 4 | 4 |
| Teamwork Graph | 6 of 7 | 6 of 6 | 6 of 7 | 6 of 34 | 34 |
| Both | 7 of 7 | 6 of 6 | 7 of 7 | 7 of 36 | 36 |

"Pages the clerk reviews" is every page the arm returns, the denominator of precision. Each one needs a relevance decision before the request can resolve.

## What it shows

- Keyword search alone missed half the responsive pages on the outside key (8 of 16). The pages it missed don't use the requester's words.
- The graph found most of them, and both searches together missed none on any of the three keys.
- The cost is reading. On the labeled set, both searches return 155 page hits across six requests, about 26 a request, and 139 of them aren't responsive on the outside key. Keyword search alone returns 10. Silcrow's answer to that is ordering and drafting, not a smaller search: the panel ranks the records, and the drafts propose a decision for each, which the clerk accepts or changes. The drafts' own limits are in [LIMITS.md](../LIMITS.md#drafts).
- Keyword search still earns its place: it found P102 and P405 on the labeled set and P705 held out, which the graph didn't, because no work item links those pages.

## Rerun it

```
shasum -a 256 -c eval/search-outside.sha256 eval/search-outside-claude.sha256
node --no-warnings eval/score.js eval/results/2026-11-14-labels.json eval/search-outside-labels.json
node --no-warnings eval/score.js eval/results/2026-11-14-heldout.json eval/search-outside-heldout.json
node --no-warnings eval/score.js eval/results/2026-11-14-labels.json eval/search-outside-labels-claude.json
node --no-warnings eval/score.js eval/results/2026-11-14-heldout.json eval/search-outside-heldout-claude.json
node --no-warnings eval/score.js eval/results/2026-11-14-labels.json eval/labels.json
node --no-warnings eval/score.js eval/results/2026-11-14-heldout.json eval/heldout.json
```

Each command prints a table per request and an "all" row; the tables above are the "all" rows. Run on Dec 15, 2026: all six hashes OK. Per-request tables and the pages the keys disagree on: [eval/results/2026-12-15-search-outside.md](../eval/results/2026-12-15-search-outside.md).
