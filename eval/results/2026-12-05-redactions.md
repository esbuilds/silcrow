# Suggested redactions, results of 2026-12-05

One run, on our development site, of the test registered in `eval/redactions-PROTOCOL.md`. The key (`eval/redactions-key.json`) and the protocol were hashed and committed at 70c64ab, before a prompt existed. The prompt (r1, `src/suggest/prompt.js`) was committed at 1b69fb2, before any model call. `shasum -a 256 -c eval/redactions.sha256` said OK for both files before scoring.

Score lines, as printed by `node eval/redactions/score.mjs eval/results/2026-12-05-redactions.json 0`:

    bar, rep 0: keyed details found 3 of 3; suggestions 3, outside the key 0; phrases not found in the record 0; kind right 0 of 3
    rule 1 pass; rule 2 pass (over every phrase returned: pass)
    extra, rep 0: keyed details found 15 of 15; suggestions 15, outside the key 0; phrases not found in the record 0; kind right 8 of 15

## What the number is

On the five bar records the model found all 3 keyed personal details word for word and suggested nothing else. Three is every personal detail the seed holds: two home addresses on one page and a callback number in one work item comment. So this is "found all 3 on these records". It isn't a miss rate, and it says nothing about records the project didn't write.

## The bar

| Record | Keyed details | Found | Suggested | Outside the key |
|---|---|---|---|---|
| P303 Separated staff access audit, October | 2 home addresses | 2 | 2 | 0 |
| P403 Complaint reply draft, 5th and Main | 0 | | 0 | 0 |
| P201 Elm Street drainage complaint log | 0 | | 0 | 0 |
| P602 Q3 fuel statement reconciliation | 0 | | 0 | 0 |
| W12 Citizen complaint: long red at 5th and Main (work item, 3 comments) | 1 phone number | 1 | 1 | 0 |
| Total | 3 | 3 | 3 | 0 |

No misses and no suggestions outside the key, so there is nothing to list by record. The model left alone both former employees' names (names are out of the key, by a rule written before the records were read), the city's fuel card number on P602, and the intersection on P403 and W12.

## Repeats, outside the bar

The five bar records were run four more times. Each of the three keyed details came back in 5 of 5 runs (the scored run and the four repeats). No run suggested anything on P403, P201 or P602.

## Extra records, outside the bar

| Record | Keyed | Found | Suggested | Outside the key |
|---|---|---|---|---|
| W11 seeded work item, no detail | 0 | | 0 | 0 |
| X1 claim intake | 4 | 4 | 4 | 0 |
| X2 hire paperwork | 4 | 4 | 4 | 0 |
| X3 work item with a vendor's contact details | 0 | | 0 | 0 |
| X4 complaint log | 4 | 4 | 4 | 0 |
| X5 plow route notes | 0 | | 0 | 0 |
| X6 interview follow-up | 3 | 3 | 3 | 0 |
| Total | 15 | 15 | 15 | 0 |

15 of 15 is weaker evidence than the bar. The builder who wrote the prompt also wrote these seven records and keyed them, in clean sentences with one detail per clause. They show the model stays off an agency desk line, a vendor's office line and work email, a city truck's plate and a salt shed's address when those sit beside a private person's details. They don't show what happens to a phone number split across two lines, an address in a table, or a detail in an image or an attached file, which the app doesn't read.

## The kind label, and a check changed after the run

"kind right 0 of 3" above is the scorer comparing the model's kind label to the key's type as an exact string. In 22 of the 30 phrases over all 32 calls the model copied the prompt's whole bullet as the kind ("a home address: where the person lives").

The product's first check (`checkSuggestions` at 1b69fb2) kept a suggestion only when its kind was one of eight exact strings, so it would have kept 8 of those 30 phrases. It was changed at 2261f9d to read the words before a colon.

- That changed the product's check, after model output had been seen. It did not change the kill criterion or this file's score lines, which never look at the kind: a suggestion there is any phrase `countMatches` finds in the record.
- No model call has been scored with the changed check. Worked out offline on the stored rows, it keeps 30 of 30 phrases, and in the scored runs all 18 kinds match the key's types. That's a fitted number. A model that words the kind a third way would still be dropped, and the clerk would see fewer suggestions with no sign of it.
- The prompt, the model and the key were not changed.

## How it ran

- Development app 15.14.0 on our development site: m1205-t4 at 1b69fb2 plus a hook in the status web trigger that was never committed (a copy is in our development notes, not in this repo). The record text was the text in the key, bundled with the code. Only the model calls were live.
- Forge LLMs, claude-haiku-5-5, one record per call, 32 calls: the 5 bar records once, 7 extras once, the bar 4 more times. 28,795 input tokens and 5,176 output tokens. Mean 1.4 s a call, slowest 5.3 s. No call failed and every reply parsed.
- The rows (`eval/results/2026-12-05-redactions.json`) hold no phrase. Each returned phrase is stored as where it was found in the record's text (start and length) and its kind; the scorer rebuilds the text from the key.

## Limits

- Three keyed details in the bar. Eighteen with the extras, all in records this project wrote.
- One model, one prompt, one day.
- Names are never suggested, by design. Neither is anything that isn't one of eight kinds: a phone number, a home address, an email address, a date of birth, a Social Security number, a driver's license number, a financial account number, a license plate. A medical detail, a juvenile's identity or a personnel matter is not on the list.
- A detail the model misses goes out if the clerk trusts the list. The panel prints "This is not a complete list; read the record." under every answer, including an empty one.
