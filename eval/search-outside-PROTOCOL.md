# Search against an outside answer key, pre-registered 2026-12-15

Purpose: the README's search numbers (graph 23 of 25 and keyword 8 of 25; held out, graph 6 of 7 and keyword 3 of 7) are scored against labels we wrote (`eval/labels.json`, `eval/heldout.json`). This run scores the same frozen search results against labels written by outside models that never see our code, our graph links or our labels.

This file and `eval/search-outside-label.mjs` are committed before any labeling call. Commit order is the evidence.

## What's frozen

- The search results being scored: `eval/results/2026-11-14-labels.json` (R1 to R6) and `eval/results/2026-11-14-heldout.json` (H1, H2), as committed on 2026-11-14. No new search run.
- The scorer: `eval/score.js` as committed today.
- The labeler script and its instructions: `eval/search-outside-label.mjs` as committed with this file.

## Requests

All eight: R1 to R6 (the labeled set behind 23 of 25) and H1, H2 (held out). The labeler gets only each request's `requestText`. It does not get our `keywordPhrase`, `scope` or `responsive` list.

## Corpus

Every record the seed writes, with its full text, 111 in all:

- 42 Jira work items from `src/seed/corpus.json`: summary, assignee, reporter, and the seeded comments in `src/seed/comments.js`.
- 66 Confluence pages from `src/seed/corpus.json`: title and body. The `linksFrom` and `remoteLinkFrom` fields (graph links) are removed.
- 3 emails from `MAIL_THREADS` in `src/connector/fixtures.js`: date, custodian and text. The work item each is attached to is removed.

Records are shown under opaque ids (`D001` to `D111`) in an order fixed by SHA-256 of the record ref, so the ref numbering (P101 to P105 for R1, and so on) can't hint at the answer. The script maps ids back to refs after labeling.

All data is the fictional City of Ashford seed. Nothing else is sent.

## Labelers

1. **Gemini** (`gemini-4-argon` on Vertex AI, temperature 0). This is the answer key.
2. **gpt-oss-120b** (OpenAI's open-weight model on Vertex AI, temperature 0). Second opinion, scored the same way, and used to report agreement.

Each gets one call per request with the full corpus. It must return, for every record, `responsive` true or false and a one-line reason. A reply that doesn't parse or doesn't cover every id exactly once is retried, up to three calls; that is a format repair, not a second opinion, and the results file records how many calls each request took. If a labeler still fails a request, that request is reported as unlabeled for that model.

The instructions are the `ASK` text in the script, quoted in full in the results file.

## Freezing

After both labelers run, and before any scoring:

1. The script writes `eval/search-outside-raw.json` (every verdict and reason, both models), `eval/search-outside-labels.json` (R1 to R6) and `eval/search-outside-heldout.json` (H1, H2) from Gemini's verdicts, and the same two for gpt-oss with a `-gptoss` suffix. The label files have the shape of `eval/labels.json`.
2. `shasum -a 256` of all five goes into `eval/search-outside.sha256`. Commit, with the hashes in the message. This is the answer key commit.

## Scoring

Only pages appear in the frozen result files, so only page verdicts are scored. Work item and email verdicts are reported, not scored.

One run, no tuning:

```
shasum -a 256 -c eval/search-outside.sha256
node --no-warnings eval/score.js eval/results/2026-11-14-labels.json eval/search-outside-labels.json
node --no-warnings eval/score.js eval/results/2026-11-14-heldout.json eval/search-outside-heldout.json
```

and the same two with the `-gptoss` files. Results go in `eval/results/2026-12-15-search-outside.md`: every score line as printed, the misses, how often the two models agreed on a page (raw agreement and Cohen's kappa over every page and request pair), and where each model's key differs from ours.

## Reporting

- Whatever comes out is reported. A miss is never fixed and rerun on this key.
- If graph recall minus keyword recall on Gemini's key (R1 to R6) is less than half of what it is on our key (92% minus 32%, so under 30 points), the result is reviewed before the README or Devpost changes, and we decide whether it headlines or goes in LIMITS.
- Limits that get stated with the number: 111 short fictional records; the labelers are language models, not records officers; two models, one call each per request.

## Amendment 1, 2026-12-15, before any label file was hashed or scored

Every Gemini call got HTTP 429 ("Resource exhausted"); a seven-word test prompt to `gemini-4-argon` got 429 as well, so this project's quota for that model was spent and there was no telling when it would return. gpt-oss-120b labeled all eight requests on the first call each (attempt 1, kept in `eval/search-outside/raw-attempt1-gemini-rate-limited.json`). We chose to go on rather than wait.

Changes:

- **gpt-oss-120b's labels are the answer key.** They are attempt 1's verdicts, unchanged. Its label files are `eval/search-outside-labels.json` and `eval/search-outside-heldout.json`.
- **Gemini becomes the second opinion,** run with `--only gemini` if its quota returns. Its files get a `-gemini` suffix, they're scored the same way, and agreement is reported as planned. If Gemini never runs, the results say so.
- The 30-point check under Reporting applies to gpt-oss-120b's key.
- Freezing: `eval/search-outside.sha256` holds the raw file and gpt-oss's two label files now; Gemini's files are added in their own commit, before they're scored, if they ever exist.

Disclosure: before this amendment, the person running it saw how many records gpt-oss marked responsive for each request (R1 5, R2 1, R3 4, R4 7, R5 7, R6 5, H1 6, H2 4, counting work items and emails as well as pages). No label was compared with a search result and nothing was scored.

## Amendment 2, 2026-12-15, before any second-labeler call

Gemini still returned HTTP 429, and no other open model is enabled on the Vertex AI project (13 probed). We chose Claude as the second labeler: `claude-opus-5-5` through the Anthropic API, with the same `ASK` text, the same 111 records under the same shuffled ids, one call per request, and the same format-repair rule. It runs as `node eval/search-outside-label.mjs --only claude`, which keeps gpt-oss-120b's verdicts in the raw file untouched.

Disclosure: Claude helped build Silcrow. The labeler call sees only the request text and the records, never our code, graph links or labels, but a reader should weigh that it is the same model family the builders used.

gpt-oss-120b's key stays the answer key. Claude's label files get a `-claude` suffix and are hashed and committed in their own commit before they are scored. Reported: Claude's scores, and agreement between the two outside labelers (raw agreement and Cohen's kappa over every page and request pair).
