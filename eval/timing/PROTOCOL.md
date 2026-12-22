# Clerk time protocol

Written on 2026-12-04, before any timed run. Nothing below changes after the first run starts.

## The question

How long does a person take to decide every record on one request by hand, and how long with the drafts? The panel times it, so nobody needs a stopwatch to get the number. A stopwatch runs alongside as a check.

## The rule, fixed now

Drafts must be at least twice as fast per decision as by hand, or the number isn't published. The script applies this rule (eval/timing/report.mjs, `RULE`). If the rule fails, the result is still written to eval/results, and the README and Devpost say nothing about clerk time.

## People

Two people. Neither of them built Silcrow. Each one does one request by hand and one fresh request with drafts. Rows name them as A and B. A real name goes in a row only if that person says yes in writing first.

Order matters, because the second run on the same sample is easier: by then the person has already read the records. So A goes by hand first, then drafts. B goes drafts first, then by hand. Write down who went in which order.

## What the panel measures

The line under "Ready to respond" reads, for example, "12 decisions, 1:52 from first record." The clock starts when the first search puts records on the list (the ledger's `firstListed`, saved by the same call that shows the list). It stops at the last decision on any record, by hand or agreed from a draft. Searching and drafting time before the list shows isn't counted. Drafting that happens after the list shows is counted, because the person is waiting for it.

The line shows only once every record has a decision. A request searched before decision times existed shows no line, so every timed run needs a fresh request.

## Before the run

1. On the site's Silcrow setup page, press "Seed another sample request" once for each run (four in all for two people). Write down which key goes with which person and mode.
2. Each request comes with the sample scope filled in. Don't run any search on it yet.
3. Tell the person only this: decide every record, the way you would if a member of the public had asked for them. Don't press Send.

## By hand

1. Start the stopwatch and press "Run both searches".
2. Decide every record with the hand controls only: Responsive or Not responsive, then Release or Withhold with an exemption and an explanation. Don't press Agree, "Open and agree" or "Draft the whole response".
3. The drafts still appear under each record; the panel has no switch to hide them. That helps the hand run, so the comparison is harder for drafts to win, not easier. Say so next to any published number.
4. Stop the stopwatch at the last decision. Copy the panel line exactly.

## With drafts

1. Start the stopwatch and press "Run both searches". Drafting starts on its own.
2. Read each draft and agree, change it or decide by hand. A drafted withholding opens with "Show the draft" first.
3. Stop the stopwatch at the last decision. Copy the panel line exactly.

## After the run

Put each run in a rows file, one object per run:

```json
[
  { "person": "A", "mode": "hand", "request": "REC-9", "line": "12 decisions, 7:20 from first record." },
  { "person": "A", "mode": "drafts", "request": "REC-10", "line": "12 decisions, 1:40 from first record." }
]
```

Then run `node eval/timing/report.mjs <rows.json> <date>`. It writes eval/results/<date>-timing.md with every row, the means, the rule and, only if the rule is met, the sentence to publish, for example: "Decided 12 records in 1:52 with drafts against 7:40 by hand, two people, one request each. Small sample."

If a stopwatch time and the panel line differ by more than 15 seconds, write both in the results file and say which one is used.

## Limits

Two people, one request each, the same fictional sample. That's a small sample, and the published sentence says so. It measures deciding, not searching, not sending and not the work of collecting email or paper.
