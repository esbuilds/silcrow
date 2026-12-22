# Race and install runs behind the video's timing claims

These are measurements, one run each, on fictional data we seeded. No clerk timed them. They back the video's "Listed in 0:46. By search alone: found at 3:40, sure at 7:17" and the install times on the Devpost page.

## Race, Dec 10, a fresh test site, REC-1

Two agents worked the same request. One used only Jira and Confluence search. The other used Silcrow. A third agent refereed from the click log and file times.

| | Search alone (Jira and Confluence) | Silcrow |
|---|---|---|
| Key pages found (key: 4 pages from eval/labels.json R4, plus 2 work items) | 4 of 4, and 2 of 2 work items | 4 of 4 (graph 3, keyword 2, one by both), and 2 of 2 work items |
| Missed | 0 | 0 |
| Searches | 30 logged (16 Jira, 14 Confluence) | 1 press that runs 2 searches |
| Time to the last key page open | 3:40 | |
| Time to "nothing else out there" | 7:17 | |
| Time from opening the request to the final list | | 0:46 |
| Time to a sent letter | not attempted | 2:38 |

Caveats, from the referee:
- Both arms found the same records; the difference is time and paperwork, not recall.
- The two arms stop at different points. 7:17 is when the search-only agent was sure of the list, and 0:46 is when Silcrow's list was on screen, undecided. 3:40 against 0:46 is the like-for-like pair.
- App times come from the agent's own output, checked against file times to within a second or two.
- In that run the app released a resident's phone number that the search-only agent flagged. The Agree path now stops on suggested redactions first (production 10.11.0, Dec 10, checked live).
- One run each. Source: the run reports and click log in our development notes, not in this repo.

## Install to a sent response

| Run | Site | Install link opened to the full record list | Install link opened to a sent response |
|---|---|---|---|
| Dec 8 | brand-new Free site | 5:16 | 9:25 |
| Dec 12 | freshly provisioned Codegeist development site, production 10.14.0 | | 11:28, about three minutes of it spent on our own script's detours |

Both runs were scripted by an agent following JUDGES.md. On the Dec 12 site Confluence's index trailed Build by about eight minutes (development notes, not in this repo).
