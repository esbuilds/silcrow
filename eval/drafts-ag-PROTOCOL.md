# Blind drafting test on real Kentucky AG rulings, pre-registered 2026-12-15

Purpose: test the app's drafter against an answer key no one on our side wrote. In an open records appeal the Attorney General rules whether a KRS 61.878(1) exemption covers records an agency withheld. Each ruling is a real outcome: withhold upheld, release required, or partly (release with redactions). The drafter sees the request and a neutral description of the record, never the AG's analysis or outcome, and drafts release or withhold as it does for a clerk.

This file and the scripts in `eval/drafts-ag/` are committed before any ruling is labeled. Commit order is the evidence: protocol, then each round's labels and hash, then the drafter's run.

## Sources

The AG's ORD indexes for 2024, 2025 and 2026:

- 2024 and 2025: the 700 PDFs fetched for the clock test, listed with their SHA-256 in `eval/clock-2425/inventory.json`. Reused as they are.
- 2026: every PDF linked from https://www.ag.ky.gov/Resources/orom/Pages/2026-OROM.aspx, fetched once by `eval/drafts-ag/fetch.mjs`, SHA-256 in `eval/drafts-ag/inventory-2026.json`.

Text comes from `pdftotext -layout`. No PDF or text file is edited.

## Three sealed rounds

One round per year: 2024, 2025, 2026. All three rounds are labeled, and each round's rows file is hashed and committed, before the drafter sees any row. The drafter then runs once per round, in that order, and each round's outputs are committed before the next round runs.

## Selection

1. **Candidate filter.** A decision is a candidate when its text cites one of the six exemptions the app can draft, written as `61.878(1)(a)`, `(1)(c)`, `(1)(i)`, `(1)(j)`, `(1)(k)` or `(1)(m)`, and contains a form of "withh" (withheld, withhold, withholding). The app's drafter can only cite `61.878(1)(a)`, `(c)1`, `(i)`, `(j)`, `(k)` and `(m)1.f` (`src/ledger/exemptions.js`), so rulings on other exemptions, such as (1)(h) or (1)(l), are out of scope: the drafter couldn't pick the right answer.
2. **Order.** Within a year, candidates are read in the order of SHA-256 of the decision number, a fixed order no one chose.
3. **Stop.** A round stops at 30 rows, or after 80 candidates read, or after 2 hours of labeling, whichever comes first. The overall target is 60 to 100 rows. The results say which limit stopped each round.

## Labels

The labeler is an outside model, gpt-oss-120b on Vertex AI at temperature 0 (Gemini was tried first on 2026-12-15 and still returned HTTP 429). One call per decision, with the instructions in `ASK` in `eval/drafts-ag/label.mjs`. Per record type the AG ruled on separately, a row has:

- `description`: a neutral description of the record, written by the labeler from the decision, as a clerk or requester would describe it. It must not say whether, how or why the record was withheld, name any exemption or statute, or say anything about the appeal or its outcome.
- `descriptionSaid`: the decision's own sentence that describes the record, copied word for word.
- `requestText`: the request as the decision quotes it, word for word, or null.
- `claimed`: the exemption the agency claimed, one of the app's six ids. A row whose claimed exemption isn't one of them is dropped.
- `holding`: `upheld` (the AG held the exemption covered the record), `release` (the AG held it did not, so the record must be released), or `partly` (part withheld, the rest released, for example with redactions).
- `holdingSaid`: the AG's own sentence stating that holding, word for word.

Excluded by the instructions: rulings only on timeliness, on the adequacy of a search, or that records don't exist; holdings with no answer for an identified record; and records the AG didn't reach (for example, sent back to the agency for more explanation, or moot).

**Checks** (`eval/drafts-ag/check.mjs`): a row is dropped, and the drop logged, if `descriptionSaid`, `holdingSaid` or a non-null `requestText` isn't in the decision's text word for word after collapsing whitespace, or if `claimed` or `holding` isn't one of the allowed values.

**Blinding.** The drafter gets `requestText` (when present) and `description`, nothing else. A leak check runs on both, ignoring case, for: `violat`, `upheld`, `uphold`, `properly`, `improperly`, `the office`, `attorney general`, `appeal`, `exempt`, `withh`, `redact`, `denied`, `deny`, `denial`, `61.878`, `orom`, and `ord` as a whole word (so "record" doesn't match). A flagged `requestText` is dropped and the row continues from its description alone; a flagged `description` drops the row. Every flag and drop is logged.

## The drafter

The app's own code, unchanged: `buildDraftMessages` from `src/drafts/prompt.js` (prompt v3) builds the messages, and `parseDraft` and `checkDraft` from `src/drafts/check.js` read and check the reply, with the app's exemption list (`KY_EXEMPTIONS`). The model is `claude-haiku-5-5`, the model the app's drafts ran on through Forge LLMs in the Dec 3 eval (`eval/results/2026-12-03-drafts.json`), called through the Anthropic API. The app's `chatRequest` (`src/drafts/model.js`) sends temperature 0 through Forge LLMs, but the Anthropic API rejects a temperature for this model ("`temperature` is deprecated for this model", tried 2026-12-15), so the call leaves it out and takes the model's default. Drafting on Forge works with the field (11 drafts on the video's demo site, 10.17.0, Dec 12), so Forge accepts or drops it; which, we can't see. That is the one difference from the app's call. The app's system message goes in the API's system field and the user message as the one user turn. Results say: "the app's prompt, run outside Forge on the same model."

Inputs per row: the request is `requestText`, or when there is none, "Please provide the following records: " followed by `description`. The record is a `record` whose title is `description` and whose text is empty, so the drafter quotes the title, as it does in the app for a record with no text. No search path (`paths: null`). `sharesWords: true`.

One call per row. A reply that fails `checkDraft` is a dropped draft, as in the app, where the clerk then decides by hand. An API error is retried after a wait, up to 8 times, and is not a draft.

## Scoring (`eval/drafts-ag/score.mjs`)

For rows held `upheld` or `release`:

- **Decision match:** the drafter withholds an `upheld` row, or releases a `release` row. A draft that says not responsive, or was dropped, counts as no match and is reported in its own count.
- **Exemption match:** of `upheld` rows the drafter withholds, how many cite the agency's claimed exemption.
- **Baselines,** on the same rows: always agree with the agency (withhold everything, so it matches every `upheld` row), and always release (matches every `release` row).

`partly` rows are counted apart, with what the drafter did for each.

Reported per round and in total, with every row, miss and false alarm, in `eval/results/2026-12-15-drafts-ag.md`.

## Reporting

- One run per round. No tuning: no prompt, model, input format or row is changed after any draft is seen.
- If the drafter's total decision match doesn't beat both baselines, the result is reviewed before the README or Devpost changes, and we decide whether it headlines or goes in LIMITS.
- `verify.yml` checks each round's hash and rescores from the committed drafter outputs.
- Limits to state: a neutral description written by a model stands in for the record itself, which the drafter never sees; the labeler is a model; selection is limited to six exemptions; the drafter runs outside Forge.
