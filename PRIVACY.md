# Silcrow privacy policy

Last updated December 21, 2026.

Silcrow is a Forge app for Jira Service Management and Confluence. It helps a records clerk answer a public records request:
- it finds the Jira work items and Confluence pages connected to the custodians the clerk selects;
- it requests a draft decision for each record when Forge LLMs is available, for the clerk to agree to or change (a record can still need a manual decision);
- it records the clerk's decision on each one;
- it sends the response.

## Where your data goes

Silcrow runs on Atlassian's Forge platform and is eligible for the Runs on Atlassian program (`forge eligibility` on Dec 21 reported 10.51.0, the production version, eligible). It declares no external egress, so the app itself makes no calls to any server outside Atlassian, and installing it gives the developer no login to your site.

Silcrow uses these Atlassian services to process data beyond its own code (an enabled MCP client can also receive information requested as the signed-in user, below):
- Forge LLMs, for the drafts and the suggested redactions.
- Rovo, if it is turned on for the site.
- The Atlassian MCP server, which an admin can turn on.

They're described below.

## Drafts (Forge LLMs)

To draft a decision, the app sends a record's text (for a sample email from the connector, only its subject; for an email from a mailbox a custodian attached, its headers and text) and the request's text to a large language model (Claude) through Atlassian's Forge LLMs, which Atlassian hosts. The model's reply is stored as a draft next to the record. A draft counts for nothing until the clerk agrees to it or decides the record by hand. If Forge LLMs isn't available on a site, no drafts are made.

Suggested redactions work the same way: a record the clerk is about to release goes to the model, which points at personal details such as a phone number or a home address. Code also looks for phone numbers, email addresses and Social Security numbers, inside the app and without the model. The suggestions are shown to the clerk only, never logged, and deleted when the response is sent.

## What the app reads

- **As the signed-in clerk:** the Jira work items, Confluence pages, users and Teamwork Graph links that clerk can already see, and the service requests and request types in the records project. These reads never go past the clerk's own permissions.
- **A mailbox a custodian attached,** as the clerk: when a custodian attaches an .mbox file to their Silcrow task, the app opens it, up to 5 MB and 500 emails. The file stays on the Jira task, where anyone who can open that task can read all of it. The app keeps the subject, sender, date and fingerprint of each email it lists as a record, and the reason it was listed, but not the text. It reads the file again whenever the text is needed. Anyone who can open the request in Jira sees those subjects and senders in the panel; reading an email's text, or the emails it left off the list, needs the Resolve issues permission, and that list is read from the file each time and not kept. None of this mail goes into the Teamwork Graph.
- **As the app itself,** three narrow reads:
  - a page's space id, for a link that doesn't name its space (never the page's title);
  - a space's key from its id;
  - the service desk's project key, so the request form can show the due date to a visitor who may not be signed in.
- **The Teamwork Graph connector,** if an admin connects it: it reads the fictional sample archive that ships with the app: five documents and three sample emails. It reads nothing outside the app. The sample objects are visible to everyone on the site, not limited by permissions.

## What the app stores

The app keeps one search record per request in Forge app storage on your site. It holds:
- the scope;
- which records were found and the path that found each one;
- the clerk's decisions and reasons;
- the collection tasks;
- a hash of the record.

Drafts are stored apart from the search record, also in Forge app storage.

This data stays in your site's Forge storage. After the app is uninstalled, Atlassian keeps hosted app data for 28 days, and a recovery request can be made within 21 days ([Forge storage](https://developer.atlassian.com/platform/forge/storage-reference/)). Replies, files and pages the app wrote to Jira and Confluence are separate copies and stay until someone deletes them.

## What the app writes to your site

- **On the request:** the response letter and released files, posted as public replies, and the status change when the clerk sends; the delay notice and any page sent after a rerun, also public replies; internal notes for the appeal draft and reruns.
- **In Confluence:** a production log page and, when one is created, a search declaration page for each response, and the space that holds those pages.
- **In Jira:** the two projects, the request type and the fictional work items and requests that setup creates, and the custodian tasks that Ask custodians creates.
- **In the Teamwork Graph,** if an admin connects the connector:
  - the fictional sample archive documents and the three sample emails;
  - after a send, a short note of the letter (its subject and the work item keys of the records it names, never the letter's text), tied to those work items.
- **A public log page, visible without signing in,** once an admin turns it on:
  - For each response: its request key, the dates received, due and answered, whether a delay notice went out, the counts in the Released, With redactions and Withheld columns, the exemptions cited, and the first 16 characters of its hash. No file names, record titles, names or reasons.
  - The one exception is the latest seeded sample request. It appears below the table as an exhibit, with its record titles, paths, decisions, the exemption and explanation for each withholding or redaction (the same explanation its letter gives the requester), what the search covered, and the letter. An email from a custodian's mailbox is named there only when it was released. The relevance reasons the clerk typed, the redaction phrases, the request text and the requester's private status link are left out, and any real person's name the setup mapped reads "a staff member". The letter in it is published as sent, minus the status link and the search declaration link, so any custodian note or closure reason in that letter is public too. Only names the setup mapped onto real people are replaced, so keep real names and private material out of free text.
  - The page also lets a visitor check a file they received. The visitor's browser computes the file's SHA-256 and sends only that hash, which the app compares with the released files' hashes. The file itself never leaves the browser.
  - The page's due-date picker sends the date a visitor picks to the app, which counts the due date and sends it back. Neither the date nor a checked hash is stored.

## Where data leaves your site

Data reaches people outside the site four ways, each on purpose:
- the letter and released files, posted to the requester on the request (the letter carries a private status link that opens the request's status without signing in);
- the requester's panel in the customer portal;
- the public log, off until an admin turns it on;
- the MCP tools, off until an admin turns them on (below).

## Rovo

If Rovo is turned on for your site, the clerk can ask the Silcrow agent to propose a scope or draft decisions. That request is handled by Atlassian Rovo under Atlassian's own terms.

## MCP tools

Silcrow's ten tools (read a request, how it was searched, its decisions, its open leads and its clock; list the open requests by due date; check a sent response; explain a record; propose a scope; draft decisions) are off until an organization admin turns them on under Connected apps (under "MCP-compatible apps", Enable tools).

Once they're on, an MCP-compatible client that a signed-in user connects through Atlassian's MCP server can use them as that user. That client then receives the request text, the record list and the search details it asks for. It is one of the four ways listed above, and it happens only by the admin's choice and the user's sign-in.

No tool decides a record, sends a response or changes the clock.

## What the app does not do

- It doesn't use analytics or tracking.
- It doesn't sell data, and shares it only in the ways described above.
- From people who submit requests it stores only what they type into your service portal. A visitor to the public page can choose to submit a date or a file's hash; the app processes these without storing them.

## Contact

Questions about this policy: open an issue at https://github.com/esbuilds/silcrow/issues. Don't post private records in a public issue.
