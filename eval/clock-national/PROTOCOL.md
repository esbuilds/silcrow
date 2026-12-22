# National clock test, pre-registered 2026-12-15

Note added Dec 21: in this pre-registered protocol, "the coordinator" means the developer. The wording is kept as registered.

Purpose: score Silcrow's clock on a state other than Kentucky, blind, on real decisions by the state's own appeals office. The rule scored is Pennsylvania's (`src/clock/jurisdictions/pa.json`). It was written from the statute and the Commonwealth's holiday circulars before any decision below was labeled, and every rule in it is verified against the official text (`eval/jurisdictions/verify-log.jsonl`).

## Read this first: what the set is and isn't

Every row comes from an appeal the OOR **dismissed as premature**: the requester appealed before the agency's response time ran out, so OOR worked out when it did run out. That's a selected subset of Pennsylvania requests, chosen because these orders state the dates outright. The score says how often Silcrow's date matches OOR's date on these orders. It isn't the clock's accuracy on all Pennsylvania requests, and nobody should quote it that way.

## Source

- Pennsylvania Office of Open Records, Final Determinations: `https://www.openrecords.pa.gov/Appeals/DocketResults.cfm?year=2026`, each docket's sheet (`DocketSheet.cfm?docket=...`) and its Final Determination PDF (`DocketGetFile.cfm?id=...`).
- Terms: openrecords.pa.gov's robots.txt restricts no general crawler (it names only Ahrefs bots), and no terms of use page was found. Each determination says it "shall be placed on the website". The fetcher sends one request at a time, at least 2 s apart, and reads nothing else.
- Texas AG letter rulings are out: their robots rules block automated fetching (coordinator, 2026-12-15).

## Selection rule

Every 2026 docket whose status in the listing is **"Dismissed: Premature"**, as the listing stood when `eval/clock-national/oor-fetch.mjs` saved it on 2026-12-15. The listing's SHA-256 and each PDF's SHA-256 are in `eval/clock-national/inventory.json`.

Exclusions, each listed with its reason in `inventory.json` or `labels.json`:

- **AP 2026-2166**, read while choosing the source, so it isn't blind.
- A docket with no Final Determination file, or more than one, or a file that isn't a PDF, or a fetch that fails.
- A determination that doesn't state both a received date and a due or deemed-denied date (the labeler says so; listed as skipped).
- A row that fails the quote check below (listed as dropped, with the check it failed).

At most two rows per determination (one per request).

## Labeler

gpt-oss-120b on Vertex AI (`openai/gpt-oss-120b-maas`, us-central1, temperature 0), called exactly as `eval/search-outside-label.mjs` calls it, through `eval/clock-national/label.mjs`. The prompt is `ASK` in that file. It gets one determination's full text at a time. It sees no clock code, no rule file and no other decision. It only copies dates, and is told not to compute any. Only public decision text goes out.

Fields per row:

- `received`: the date OOR says the agency received the request, or treats as received.
- `sent`: the date the requester sent it, when OOR says that differs. Otherwise null.
- `afterHours`: OOR says the request counted as received on a later day because it came after hours, on a weekend or on a holiday.
- `due`: the date OOR says the response was due.
- `dueKind`: `last-day` ("had until ... to respond"), or `deemed-denied` when OOR states only the deemed-denial date.
- `extension`: due is the date after a 30-day extension under 67.902.
- `receivedQuote`, `dueQuote`: the sentences that state them.

Up to three calls per determination, only when the answer isn't JSON or the call fails. The first good answer is kept.

## Quote check (in `label.mjs`, `check()`)

A row is kept only if:

- both quotes appear in the determination's pdftotext output word for word, ignoring typography and whitespace only (`normalize()` from `eval/jurisdictions/verify.mjs`);
- the due date, written the way OOR writes dates ("June 2, 2026"), appears in `dueQuote`;
- the received date or the sent date appears in `receivedQuote`.

Nobody edits a label by hand. A row that fails is dropped and listed.

## Counting ambiguities in Pennsylvania law, named before labeling

1. **"Business day" isn't defined.** 65 P.S. 67.901 says "five business days" and defines neither the term nor which holidays it skips. Silcrow uses the days the Commonwealth's administrative offices close "for the purpose of transacting public business" (Administrative Circulars 23-14, 24-12, 25-13, 26-14). Most of these appeals are against local agencies (boroughs, townships, school districts, police departments), which set their own closures. A local agency open on Columbus Day, Juneteenth or the day after Thanksgiving has an earlier deadline than Silcrow's. **That's the one way Silcrow can come out later than OOR here.** A local agency closed on Good Friday or Christmas Eve has a later deadline than Silcrow's, so Silcrow comes out earlier.
2. **Legal holidays the state stays open on.** Good Friday, Flag Day and Election Day are legal holidays under the Act of May 31, 1893 (P.L. 188, No. 138), but state offices are open on them. Silcrow counts them as business days.
3. **Receipt.** The statute counts "from the date the written request is received by the open-records officer" and has no after-hours or closed-day rule. OOR treats a request sent after hours, on a weekend or on a holiday as received the next business day. Silcrow's rule counts from the arrival date, which gives the earlier deadline. So the full-clock score will show those rows as one business day early. The count-only score isolates the counting.
4. **Deemed denial.** Whether a request is "deemed denied" on the fifth business day or on the day after isn't settled by the text ("fails to send the response within five business days"). Rows where OOR states only a deemed-denial date are listed and not scored.
5. **The extension.** 67.902(b)(2) allows a date up to "30 days, following the five business days". Silcrow adds 30 calendar days to the first due date and doesn't move a day 30 that falls on a weekend. 1 Pa.C.S. 1908 would move the last day of a period off a weekend or legal holiday, which makes OOR's date later. Extension rows are scored separately (set B).

## Scoring, once

`eval/clock-national/score.mjs` as committed with this protocol. For each kept row:

- **Full clock:** `dueDate(pa, sent || received, afterHours)` (or `extendedDue` for extension rows), the date a clerk would enter.
- **Count only:** the same from OOR's `received` date, with `afterHours` false.

Each result is exact, later than OOR or earlier than OOR. Reported sets:

- A: five business days, last day stated;
- B: 30-day extension, last day stated;
- C: deemed-denied only, listed and not scored.

No tuning. Whatever the score is, it gets reported. A miss is never fixed in `pa.json` and rerun on this set. A later fix gets a new protocol and a new set.

## Order of operations

1. Commit this protocol, `label.mjs` and `score.mjs` before any decision is labeled or any date in one is read.
2. Fetch (`oor-fetch.mjs`) and commit `inventory.json`.
3. Label (`label.mjs`) into `labels.json`.
4. `shasum -a 256 eval/clock-national/labels.json eval/clock-national/inventory.json eval/clock-national/seen.json src/clock/engine.js src/clock/jurisdictions/pa.json eval/clock-national/score.mjs > eval/clock-national/labels.sha256`, then commit. The labels hash goes in the commit message. This is the answer-key commit.
5. Tell the coordinator the row count and the expected difficulty below, before scoring.
6. `shasum -a 256 -c eval/clock-national/labels.sha256` must say OK for all six files. Then `node --no-warnings eval/clock-national/score.mjs`, once.
7. Write `eval/results/2026-12-1x-clock-national.md` with:
   - the score lines exactly as printed;
   - every row, with its docket, agency and quotes;
   - every miss;
   - the skipped and dropped lists;
   - the commit hashes for steps 1, 4 and 6.
   Commit it.

Results cite docket numbers and agencies, never requesters' names.

## Expected difficulty, stated before labeling

- Count only, set A: most rows exact. Misses come from ambiguity 1 (local closures), in both directions.
- Full clock, set A: lower than count only. Every row OOR marks as after-hours, weekend or holiday receipt will be one business day early, by design (ambiguity 3).
- Set B: small, and likely several early by a day or two (ambiguity 5).
- Any row later than OOR gets named in the results with its date and the closure that explains it, as the Kentucky results do for Good Friday 2024.

## Amendment 1, 2026-12-15, before any labeling

The coordinator asked for this after the section A reports came in. No decision had been labeled, and no date in a fetched decision had been read. Changes:

1. **Seen dockets.** Any OOR docket quoted in either outside report (Perplexity, ChatGPT), or in ChatGPT's replays file, counts as a development row and stays out of the blind set.
   - The list is `eval/clock-national/seen.json`, and `label.mjs` skips every docket in it, listing each as skipped with the reason.
   - On 2026-12-15 none of the three report CSVs quotes a 2026 OOR docket. "2026-2149" in chatgpt-clocks.csv is part of an Oklahoma PDF's file name.
   - ChatGPT's replays file isn't on disk yet. Labeling doesn't start until it has been checked and any 2026 docket it names has been added to `seen.json`, or the coordinator says it won't arrive.
   - ChatGPT's Pennsylvania extension fixture (received 2024-07-01, extended due 2024-08-08, docket 181080) is a 2024 case, so it's outside this set either way. The engine gives the same date (2024-07-09, then 2024-08-08).
2. **CONFLICTING.** The labeler also returns `conflicting`. It's true when a determination states two different received dates, or two different due dates, for the same request. Such rows pass the same quote check, are listed in their own section, and aren't scored. A published decision can be wrong: ChatGPT found a New York opinion whose own count skips past MLK Day. So a miss isn't by itself proof the clock is wrong. Every miss is published with OOR's own sentences, and readers can count it themselves.
3. **The report breaks the score down six ways** (`score.mjs`, as amended). Each line gives the full clock and the count alone:
   1. exact deadline accuracy, sets A and B;
   2. receipt normalization: rows where OOR moved receipt (after hours, weekend, holiday) and rows where it didn't;
   3. holidays crossed: rows with a Commonwealth closure day between receipt and OOR's due date, and rows without;
   4. extensions: set B;
   5. abstentions: rows where Silcrow gave no date, decisions the labeler skipped, rows the quote check dropped, CONFLICTING rows and deemed-denied-only rows;
   6. wrong but confident: rows where Silcrow showed a date that isn't OOR's, split into later than OOR (the harmful kind) and earlier.

Nothing else changes. One scoring run, no tuning.

## Amendment 2, 2026-12-15, before labeling and scoring

ChatGPT's replays file arrived: `chatgpt-replays.csv` (development notes, not in this repo), 19 rows (KY 7, PA 7, TX 3, IL 1, NY 1), SHA-256 `e91a3333df147d8506b02f1eca3e3be42008f5a97aa7eed0db25619619f0418d`.
- Its seven Pennsylvania rows cite OOR file ids 162347, 163057, 173819, 181080, 243030, 252873 and 266048. All seven are now in `seen.json`; 162347 and 163057 are new.
- No Pennsylvania row cites a docket number in place of a file id. Its one other date-like number, 2025-005, is an Illinois PAC binding opinion.
- This amendment keys only on the file's contents. It was made before any labeling, so no outcome was seen.
