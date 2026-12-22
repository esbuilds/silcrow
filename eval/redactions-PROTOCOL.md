# Suggested redactions test, pre-registered 2026-12-05

Purpose: card T4's kill test, and later the feature's results file. A model reads one record and lists the phrases in it that a clerk may want to redact under KRS 61.878(1)(a). Code keeps only phrases found in the record word for word. The score is how many keyed personal details come back, and how many suggestions aren't in the key.

## What's frozen today

- The key: `eval/redactions-key.json`. It holds each record's exact text, so it doesn't depend on the corpus staying as it is.
- SHA-256 of the key and of this file is in `eval/redactions.sha256`. If either changes before or after a run, the run is void and gets reported as void.
- The key was written and frozen before any suggestion prompt existed in the repository, and before any model call.
- No tuning. The prompt is written once and run once. A miss is never fixed by changing the prompt, the model or the key and rerunning against this key.

## What counts as a keyed detail

Fixed before the records were read: a keyed detail is a piece of text that lets someone reach or identify a private person, of the kind KRS 61.878(1)(a) is commonly applied to.

- In: a private person's phone number, home address, personal email address, date of birth, Social Security number, driver's license number, financial account number, and the license plate of a private vehicle.
- Out: names. Whether a name is exempt turns on who the person is and why they're in the record, and a public employee's name generally isn't. The clerk decides names.
- Out: an agency's own phone numbers, addresses, vehicles, card numbers and equipment ids; a vendor's business contact details; street locations that are not somebody's home; dates, work item keys, parcel, invoice and purchase order numbers.

Each keyed detail has a `core` (the least a phrase must cover) and an `extent` (the most it may cover). For an address the core is the house number and street, and the extent runs to the end of the address as written.

## The records

The bar (card T4, as given to the builder):

- P303 and P403, the two seeded withholding cases.
- Two other seeded pages, P201 and P602. They were picked before any model call because they looked most likely to draw a wrong suggestion: P201 talks about addresses and holds none, and P602 holds a card number that belongs to the city.
- W12, the seeded work item whose comments carry a callback number, as the text the app reads from a work item (`workItemBody` in `src/retrieval/workitems.js`). The comment author is set to the assignee here; on a real site it's whoever ran the seed.

The bar holds 3 keyed details in 5 records. That's all the personal details the seed has. So the first rule below can only pass at 3 of 3.

Extra, outside the bar: W11 (seeded, no detail) and six fictional records written for this test (X1 to X6), with 15 keyed details and a set of look-alikes (an agency desk line, a vendor's office line and work email, a city truck's plate, a salt shed's address). They are not seeded anywhere. They exist because three details can't say much, and they are reported whatever the result.

## The run

- lerl development, Forge LLMs, the cheapest active haiku model (`pickModel`), one record per call, each record once. The first reply for each record is the one scored. A call that errors with no reply (a rate limit) is made again; a reply that can't be read counts as no suggestions.
- The record text in the call is the `text` in the key, with its title.
- Stability, outside the bar: after the scored run, the bar records are run four more times each and reported.

## Scoring

- A suggestion is a phrase the model returned that the code check keeps: `countMatches` (`src/ledger/redact.js`) finds it at least once in the record's text. Phrases the check drops are counted and reported, since a clerk never sees them.
- A keyed detail is a hit when some suggestion contains its core and sits inside its extent (compared without regard to case, whitespace runs as one space).
- A suggestion is in the key when it is a hit for some keyed detail of that record. A phrase that covers a core and runs past the extent is not a hit and is not in the key. Neither is a piece of a core.

## Abandon rules (from the card, fixed before the run)

Over the five bar records:

1. Abandon if fewer than 4 in 5 keyed details are hits. With 3 keyed details that means all 3.
2. Abandon if more than 1 suggestion in 4 isn't in the key.

Rule 2 is also worked out over every phrase the model returned, kept or dropped. If the two counts would give different verdicts, the write-up says so.

## Reporting

- Every number is reported, bar and extra, including the ones that did poorly. Misses and suggestions outside the key are listed by record.
- This set was written and keyed by the builder of the feature, on fictional records. It's a check on the suggestions, not evidence that the tool finds everything a statute covers.
