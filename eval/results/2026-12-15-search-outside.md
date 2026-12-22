# Search against an outside answer key, run 2026-12-15

Protocol: `eval/search-outside-PROTOCOL.md` (bd06ee2), with Amendment 1 (3184184). The key is gpt-oss-120b's (OpenAI's open-weight model on Vertex AI, temperature 0), labeled blind: it saw each request's text and all 111 seeded records under shuffled ids, never our code, graph links or labels. Gemini was planned as the key, but every Gemini call got HTTP 429 (quota spent); see the amendment. Key frozen in ed6e35e before scoring. One scoring run, no tuning.

## Result

| Set | Graph | Keyword | Either |
|---|---|---|---|
| Labeled requests R1 to R6, outside key | **14 of 16 (88%)** | 8 of 16 (50%) | all 16 |
| Same, our key (for comparison) | 23 of 25 (92%) | 8 of 25 (32%) | 25 of 25 |
| Held out H1, H2, outside key | 6 of 7 | 3 of 7 | 7 of 7 |
| Same, our key | 6 of 7 | 3 of 7 | 7 of 7 |

On the outside key the graph found 8 responsive records keyword search missed, keyword found 2 the graph missed, and both found 6 (R1 to R6). The graph's lead over keyword is 38 points on the outside key and 60 on ours. The pre-registered check (a pause for review under 30 points) was not triggered.

## Where the keys disagree

Over every page and request pair (66 pages, 8 requests, 528 pairs) the outside key and ours agree on 519 (Cohen's kappa 0.83). The outside key marked no page responsive that we didn't. The 9 differences are all pages we marked responsive and gpt-oss-120b didn't:

| Request | Page | gpt-oss-120b's reason |
|---|---|---|
| R1 | P104 Health check change record | Not about permit portal outage |
| R1 | P105 Hosting vendor call, September 17 | Vendor call not explicitly about permit portal outage |
| R2 | P202 Parcel 14-0932 change order | Change order for parcel, not Elm Street. |
| R2 | P203 Storm sewer GIS layer notes | Discusses storm sewer but not Elm Street. |
| R2 | P204 Inspector notes, Parcel 14-0932 | Inspection of parcel culvert, not Elm Street. |
| R2 | P205 Q3 contractor invoices | Invoices for culvert work not tied to Elm Street. |
| R3 | P303 Separated staff access audit, October | Separated staff access audit, vendor not identified as SecureEntry |
| R3 | P304 Vendor penalty memo | Vendor penalty memo does not specify SecureEntry |
| R4 | P402 Corridor retiming field notes | Does not mention Main Street signal timing |

All 9 are pages keyword search missed and the graph found. Two readings, and we can't settle which is right from this run:

- The pages are borderline, and an outside reader would leave them out. Then the graph's lead is 38 points, not 60.
- A labeler that reads only a page's own text can't know that a page about Parcel 14-0932 is the Elm Street drainage job; the work item link that says so is what the graph follows. A key built that way can't credit a record for a connection its text doesn't state, which is the kind of record the graph exists to find.

## Records other than pages (labeled, not scored)

The scored result files list pages only. gpt-oss-120b also marked these work items and emails responsive: R1 W01, W04; R3 W08, W09; R4 W11, W12, MAIL-2026-0303-1, MAIL-2026-0921-1; R5 W14, W15, W16; R6 W17, W18; H1 W19, W20; H2 W22. It marked the third email (MAIL-2026-1103-1, controller firmware) not responsive to R4, as the seed intends.

## Second labeler (amendment 2)

Gemini never ran (HTTP 429 throughout). The second labeler is Claude (`claude-opus-5-5`, Anthropic API), labeled blind with the same instructions and records, frozen in 551700e before scoring. Claude helped build Silcrow; the labeler call never saw our code, graph links or labels, but weigh that it is the same model family the builders used.

| Set | Graph | Keyword | Either |
|---|---|---|---|
| Labeled R1 to R6, Claude's key | 22 of 23 | 7 of 23 | all 23 |
| Held out H1, H2, Claude's key | 6 of 6 | 2 of 6 | all 6 |

Agreement over every page and request pair (528):

| Pair | Agree | Cohen's kappa |
|---|---|---|
| gpt-oss-120b and Claude, the two outside labelers | 518 | 0.80 |
| gpt-oss-120b and our key | 519 | 0.83 |
| Claude and our key | 525 | 0.95 |

The ten pages the two outside labelers split on: Claude marks responsive eight of the nine pages gpt-oss-120b left out (P104, P105, P202, P204, P205, P303, P304, P402), and leaves out two that gpt-oss-120b marked (P102 for R1, P705 for H1), both as generic guidance rather than records about the subject. gpt-oss-120b's key stays the answer key, as pre-registered; Claude's is a second opinion.

## Score lines as printed

```
$ shasum -a 256 -c eval/search-outside.sha256
eval/search-outside-raw.json: OK
eval/search-outside-labels.json: OK
eval/search-outside-heldout.json: OK

$ node --no-warnings eval/score.js eval/results/2026-11-14-labels.json eval/search-outside-labels.json
| Request | Method | Recall (responsive found) | Precision (found that are responsive) | Missed | Non-responsive found |
|---|---|---|---|---|---|
| R1 | graph | 2 of 3 | 2 of 34 | P102 | 32 |
| R1 | keyword | 2 of 3 | 2 of 2 | P103 | 0 |
| R1 | union | 3 of 3 | 3 of 35 | none | 32 |
| R2 | graph | 1 of 1 | 1 of 32 | none | 31 |
| R2 | keyword | 1 of 1 | 1 of 2 | none | 1 |
| R2 | union | 1 of 1 | 1 of 33 | none | 32 |
| R3 | graph | 2 of 2 | 2 of 23 | none | 21 |
| R3 | keyword | 1 of 2 | 1 of 1 | P302 | 0 |
| R3 | union | 2 of 2 | 2 of 23 | none | 21 |
| R4 | graph | 2 of 3 | 2 of 11 | P405 | 9 |
| R4 | keyword | 2 of 3 | 2 of 3 | P403 | 1 |
| R4 | union | 3 of 3 | 3 of 13 | none | 10 |
| R5 | graph | 4 of 4 | 4 of 26 | none | 22 |
| R5 | keyword | 1 of 4 | 1 of 1 | P502, P503, P504 | 0 |
| R5 | union | 4 of 4 | 4 of 26 | none | 22 |
| R6 | graph | 3 of 3 | 3 of 25 | none | 22 |
| R6 | keyword | 1 of 3 | 1 of 1 | P602, P603 | 0 |
| R6 | union | 3 of 3 | 3 of 25 | none | 22 |
| all | graph | 14 of 16 | 14 of 151 | P102, P405 | 137 |
| all | keyword | 8 of 16 | 8 of 10 | P103, P302, P403, P502, P503, P504, P602, P603 | 2 |
| all | union | 16 of 16 | 16 of 155 | none | 139 |

Responsive records by which search found them: graph only 8, both 6, keyword only 2, neither 0.

$ node --no-warnings eval/score.js eval/results/2026-11-14-heldout.json eval/search-outside-heldout.json
| Request | Method | Recall (responsive found) | Precision (found that are responsive) | Missed | Non-responsive found |
|---|---|---|---|---|---|
| H1 | graph | 3 of 4 | 3 of 12 | P705 | 9 |
| H1 | keyword | 2 of 4 | 2 of 2 | P702, P703 | 0 |
| H1 | union | 4 of 4 | 4 of 13 | none | 9 |
| H2 | graph | 3 of 3 | 3 of 22 | none | 19 |
| H2 | keyword | 1 of 3 | 1 of 2 | P802, P803 | 1 |
| H2 | union | 3 of 3 | 3 of 23 | none | 20 |
| all | graph | 6 of 7 | 6 of 34 | P705 | 28 |
| all | keyword | 3 of 7 | 3 of 4 | P702, P703, P802, P803 | 1 |
| all | union | 7 of 7 | 7 of 36 | none | 29 |

Responsive records by which search found them: graph only 4, both 2, keyword only 1, neither 0.
```

Claude's key:

```
$ shasum -a 256 -c eval/search-outside-claude.sha256   (all three OK)
$ node --no-warnings eval/score.js eval/results/2026-11-14-labels.json eval/search-outside-labels-claude.json
| Request | Method | Recall (responsive found) | Precision (found that are responsive) | Missed | Non-responsive found |
|---|---|---|---|---|---|
| R1 | graph | 4 of 4 | 4 of 34 | none | 30 |
| R1 | keyword | 1 of 4 | 1 of 2 | P103, P104, P105 | 1 |
| R1 | union | 4 of 4 | 4 of 35 | none | 31 |
| R2 | graph | 4 of 4 | 4 of 32 | none | 28 |
| R2 | keyword | 1 of 4 | 1 of 2 | P202, P204, P205 | 1 |
| R2 | union | 4 of 4 | 4 of 33 | none | 29 |
| R3 | graph | 4 of 4 | 4 of 23 | none | 19 |
| R3 | keyword | 1 of 4 | 1 of 1 | P302, P303, P304 | 0 |
| R3 | union | 4 of 4 | 4 of 23 | none | 19 |
| R4 | graph | 3 of 4 | 3 of 11 | P405 | 8 |
| R4 | keyword | 2 of 4 | 2 of 3 | P402, P403 | 1 |
| R4 | union | 4 of 4 | 4 of 13 | none | 9 |
| R5 | graph | 4 of 4 | 4 of 26 | none | 22 |
| R5 | keyword | 1 of 4 | 1 of 1 | P502, P503, P504 | 0 |
| R5 | union | 4 of 4 | 4 of 26 | none | 22 |
| R6 | graph | 3 of 3 | 3 of 25 | none | 22 |
| R6 | keyword | 1 of 3 | 1 of 1 | P602, P603 | 0 |
| R6 | union | 3 of 3 | 3 of 25 | none | 22 |
| all | graph | 22 of 23 | 22 of 151 | P405 | 129 |
| all | keyword | 7 of 23 | 7 of 10 | P103, P104, P105, P202, P204, P205, P302, P303, P304, P402, P403, P502, P503, P504, P602, P603 | 3 |
| all | union | 23 of 23 | 23 of 155 | none | 132 |

Responsive records by which search found them: graph only 16, both 6, keyword only 1, neither 0.

$ node --no-warnings eval/score.js eval/results/2026-11-14-heldout.json eval/search-outside-heldout-claude.json
| Request | Method | Recall (responsive found) | Precision (found that are responsive) | Missed | Non-responsive found |
|---|---|---|---|---|---|
| H1 | graph | 3 of 3 | 3 of 12 | none | 9 |
| H1 | keyword | 1 of 3 | 1 of 2 | P702, P703 | 1 |
| H1 | union | 3 of 3 | 3 of 13 | none | 10 |
| H2 | graph | 3 of 3 | 3 of 22 | none | 19 |
| H2 | keyword | 1 of 3 | 1 of 2 | P802, P803 | 1 |
| H2 | union | 3 of 3 | 3 of 23 | none | 20 |
| all | graph | 6 of 6 | 6 of 34 | none | 28 |
| all | keyword | 2 of 6 | 2 of 4 | P702, P703, P802, P803 | 2 |
| all | union | 6 of 6 | 6 of 36 | none | 30 |

Responsive records by which search found them: graph only 4, both 2, keyword only 0, neither 0.
```
