# Drafted decisions test, pre-registered 2026-12-03

Purpose: grade the decisions a model drafts for the clerk. For every record the project labeled responsive, the model proposes release or withhold, and for a withholding, one exemption. The score is how often the draft matches the answer key below.

## What's frozen today

- The withhold key: `eval/withhold-labels.json`. One row per labeled-responsive record (32 rows): release, or withhold with one exemption id and a one-line reason.
- The relevance labels: `eval/labels.json` and `eval/heldout.json`. These are the labels the project wrote with the corpus in November, unchanged.
- SHA-256 of all three files is in `eval/drafts.sha256`. If any of them changes before or after the run, the run is void and gets reported as void.
- No tuning. Whatever the score is, it gets reported. A miss is never fixed by changing a prompt, the model choice or the corpus and then rerunning against this key.

## Who labeled the withhold key

A separate Claude agent (Opus), started for this one job. It was given only the KRS 61.878(1) statute text for each entry in `src/ledger/exemptions.js`, and the title and body of each labeled-responsive record from `src/seed/corpus.json`. It had no access to any drafting code, prompt or test. The project's authors did not edit its output. The relevance labels were not made by this agent; they are the existing ones above.

The key was frozen before any drafting prompt existed in the repository.

## Order of operations

1. Commit the key, the protocol and `eval/drafts.sha256`. This is the answer key commit.
2. Only then write the drafting prompts and run them.
3. Before scoring, `shasum -a 256 -c eval/drafts.sha256` must say OK for all three files.
4. Write the results file with the score line exactly as printed, each miss by record with the drafted and the labeled decision, and the commit hashes for steps 1 and 3.

## Reporting

- Every score is reported, every model and every arm that was run, including runs that did poorly.
- Misses are listed by record, not only counted.
- The key has few withholdings, so each score states how many records were withheld in the key next to the number correct.
- This set was written and labeled by the same project that built the tool. It is a check on the drafts, not independent evidence of legal accuracy.
