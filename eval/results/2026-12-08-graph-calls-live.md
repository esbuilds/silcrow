# Graph calls, measured live, 2026-12-08

Setup page, Show advanced, "Run labeled requests (6), graph only" on our development site (development 15.29.0, commit a531c02), 20:40 UTC. The graph-only switch skips the REST chain, which passes Forge's 25 s limit in one invocation on this site. Raw output: 2026-12-08-graph-calls-live.json.

| Request | Graph calls | ms | Work items searched | Responsive found |
|---|---|---|---|---|
| R1 | 28 | 4317 | 63 | 4 of 5 |
| R2 | 27 | 3716 | 63 | 5 of 5 |
| R3 | 21 | 3313 | 17 | 4 of 4 |
| R4 | 12 | 2000 | 10 | 3 of 4 |
| R5 | 21 | 2983 | 18 | 4 of 4 |
| R6 | 17 | 2142 | 58 | 3 of 3 |
| Total | 126 | 18471 | | 23 of 25 |

All six ran from the app's server; no query was refused and nothing was left unsearched.

Against the REST chain on the same site (eval/results/2026-12-03-rest-live.md, measured Dec 2): 304 calls one page at a time, 158 with Confluence's bulk page read, same 23 of 25. So the graph used about 0.4 of the REST calls (0.8 of the bulk-read count). The two runs are six days apart on the same site; the site carries work items from earlier setups (63 for R1's custodians where the corpus seeds fewer), which raises both counts. The model on the clean corpus gave 70 graph calls (docs/architecture.md).
