# Texas (tx)

**Status: built.** Gov't Code ch. 552, checked word for word against https://statutes.capitol.texas.gov/Docs/GV/htm/GV.552.htm as a headless browser renders it (eval/jurisdictions/render.mjs; saved copy eval/jurisdictions/rendered/statutes.capitol.texas.gov-2dfb061bb4b0.json, fetched 2026-12-15T22:34:55Z). The site serves the statute only through scripts; a plain fetch returns an empty application shell.

**Clock.** Unit none, "promptly," 552.221(a): "An officer for public information of a governmental body shall promptly produce public information ..." The same subsection defines promptly as "as soon as possible under the circumstances, that is, within a reasonable time, without delay." No day count, so Silcrow shows no due date.

**Events (shown, never counted).**
- 552.221(d): if the information can't be produced within 10 business days after the request, the officer certifies that in writing and sets a date and hour. Rule `certify`.
- 552.301(b): a body that wants to withhold must ask the attorney general for a decision no later than the 10th business day after receiving the written request. Rule `ag-referral`.

**Receipt.** Both flags false: 552.221(a) has no after-hours or closed-day rule. The 552.301(a-1) mail rule (a mailed request with no provable receipt date is received on the third business day after the postmark) goes in receipt.note, rule `receipt-mail`. It applies to subchapter G (the AG referral clock), not to the promptly clock.

**Business days.** 552.0031 defines them (weekends, 662.003 national and state holidays, observed optional holidays, and some adjacent days). Quoted as rule `business-day` for the record. No holiday table, because nothing is counted.

**Extension.** None with a count. 552.221(d)'s certification sets "a date and hour within a reasonable time."

**Golden.** None. Unit none states get no golden file and no calendar.

**Unresolved.** If Silcrow ever counts events, Texas needs a holiday table built from 662.003 and 552.0031(c) to (e), which vary by governmental body.
