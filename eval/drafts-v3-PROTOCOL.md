# Drafting prompt v3 on the in-house key, pre-registered 2026-12-15

Purpose: give the prompt that ships (v3, in 10.19.0) a score on the same frozen key and the same records as v2's 171 of 180 and 34 of 38, through the same path. This file is committed before any v3 benchmark call.

## Disclosed, not blind

v3 was written after v2's results on this key were published. v2 ran on 2026-12-03 (`eval/results/2026-12-03-drafts.md`, commit 47e1270). v3 is commit d8a35e2, 2026-12-10. Its prompt change says a "proposed" or "draft" label alone doesn't make a record preliminary, and that an operational plan or schedule is released. It came from a live run on our development site in which the Main Street signal timing plan, a record in this key (P401, R4), was withheld under KRS 61.878(1)(j) in some runs and released in others. The same commit set temperature 0. So the person who wrote v3 had seen v2's misses on this key, and v3's score here is a disclosed score, not a blind test.

## What's frozen

- The key: `eval/withhold-labels.json`, `eval/labels.json`, `eval/heldout.json`, at the hashes in `eval/drafts.sha256` (unchanged since 4908d2b). `shasum -a 256 -c eval/drafts.sha256` must print OK for all three before the first call and again before scoring.
- The records: the search results the benchmark stored on our development site for each request on Dec 3 (`draftbench:ledger:<id>`), the same records v1 and v2 graded. v3's drafts are stored under their own keys (`DRAFTBENCH-v3-...`), so nothing from v2 is reused.
- The prompt and checks: `src/drafts/` as in 10.19.0, `PROMPT_VERSION` v3, temperature 0.
- The scorer: `eval/drafts/score.mjs` as committed.

## The run

- One config, v2's headline: haiku, with path, the labeled requests (6) then the held-out ones (2), from the setup page's "Draft benchmark: haiku, with path" button on our development site, with `DRAFTS_BENCHMARK=on` set on the development environment only, and unset after. Pressed by us, signed in on the development site.
- The model is whatever the app picks for the haiku class through Forge LLMs at run time (`pickModel`). v2 ran on `claude-haiku-5-5`. If the app picks a different model, the results say so next to the score.
- A config the platform cuts short resumes only the records the model never answered (the setup page's resume button), as v2 did.
- No tuning and no second run. The setup page's JSON output is saved unedited as `eval/results/2026-12-15-drafts-v3.json` and committed before scoring.

## Reporting

`eval/results/2026-12-15-drafts-v3.md`: relevance agreement (labeled and held out), withhold agreement and the key's withholdings matched, every miss by record, next to v2's 171 of 180, 34 of 38, 20 of 27 and 1 of 3, and next to the AG test (25 of 88, `eval/results/2026-12-15-drafts-ag.md`), which stays where it is. Each line says what it measures: this key tests drafting from the record's own text; the AG test gave a one-line description and no record text.

If v3 scores below v2 on relevance or withholdings, it's published the same way and reviewed before the README or Devpost changes.
