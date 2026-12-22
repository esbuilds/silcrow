# Architecture

Silcrow is one Forge app (`manifest.yml`) with these modules:

| Module | Key | What it is |
|---|---|---|
| `jira:issuePanel` | `responsive-panel` | The request panel on a Jira Service Management request (`src/frontend/panel.jsx`) |
| `jira:adminPage` | `responsive-setup`, `responsive-get-started` | Setup page that creates the demo containers, adds a "Done" resolution on a site with none, attaches the resolve rule and seeds the demo corpus (`src/frontend/setup.jsx`); the second key is the same page as the app's Get started page |
| `jira:workflowValidator` | `responsive-validator` | "Silcrow decision check" on the resolve transition (`validator` in `src/index.js`) |
| `jira:entityProperty` | `responsive-props` | Indexes `due`, `received` and `ready` so JQL can find requests by deadline (`responsiveDue <= endOfWeek()`) |
| `jiraServiceManagement:portalRequestDetailPanel` | `responsive-requester` | The requester's panel in the customer portal, five fields from its own function (`src/frontend/requester.jsx`, `src/requester.js`) |
| `jiraServiceManagement:portalRequestCreatePropertyPanel` | `responsive-intake` | The due date on the portal's new request form, dates only, from its own function (`src/frontend/intake.jsx`, `src/intake.js`) |
| `jiraServiceManagement:queuePage` | `responsive-docket` | The Records docket under Queues (`src/frontend/docket.jsx`) |
| `jira:globalPage` | `responsive-public-log` | The public log of answered requests, off until an admin turns it on, from its own function (`src/frontend/publiclog.jsx`, `src/publiclog.js`) |
| `confluence:pageBanner` | `responsive-log-banner` | The banner on the production log page: the same three checks as "Check the record". It loads only on pages with the content property `responsive-log` (`src/frontend/banner.jsx`, `logBanner` in `src/index.js`) |
| `rovo:agent` | `responsive-agent` | Proposes a scope, lists the records, drafts decisions for the clerk and explains why a record was found. Rovo has to be on for the site |
| `rovo:mcp` | `responsive-mcp` | The agent's ten actions as MCP tools, once a site admin turns them on |
| `action` | `get-request`, `propose-scope`, `draft-decisions`, `explain-record` | Four of the agent's actions (`src/rovo.js`). `draft-decisions` has the CREATE verb, so Rovo asks the user to confirm before it runs |
| `action` | `get-search-evidence`, `get-decision-coverage`, `list-unresolved-leads`, `get-request-clock`, `list-open-requests`, `verify-search-record` | Read-only actions for the agent, its search-adequacy-review skill and MCP (`src/agents/tools.js`). Each answer's status tells empty from not visible; the per-record lists are paged with stable ids. `list-open-requests` runs the docket's JQL and never fills its cache; `verify-search-record` runs the reads behind Check the record (`readCheck` in `src/ledger/verify.js`) without the banner tag |
| `llm` | `responsive-llm` | Forge LLMs (Claude, hosted by Atlassian) for the drafted decisions (`src/drafts/model.js`). Usage is billed to the app's developer |

The resolvers behind the newer features are all in `resolver` in `src/index.js`: `setDelay`, `sendDelayNotice` and `clearDelayNotice` (the delay notice, `src/ledger/delaynotice.js`), `markDelivered` (the docket's promised date, `src/ledger/docket.js`), `draftAppeal` (the internal appeal note, `src/ledger/appeal.js`) and `logBanner` (the log page banner). `respond` sets the content property `responsive-log` (`LOG_PROP`) on the log page it creates, and `verifyFor`, behind "Check the record", sets it on older log pages. The banner reads that property, and the property doesn't change the page version the check compares.

Only `src/index.js`, `src/forge.js`, `src/rovo.js`, `src/requester.js`, `src/intake.js`, `src/publiclog.js`, `src/seed/seeder.js`, `src/setup/provision.js`, `src/drafts/model.js`, `src/drafts/run.js`, `src/suggest/run.js` and the files in `src/frontend/` import Forge. Everything else is pure and tested in plain Node.

```
src/
  forge.js              asUser() wrappers for Teamwork Graph, Jira and Confluence; KVS
  index.js              resolver functions and the workflow validator
  rovo.js               the Rovo agent's actions (also the MCP tools)
  requester.js, intake.js, publiclog.js  the portal panel's, intake form's and public log's own functions
  frontend/graph.js     the graph from the clerk's browser when the server is refused, with retries
  graph/client.js       GraphQL text for curated and custom queries, cursor pagination, refusal check and retry
  graph/keys.js         persisted Cypher query keys (Cypher text in cypher/queries.md)
  retrieval/run.js      the search: jobs, time budget, resume state, families that came back empty
  retrieval/candidates.js  graph rows to candidate records, coverage counts
  retrieval/rank.js     display order of records
  retrieval/people.js   the graph walked backwards from keyword hits to suggest custodians
  retrieval/crosscheck.js  each custodian's Jira work items against what the graph returned
  ledger/state.js       the search record: runs, records, decisions, readiness, hash
  ledger/copy.js        every sentence the clerk sees about coverage and paths, the graph's limits, record order
  ledger/collect.js     custodian tasks, their answers, and the files custodians attach (records of kind 'file')
  ledger/agent.js       the Rovo agent's proposal and explanation, the records list, and the fenced request brief
  ledger/exemptions.js  KRS 61.878(1) exemptions, quoted, with three AG precedent sentences
  ledger/letter.js      the response letter, its Atlassian Document Format, the released-record files and the send cap
  ledger/redact.js      redaction of the clerk's exact phrases on release
  ledger/logpage.js     the production log page
  ledger/verify.js      "Check the record" after a send
  ledger/delaynotice.js the delay notice: grounds, the weak-explanation check, the public reply text
  ledger/appeal.js      the internal appeal note for 40 KAR 1:030 section 2
  ledger/answerkey.js   the answer key line, seeded samples only
  ledger/exhibit.js     the exhibit on the public log, built by whitelist
  frontend/banner.jsx   the log page banner (confluence:pageBanner)
  ledger/docket.js, ledger/requester.js, ledger/publiclog.js  the docket rows, the requester's five fields, the public row
  drafts/model.js       Forge LLMs: the model list, the cheapest active model of a class (newest on a tie), one call
  drafts/prompt.js      the fenced messages for one record
  drafts/check.js       parsing the reply and checking it: exemption on the list, quote found, an explanation fit for the requester, field caps
  drafts/store.js       drafts under drafts:<issueKey>, what's pending, accepting a draft, the preview and the counts
  drafts/run.js         the draft step, the re-check on Agree and on bulk accept
  drafts/bucket.js      the confident not-responsive group and the BULK_ACCEPT switch (off)
  drafts/loop.js        the panel draft loop: the stall cap and resuming when the panel opens
  suggest/prompt.js     suggested redactions: the fenced messages for one record, eight kinds of personal detail
  suggest/check.js      the reply checked: each phrase found word for word (countMatches), a listed kind, not in the title
  suggest/run.js        one record read as the clerk, one model call per record version, the list kept in KV; logs nothing
  suggest/copy.js       the on-screen lines and which rows get suggestions
  drafts/bench.js       eval rows and cost, and the dev-only switch, for the drafts benchmark only
  clock/kentucky.js     due date and business days left
  clock/ky-holidays.js  KRS 18A.190 closures and published extra days, through 2027
  seed/                 the fictional agency's corpus and the seeder
  setup/plan.js         custodian remap, free keys, template fallbacks, the "Done" resolution, the workflow patch for the resolve rule
  setup/provision.js    the setup page's create steps and the rule attach
```

## Retrieval chain

All graph calls go through `tg()` in `src/forge.js`, which uses `api.asUser().requestTeamworkGraph`. The search sees what the clerk can see and nothing more. When the graph refuses the app's server with "User is not permitted to query this organization" (on our demo site on Nov 25, 2026, one query failed 5 of 5 from the server and answered 5 of 5 from the browser), the panel runs the same search code from the clerk's browser with `requestTeamworkGraph` from `@forge/bridge`, still as the clerk; the server checks what comes back, compares it with Jira and saves it, and the search record marks those queries. From the browser, `untilNotRefused` in `src/graph/client.js` tries a refused call again after 1, 2 and 4 seconds and stops at the first answer; a call still refused is reported as not searched. The server doesn't wait. The search code is pure and takes its graph caller as a parameter, so `src/frontend/graph.js` (`browserTg`) slots in without a second copy of it.

For each custodian in the scope, and for each of the two relations (assigned, reported), `src/retrieval/run.js` queues three jobs:

| Job | Query | Kind | Returns |
|---|---|---|---|
| items, assigned | `atlassianUserAssignedJiraWorkItems` | curated | `JiraWorkItem` (id, key, summary, createdAt, webUrl) |
| items, reported | `atlassianUserReportedJiraWorkItems` | curated | same |
| content, assigned | `assignedToLinkingPages` | persisted Cypher | `i, p` pairs |
| content, reported | `reportedToLinkingPages` | persisted Cypher | `i, p` pairs |
| remote, assigned | `assignedToRemoteLinks` | persisted Cypher | `i, r` pairs |
| remote, reported | `reportedToRemoteLinks` | persisted Cypher | `i, r` pairs |

The Cypher, from `cypher/queries.md`:

```
assignedToLinkingPages
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_assigned_jira_work_item]->(i:JiraWorkItem)<-[:content_entity_links_entity]-(p:ConfluencePage) RETURN i, p

assignedToRemoteLinks
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_assigned_jira_work_item]->(i:JiraWorkItem)-[:jira_work_item_links_jira_work_item_remote_link]->(r:JiraWorkItemRemoteLink) RETURN i, r

reportedToLinkingPages
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_reported_jira_work_item]->(i:JiraWorkItem)<-[:content_entity_links_entity]-(p:ConfluencePage) RETURN i, p

reportedToRemoteLinks
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_reported_jira_work_item]->(i:JiraWorkItem)-[:jira_work_item_links_jira_work_item_remote_link]->(r:JiraWorkItemRemoteLink) RETURN i, r

pageByAri
MATCH (p:ConfluencePage {ari: $pageAri}) RETURN p
```

Two more persisted queries, `pageToAssignees` and `pageToReporters`, walk back from a keyword hit to the people on its work items, to suggest custodians (`src/retrieval/people.js`). That makes nineteen graph queries, two curated and seventeen persisted: seventeen to find records (the two curated queries, the four link queries, `pageByAri`, `connectorDocuments`, the four that list each custodian's whiteboards and Confluence databases, `userCreatedWhiteboards`, `userContributedWhiteboards`, `userCreatedDatabases` and `userContributedDatabases`, the two mail walks below, and the three from a person to pages, also below) and two to find who worked on them. `connectorDocuments` reads the older records system back, once per search, when the request has a keyword phrase (`src/retrieval/run.js`).

When a query family comes back with no rows for every custodian, `emptyFamilies` in `src/retrieval/run.js` finds it and the coverage box lists it as not searched, because a scope an admin switched off returns an empty success. `graphLimitLines` in `src/ledger/copy.js` adds the 730-day page-link expiry and the two-day index lag to the coverage box when the request's range reaches them.

The queries are persisted under the app id, so the keys in `src/graph/keys.js` run on any site the app is installed on.

**Pagination.** `paginate()` in `src/graph/client.js` asks for 25 rows at a time and follows `endCursor` until `hasNextPage` is false, up to 40 pages. It keeps the row count of each page, because a short page with `hasNextPage` true is the only in-band sign that permission filtering removed rows. A response with no data becomes an error entry, not an exception.

**Hydration.** A remote link carries only a URL. After the query jobs finish, `hydrationTargets()` takes every Confluence page id in a remote-link URL that the content queries didn't already return, and `pageByAri` fetches each one as the clerk. A page that comes back with `data: null` is one the clerk can't open; it is counted against its work item key and never named. Remote-link titles are never copied, because for a restricted page they carry the restricted title.

**Time budget.** Forge resolvers stop at 25 seconds. `runSearch()` starts jobs with five workers until 15 seconds have passed, lets started jobs finish, and returns a JSON-safe resume state. The panel calls `search` again until it reports done, showing the count of queries finished and pending.

**Candidates.** `buildCandidates()` in `src/retrieval/candidates.js` merges rows per page. Each candidate keeps every path that reached it: custodian, relation, work item key, work item summary, and whether the page links the work item (`content_link`) or the work item links the page (`remote_link`). Pages last updated outside the scope's date range are dropped and counted. Coverage carries the number of distinct work items searched, the unreadable pages per work item, unresolved links, pages out of the window, and every failed query.

**Work items as records.** The curated queries already return every work item the custodians are assigned or reported, and `runSearch` hands them on as `graphItems` (custodian, relation, key, id, summary, webUrl). At the end of a panel search, `workItemRecords` in `src/index.js` calls `pickWorkItems` (`src/retrieval/workitems.js`, pure): a work item is listed when its summary shares two words with the request text and phrase (the ranker's `terms`), or shares one and sits on the path of a page whose title shares two. At most 12 are listed; the rest are counted. Each listed one is read as the clerk (`GET /rest/api/3/issue/{key}?fields=summary,created,updated,comment,attachment`, read:jira-work) for its dates, comment count and attachment list, and becomes a candidate keyed by the issue ARI with `workItem: { key, comments, attachments }` and no page id, so nothing that reads a Confluence body or a page version reaches it. An attachment becomes a file candidate (`file.workItemFile`), the kind a custodian's upload gets. A work item the clerk can't open, or one created after the range or last updated before it, isn't listed and is counted in `coverage.workItemRecords`. Drafting, the redaction count and the send read the full work item through `fetchWorkItem` in `src/forge.js` (fields, then every comment from the comment endpoint, 100 a call) and build one plain text body (`workItemBody`); the send wraps it with `workItemFile` and redacts with `redactText` (`src/ledger/redact.js`), which fails closed like the page path. `recordsHeading` and `overlapCounts` in `src/ledger/copy.js` skip the group, the answer key matches page titles only, and the benchmark resolvers never call `workItemRecords`, so the published numbers count what they did (`test/workitems.test.js`).

**Keyword search.** Separately, `keywordSearch` runs the requester's phrase through Confluence CQL (`text ~ "<phrase>" AND type = page`, escaped by `keywordCql()`). Hits join the same record set, marked `keyword`. A record can be found by both.

**Pages reached from a person.** After every other graph call, the request's own search follows the pages each custodian created, contributed to or is mentioned in: `userCreatedPages`, `userContributedPages` and `userMentionedPages` (`src/retrieval/personpages.js`, pure). They run last, so a throttled graph fails these first, and a failure is listed as not searched. A page a work item already reaches keeps the paths it had. Any other page is listed, as a record to decide, when its title shares two words with the request text and phrase; the rest are counted in the coverage box. A listed page outside the date range joins the search's date count, an archived page says so, and a page the clerk can't open is counted and never named. The benchmark doesn't run these queries, so its numbers are unchanged. A rerun of a sent request runs them only if the sealed search did. Confluence's own creator, contributor and mention filters can find the same pages by hand; here they join the same list, with the path that reached them.

**Email.** While the app's connector is connected, the search also runs two persisted walks from each custodian work item, `workItemMessages` and `workItemConversations` (`src/retrieval/mail.js`, Cypher in `cypher/queries.md`), over `external_message_mentions_jira_work_item` and `external_conversation_mentions_jira_work_item`. The connector writes fictional mail threads with an `issueIdOrKeys` association to seeded work items (`src/connector/`), and only messages whose `externalId` belongs to this app's connector are read. A message has no title or link of its own, so its row takes its first line and date from the message and its link from the conversation. Email rows join the records list typed `message`, with a path line ending "mentioned in a message, mail archive (fictional)". They can't be attached, so the letter says each one is provided separately. The coverage box says email was searched only when a mail walk answered without error; when some fail it says partly searched, and with no connector it says not searched. The benchmark runs never set the mail scope, so their numbers don't change (`test/mail.test.js`).

**Ordering.** `rankOrder()` in `src/retrieval/rank.js` takes the request text (the request's description, read from Jira when a search completes) and the records, and returns their ids in display order. The score is `3*kw + title + wi + sib`: a keyword hit, request words in the page title, request words in the summary of a linked work item, and a sibling page on the same work item with strong direct evidence. Only the order leaves the resolver. The panel sorts undecided records first, then by that order (`recordOrder` in `src/ledger/copy.js`), once per record set, so a record the clerk just decided keeps its place. Benchmarks and the floor are in `eval/results/2026-11-14-ranking.md`.

## REST baseline

This is a benchmark baseline; the request panel never uses it. `eval/rest/chain.mjs` runs the same search with no Teamwork Graph, the way a Jira admin would write it with REST alone. It lives in `eval/` and nothing in `src/retrieval/` knows about it. The `benchmark` resolver runs it beside the graph run, as the user, on scopes the app already has (`read:jira-work`, `read:page:confluence`).

| Step | Call | Count |
|---|---|---|
| 1 | `POST /rest/api/3/search/jql` with `assignee = "<id>" OR reporter = "<id>"`, 100 items a page | One per custodian, more when a custodian has over 100 work items |
| 2 | `GET /rest/api/3/issue/{key}/remotelink` | One per work item. Jira has no bulk read of remote links and JQL can't query them |
| 3 | `GET /wiki/api/v2/pages/{id}` | One per linked page |

The page id comes from the link's URL, or from its `globalId` when the URL is a tiny link. A page that answers 403 or 404 is one the caller can't open: it is counted against its work item key and never named, and a remote link's title and URL are never copied into the output, the same rule as the graph run. A call that fails any other way is listed as not searched. Pages last updated outside the date range are dropped and counted.

**What is modeled.** The README row is the chain run against a fake REST world built from `src/seed/corpus.json` (`eval/rest/world.mjs`), not a run on a site. `node eval/rest/model.mjs` writes `eval/rest/modeled-labels.json` and `eval/rest/modeled-heldout.json`, and `node eval/score.js eval/rest/modeled-labels.json` prints the `rest` rows. Both call counts are modeled too: the recorded graph run of 2026-11-14 kept timings but not call counts, so the graph count is worked out from the corpus (for each custodian and relation, three queries at 25 rows a page, plus one `pageByAri` per page that only a remote link reaches).

| Set | REST found | REST recall | REST calls | Graph calls |
|---|---|---|---|---|
| Labeled (R1 to R6) | 151, the same pages as the recorded graph run | 23 of 25 | 301 (10 JQL, 140 remote-link, 151 page fetches) | 70 |
| Held-out (H1, H2) | 34, the same pages | 6 of 7 | 62 (3 JQL, 25 remote-link, 34 page fetches) | 18 |

R1 alone is 70 REST calls (2 JQL, 34 remote-link, 34 page fetches) against 15 for the graph. All of this is checked in `test/rest-chain.test.js`.

**What the model assumes, and what would change the row.**

- That the remote-link endpoint returns Jira's automatic "mentioned in" links. Most pages in the corpus reach a work item through a smart link in the page body, and an early test saw Jira turn those into remote links through the graph. If the REST endpoint doesn't return them, the chain finds only the three pages with an explicit remote link (P105, P504, P603).
- One fetch per page. Half the REST calls are page fetches. The Confluence v2 API lists a bulk read by id, which this app has not tried; with it the modeled labeled count is 156 calls instead of 301, about twice the graph's instead of four times. The per-work-item remote-link calls are the part REST can't batch.
- Measured on Dec 2, 2026 with `eval/rest/live.mjs` on the dev site (project PWIT2): labeled 304 calls (10 JQL, 142 remote-link, 152 page fetches) one page at a time, 158 with the bulk read `GET /wiki/api/v2/pages?id=...`, the same pages either way; held out 64, or 32 with the bulk read. Recall 23 of 25 and 6 of 7, as modeled. The extra calls over the model (304 against 301, 64 against 62) come from test work items on that site (two collection tasks and one extra link on PWIT2-11), not from the chain. The remote-link endpoint does return the "mentioned in" links. The graph count was measured on the same site on Dec 8 with the setup page's graph-only benchmark: 126 calls, 18.5 seconds, 23 of 25 (eval/results/2026-12-08-graph-calls-live.md). That site carries work items from earlier setups, so both live counts run above the clean-corpus model (301 REST, 70 graph). Results: `eval/results/2026-12-03-rest-live.md`.
- The live benchmark run replaces these numbers. Its output carries `rest`, `restCalls`, `restMs`, `restLinks` (explicit against "mentioned in") and `restCoverage` beside `graph`, `graphCalls` and `ms` for each request.

The chain finds the same labeled records as the graph on this corpus, and it runs as the same user. What the graph changes is the cost and the shape: one query shape per hop with 25 link rows a call, against three REST clients with their own paging and error shapes and one call per work item.

## The search record

`src/ledger/state.js` holds one ledger per request in Forge KVS under `ledger:<issueKey>`. Every function returns a new ledger.

- `mergeRun` adds a run and its candidates. Existing decisions survive a rerun; records no longer found are flagged, not deleted.
- `mergeKeywordHits` does the same for keyword hits.
- `mergeFiles` (`src/ledger/collect.js`) adds the files custodians attached to their tasks as records of kind `file`, keyed by attachment id. The `refreshCollection` resolver reads each task's `attachment` field on Refresh answers. Nothing joins after a send.
- `setRelevance` needs a reason. `setDisclosure` only works on a responsive record and, to withhold, needs an exemption from `KY_EXEMPTIONS` and an explanation of how it applies. A file is released whole or withheld, never redacted, and one over 10 MB can't be released.
- `canRespond` lists every reason the request isn't ready: no search, records without a relevance decision, responsive records without a disclosure decision, or a delay missing its explanation or date.
- `ledgerHash` is a SHA-256 of the scope, records, decisions and delay, with keys sorted. Rerunning a search that returns the same records gives the same hash.

Each save also writes the `responsive` issue property (`received`, `due`, `ready`) for JQL.

Besides `ledger:<issueKey>`, the public log keeps its switch and rows under `publiclog:on` and `publiclog:rows`, and the exhibit under `publiclog:exhibit` (`PUBLIC_EXHIBIT` in `src/ledger/publiclog.js`). `respond` writes the exhibit only for a request the seeder created, and only while the public switch is on.

## Drafted decisions

Drafting runs the way the search does: the panel drives it, one resolver call at a time, and each call picks up where the last one stopped. Once the graph search, the keyword search or both finish, the panel calls the `draft` resolver in a loop until it reports done or an error, or until 3 calls in a row draft nothing (`trackStall` in `src/drafts/loop.js`), when it says "Drafting stopped: the model didn't answer. Draft it again later." Drafting moves on only while the panel is open, so when the panel opens on a request with records not yet drafted, no response sent and drafts available, it starts the loop once (`resumeOnOpen`), never while a search runs. Drafting doesn't use the busy flag that disables the record buttons, so the clerk can decide by hand while it runs, and the panel shows "Drafting N of M".

**One call.** `draftStep` in `src/drafts/run.js` reads the ledger, never writes it, and drafts at most 3 records (`PER_CALL` in `src/drafts/store.js`). The first call of a request picks the model once: the cheapest active model of the haiku class from the Forge LLMs model list (`pickModel` in `src/drafts/model.js`), claude-haiku-5-5 on our sites. A site with no active haiku model stores "Drafts aren't available on this site." and calls nothing. A model list that fails returns the same line, which the panel shows as plain text, not an error, and isn't stored, so the next search asks again. On a price tie `pickModel` takes the newest version in the model id. The timing keeps the resolver inside Forge's 25 seconds with room for the view it returns:

- 18 s budget for the call (`budgetMs`).
- No new record starts after 10 s (`budgetMs` minus `reserveMs` of 8 s).
- Each model call times out after 7 s, or at the end of the budget if that comes first. A record whose call timed out isn't stored, so it stays pending and the next call drafts it. The same goes for a model error (a rate limit, the site's token limit): nothing is stored, the call goes on to the next record, and a later call tries it again. The app's hourly quota (`FORGE_LLMS_USAGE_QUOTA_EXCEEDED`) is the exception: no call can succeed until the next hour, so drafting stops on the first one.

**One record.** A page is read as the clerk at the version under decision (`chosenVersion`) and turned to text with `htmlToText`; whiteboards, databases and files are drafted from their title and path only. A page the clerk can't open is dropped without a model call. `buildDraftMessages` in `src/drafts/prompt.js` fences the request and the record as untrusted data, cuts text over 6,000 characters and says so, adds the graph paths (or "by keyword search only, through no work item"), whether the record shares a word with the request (the same split as the record list), and the exemption list with its statute text. One record goes to each model call, so one record's text can't reach another's draft. `judgeReply` and `checkDraft` (`src/drafts/check.js`) then keep the draft only if the exemption is on `KY_EXEMPTIONS`, the quote is at least 4 words or the whole title with no ellipsis, `containsPhrase` finds the quote in the record text or title, the reason, quote and explanation are within 600, 400 and 800 characters, and a withholding's explanation is fit to send. The explanation is printed in the letter ("How it applies: ..."), so it is dropped if it repeats 4 words in a row of the quote or the record text, puts the record's words in quotation marks, or speaks to the clerk; the prompt (`PROMPT_VERSION` v2) tells the model the same. The quote never leaves the drafts store: `acceptPlan` copies the reason and the explanation, not the quote, so the letter, the search record page and the appeal note never show it. Anything else is stored as a drop with a reason the clerk can read, and every drop offers Draft it again.

**Where drafts live.** Drafts are kept in KV under `drafts:<issueKey>`, apart from `ledger:<issueKey>`, the way custodian suggestions are, so a draft can never overwrite or pass for a decision. Each record's entry holds the draft or the drop, the version it was drafted from, the time and the token usage. Each record is merged into what's stored at that moment, so a stale mark or a redraft written meanwhile survives. A record decided by hand is skipped, and a hand decision always wins. `redraft` clears one entry and drafts it again; `restart` clears all of them and picks the model again.

**Agree.** The `acceptDraft` resolver runs `recheckForAccept` first: `acceptPlan` refuses a stale draft, a dropped one, a record with no draft and a record already decided by hand. Then the record is read again as the clerk at the chosen version and the stored draft is checked against it. A draft that no longer checks is marked stale and not accepted. On a drafted withholding, Change opens the withhold controls filled in from the draft, and saving sends relevance and disclosure in one `decide` call as a hand decision. Agree is disabled while a search runs or another accept is in flight. A draft that passes is written through `setRelevance` and `setDisclosure` with `drafted: { model, at }`, so `canRespond`, the hash and the search record page treat it as the clerk's decision with its provenance ("Accepted from a draft (claude-haiku-5-5, 2026-12-03)").

**Bulk accept.** `confidentBucket` in `src/drafts/bucket.js` is every undecided, current, not-responsive draft on a record that shares no word with the request. It never holds a responsive draft or a withholding. `acceptConfident` would re-check each one (4 at a time, 15 s budget, a record not re-checked is skipped) and accept the rest. `BULK_ACCEPT` is false and the resolver refuses, because the drafts eval found a labeled-responsive record (P203) in that group (`eval/results/2026-12-03-drafts.md`).

**Draft the whole response.** The `letterPreview` resolver runs `applyDrafts` on a copy of the ledger and renders the letter from it. Nothing is saved. The panel shows the letter line by line and the count from the live view: "N records still need you: W withholdings to open, A drafts to agree, X without a usable draft" (`needCounts`, `stillNeedLine`).

**Rovo and MCP.** The `draft-decisions` action (`draftWith` in `src/rovo.js`) calls the same `draftStep` in a loop with a 20 s budget, stops when a call drafts nothing new, and returns "Drafted N of M records. The clerk reviews them in the Silcrow panel; nothing is decided until the clerk agrees." `get-request` shows a current draft next to "decision: none", marked "draft:".

**The eval.** The `draftBenchmark` resolver runs only from the setup page and only where the Forge environment variable `DRAFTS_BENCHMARK` is "on" (`draftBenchmarkOn` in `src/drafts/bench.js`); no environment sets it, and the setup page shows its buttons only then. It runs the benchmark search once per labeled request, caches that ledger under `draftbench:ledger:<id>`, and drafts it with the same `draftStep` under one key per prompt version, model and arm (`DRAFTBENCH-v2-<cls>-<path|nopath>-<id>`), with a 20 s budget, a 14 s model timeout and a running spend tally that stops at $6. Rows come from `benchRows` in `src/drafts/bench.js` and are scored by `eval/drafts/score.mjs`.

## Suggested redactions

**What it is.** On a page or a work item the clerk is about to release, the panel asks the `suggestRedactions` resolver for phrases to redact under KRS 61.878(1)(a). `suggestFor` in `src/suggest/run.js` reads the record as the clerk at the version under decision, sends its text alone to the model the request's drafts use (the request text isn't sent), and passes the reply to `checkSuggestions` in `src/suggest/check.js`. A phrase is kept only if `countMatches` in `src/ledger/redact.js`, the function the redaction itself counts with, finds it in the record; its kind is one of the eight in `KINDS`; it holds a digit or an @; and it isn't in the title, which is printed as it is. At most 20 are kept. Names are never suggested.

**Where the phrases go.** To the panel, in the resolver's answer, and into KV under `suggest:<issueKey>`, one entry per record: `{ version, prompt, suggestions, cut }`. The version is the number of the page version that was read, or a work item's updated time, which moves with every edit and comment. A later call for the same version and prompt returns the kept list, counted again on the text just read, with no model call; a new version makes one call and replaces the entry. A reply that fails its check isn't kept. This is the same store, on the same site, where the ledger keeps the phrases a clerk types, and it exists because a judge's site has 500,000 Forge LLMs tokens per model and a panel is opened many times. `respond` deletes the key after a send. No other module reads it: not the view, the letter, the search record, the exhibit, the public log or the status page. `suggestFor` has no logging call; the resolver logs `{ kept, dropped, cached }`. A model error's message isn't passed on, since it could repeat what was sent. The panel holds the answers in its own state (`sugs`), not on the view. It asks for the first 12 rows that want them without a click, one at a time, once drafting is done; any other row has a Suggest redactions button. `wantsSuggestions` in `src/suggest/copy.js` picks the rows: undecided with a usable draft that releases or that withholds under KRS 61.878(1)(a), or marked responsive with no release decision yet.

**What a tick does.** Nothing is ticked for the clerk. On a draft that releases, ticked phrases ride on Agree: `acceptDraft` gets `{ redactions, explanation }`, `recheckForAccept` looks for each phrase in the record again, and `acceptPlan` turns the release into a release with redactions under KRS 61.878(1)(a) through the same `setDisclosure` a typed phrase goes through, so the explanation can't hold a phrase and the send still fails closed. On a record already marked responsive, ticked phrases join the typed ones. Under a draft that withholds a whole record under KRS 61.878(1)(a), the panel offers a release with the ticked phrases redacted, quoting KRS 61.878(4) and 26-ORD-204 on separating exempt material; that one is saved as the clerk's own decision, not as an accepted draft. One exemption per record is still the limit.

**The test.** `eval/redactions-PROTOCOL.md`, `eval/redactions-key.json` and `eval/results/2026-12-05-redactions.md`: three keyed details in the seeded records, all found, nothing else suggested.

## Decided before

`src/ledger/decided.js` is pure and the panel bundles it; the one write is in `src/ledger/carry.js`, which imports `state.js`. Only Confluence pages are indexed: a work item record has no page id, so `decidedEntries` and `earlierFor` skip it. Carrying one would need its own key, the issue id and its updated time.

**The index.** At the end of `respond`, `decidedEntries` turns the sent ledger into entries keyed by Confluence page id: `{ requestKey, sentAt, version, outcome }`, with `exemptionId` and `explanation` for a withholding. `outcome` is released, redacted or withheld. A released page takes the version of the file that was sent (`responded.files`). A withheld page takes `latest.number` from the request's `versions:<issue key>` value, which the `pageVersions` resolver wrote the last time the panel listed the records. A page with no version in either place is left out. Not responsive records, attached files, whiteboards, databases and emails are never indexed. `mergeIndex` keeps the later send for a page, and the result is stored under the KV key `decided:index`. A failed write is logged and never undoes the send.

**The panel.** `view()` returns `earlier`: the index entries for this ledger's own pages, minus the request's own (`earlierFor`), never the whole index. The panel runs `decidedFacts` over that and the version facts it already loads. A page is `same` when the version this request would send (the clerk's chosen version, or the newest) equals the stored version and, unless the clerk chose an older version, the newest version's `createdAt` is no later than the earlier `sentAt`. Anything else is `changed`; a page with no version read is `unread`. `decidedLine` and `decidedSummary` make the row line and the line above the records.

**Agree.** The `agreeEarlier` resolver reads the page's newest version again (`GET /wiki/api/v2/pages/{id}/versions?limit=1`, as the clerk), runs `decidedFacts` on it, and calls `carryDecision`. `carryPlan` refuses a record that already has a decision, a changed or unread page, a redacted release, and a withholding the panel didn't have open (`opened`). The write goes through `setRelevance` and `setDisclosure` with `carried = { from, sentAt, version }` stored on both decisions, the way `drafted` is, so `ledgerHash` covers it and a later hand decision drops it. A decision without it has no `carried` key, so ledgers made before this have the hash they had. `renderLogPage` adds "Carried from REC-n." beside each carried decision. The letter is rendered from the decisions alone and names no other request.

**The follow-up question.** The setup page has two buttons, both through `fileAnother` in `src/setup/plan.js`. "Seed another sample request" (`seedSample`) files the sample's own text again with no custodian, as it always has. "Seed a follow-up question" (`seedFollowUp`) files `FOLLOW_UP` (`src/seed/sample.js`): another question about the same intersection, the phrase "5th and Main", no custodian. Both keys go in `moreSamples`; a follow-up's key also goes in `followUps` in the seed state, and `view()` gives a follow-up no answer key.

## Resolve gate and send

The workflow validator reads the ledger and returns `canRespond`'s reasons as the error message. The setup page attaches it to the resolve transition of the service project it created: it reads the workflow (`POST /rest/api/3/workflows`), finds the rule in `GET /rest/api/3/workflows/capabilities`, adds it with a fresh `parameters.id` to the transition whose name or target mentions "resolv", validates, updates, and reads it back through `GET /rest/api/3/workflow/rule/config`. It never edits a workflow of a project it did not create; there the row shows the manual clicks instead.

`respond` in `src/index.js`, in order:

1. Checks `canRespond` and that nothing was sent before.
2. `uploadReleased` in `src/forge.js` fetches each page marked responsive and released as the clerk (`export_view`, falling back to `storage`) and wraps it in an HTML file with a header naming the page, version, date and request. A released custodian file is downloaded and sent byte for byte under its own type. All files go to the service desk as temporary attachments, in multipart calls of up to 5 files run side by side. More than 15 records or 10 MB of custodian files (`sendCapError`), or any fetch or upload failure, stops here and nothing is sent.
3. Creates the production log page in the setup space (`renderLogPage`): scope, every query with parameters, rows and timing, the keyword CQL, coverage, every record with its paths and both decisions, collection tasks, the delay, and the hash. If this fails, nothing is sent.
4. Posts the letter (`renderLetter`, converted by `toAdf`) as a public comment through the Jira platform comment API. ADF keeps "(1)(i)" from being read as wiki markup. The letter names each attached file.
5. `attachUploaded` posts one public comment carrying the files through the service desk API, so the customer can see them. If this fails, the request is not resolved and the panel says to attach the files by hand.
6. Resolves the request with a done-category transition, preferring one named like "Resolve" and never one named like "Cancel". It sets the "Done" resolution when the site has one and otherwise makes the bare move (`transitionBodies` in `src/setup/plan.js`), and records a note the clerk can read if Jira refuses.

After the send, when the connector is connected, the panel calls `letterToGraph` (`src/index.js`). It writes one conversation and one message into the Teamwork Graph carrying only the subject ("Response letter for REC-38, sent 2026-12-04"), the search record page as its link, and an association to the work items on the released and withheld records' paths. No letter text, record titles, explanations or names go into the graph copy (REVIEW-S1 B1). A later search that walks those work items reads it back and shows "Answered before: the letter sent Dec 4 for REC-38 names records on ...". The panel says plainly if the write fails; the response itself is already sent.

## Clock

`dueDate(received, holidays, afterHours)` moves the received date to the next business day when the request arrived after hours (the clerk's checkbox), on a weekend or on a closed day, and treats that day as day zero (26-ORD-370, 25-ORD-214). It then counts five business days forward. It works on calendar dates only, never timestamps, so a time zone can't move a deadline. The received date defaults to the ticket's creation date in Eastern time (`localDate`), and the clerk can change it. `businessDaysLeft` drives the panel's countdown and goes negative after the deadline.

`KY_HOLIDAYS` in `src/clock/ky-holidays.js` is the set of days state offices close under KRS 18A.190, with its observed-day shift (Saturday to Friday, Sunday to Monday), presidential election day, and the Governor's extra days as the Personnel Cabinet published them through 2027. Where AG decisions disagree on whether a day counts, the clock counts it as a business day, so the clerk sees the earlier date. That is product policy, not a reading of the law, and the panel says it beside the deadline. It covers the KRS 2.110-only days (Lincoln's and Washington's birthdays among them), Juneteenth and Good Friday. Good Friday is the v2.1 change: v2 skipped it, and both of v2's held-out misses that ran later than the AG were Good Friday 2024 (24-ORD-109, 24-ORD-256). v2.1 was changed after that run, so it has no independent held-out score (`eval/results/2026-11-14-clock-v2.md`).

## Scopes

From `manifest.yml`: Teamwork Graph reads for users, Jira issues, Confluence pages and remote links; Jira read and write, Jira user read, and Jira configuration (setup only: the demo projects, the "Done" resolution, the resolve rule); service desk request read and write, and request type read and write (setup only); Confluence search, space read and write, page read and write; and app storage. Teamwork Graph reads for external messages and conversations (`read:graph:message:external`, `read:graph:conversation:external`), used only for the mail walks over this app's own connector data. No scope reads anyone's real mailbox, calendar or files outside Jira and Confluence.
