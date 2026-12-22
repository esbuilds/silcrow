import { crosscheckLines } from '../retrieval/crosscheck.js';
import { refused } from '../graph/client.js';
import { MAIL_SOURCE } from '../retrieval/mail.js';
import { viaLine } from '../mail/lines.js';
import { inWorkItemGroup, isWorkItem, workItemPathLines, workItemCoverageLines } from '../retrieval/workitems.js';

// Words the clerk sees. Kept pure so the copy rules are tested: never claim a complete search,
// always say what was not searched, never name a record the clerk cannot open.

export const pathText = (p, title) =>
  `${p.custodian}, ${p.relation}, ${p.workItemKey}, ${p.via === 'content_link' ? 'linked from' : 'links to'}, ${title}`;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The blind-spot meter (src/retrieval/blindspot.js). s: { spaceKey, count, custodians }. Counts and space keys only:
// the app says what it could not see and never whether the search was adequate. The clerk decides.
const workItemsOf = names => names.length === 1 ? `${names[0]}'s work items` : names.length ? `the work items of ${names.join(' and ')}` : "the custodians' work items";
const inSpace = key => (key ? `in space ${key}` : 'in a space the link does not name');
export const blindSpotLine = s => `This search could not open ${plural(s.count, 'page', 'pages')} linked from ${workItemsOf(s.custodians)}, ${inSpace(s.spaceKey)}. ${s.count === 1 ? 'It' : 'They'} may be restricted or deleted.`;
export const BLIND_SPOT_BUTTON = 'Ask the space owner';
export const blindSpotRecordLine = spaces => `Linked but not opened by the clerk's search: ${spaces.map(s => `${plural(s.count, 'page', 'pages')} ${inSpace(s.spaceKey)}`).join(', ')} (restricted or deleted).`;
export const blindSpotNote = (issueKey, spaces) => [
  `Records request ${issueKey}. The search ran as the clerk and could not open pages linked from the custodians' work items. They may be restricted or deleted.`,
  ...spaces.map(s => `Space ${s.spaceKey || '(not named in the link)'}: ${plural(s.count, 'page', 'pages')} linked from ${workItemsOf(s.custodians)}.`),
  'Space owner: please check whether these pages still exist, search the ones that do for records that answer this request, and tell the clerk on this request what you find. This is an internal note. Nothing has been sent to the requester.',
].join('\n\n');

// What each graph query reads, in the clerk's words. The raw error text stays on the search record's query table.
const QUERY_WORDS = {
  atlassianUserAssignedJiraWorkItems: c => `work items assigned to ${c}`,
  atlassianUserReportedJiraWorkItems: c => `work items ${c} reported`,
  assignedToLinkingPages: c => `pages linked from work items assigned to ${c}`,
  reportedToLinkingPages: c => `pages linked from work items ${c} reported`,
  assignedToRemoteLinks: c => `links on work items assigned to ${c}`,
  reportedToRemoteLinks: c => `links on work items ${c} reported`,
  pageByAri: () => 'linked pages',
  userCreatedWhiteboards: c => `whiteboards ${c} created`,
  userContributedWhiteboards: c => `whiteboards ${c} contributed to`,
  userCreatedDatabases: c => `databases ${c} created`,
  userContributedDatabases: c => `databases ${c} contributed to`,
  workItemMessages: k => `messages that mention ${k}`,
  workItemConversations: k => `mail threads that mention ${k}`,
  userCreatedPages: c => `pages ${c} created`,
  userContributedPages: c => `pages ${c} contributed to`,
  userMentionedPages: c => `pages that mention ${c}`,
};
// The plain words for one graph query, as the coverage lines name it.
export const queryWords = (query, custodian) => (QUERY_WORDS[query] || (c => `${query}${c ? ` for ${c}` : ''}`))(custodian);

export const notSearchedLine = f => `Not searched: ${(QUERY_WORDS[f.query] || (c => `${f.query}${c ? ` for ${c}` : ''}`))(f.custodian)} (${
  refused([f.errors]) ? 'the Teamwork Graph refused this query' : 'the query failed'}; press Search the graph to try again).`;

// Rows came back together with an error (src/graph/client.js paginate): searched, so not "not searched", but incomplete.
export const partialLine = f => `Some results may be missing: ${(QUERY_WORDS[f.query] || (c => `${f.query}${c ? ` for ${c}` : ''}`))(f.custodian)} (the Teamwork Graph answered with an error alongside its results; press Search the graph to try again).`;

// Limits of the graph itself, tied to this request's dates. Facts checked on developer.atlassian.com, 2026-11-26.
//
// Retention. content_entity_links_entity (page links work item, used by assignedToLinkingPages, reportedToLinkingPages
// and the backward pair): Canonical, TTL 730 days.
//   https://developer.atlassian.com/platform/teamwork-graph/api-reference/relationship-types/content-entity-links-entity/
// TTL "specifies the retention period for relationship data, determining how far back in time the relationship remains
// queryable": https://developer.atlassian.com/platform/teamwork-graph/glossary/
// atlassian_user_assigned_jira_work_item, atlassian_user_reported_jira_work_item and
// jira_work_item_links_jira_work_item_remote_link: Canonical, and their pages state no TTL, so no line is printed for them.
//   https://developer.atlassian.com/platform/teamwork-graph/api-reference/relationship-types/atlassian-user-assigned-jira-work-item/
//   https://developer.atlassian.com/platform/teamwork-graph/api-reference/relationship-types/atlassian-user-reported-jira-work-item/
//   https://developer.atlassian.com/platform/teamwork-graph/api-reference/relationship-types/jira-work-item-links-jira-work-item-remote-link/
export const LINK_TTL_DAYS = 730;
//
// Silent empty. "A query that reads an object type you weren't granted comes back successful and empty", and "a missing
// scope anywhere in the traversal empties the whole result":
//   https://developer.atlassian.com/platform/teamwork-graph/scopes/#what-happens-when-a-scope-is-missing
// No control query: the only always-answerable probe we have registered is pageByAri, and it needs the same page scope.
// The Jira comparison (crosscheck) already acts as the control for work items.
//
// Lag. Not documented. Our own setup page shows the graph catching up with newly seeded work items over minutes
// (README, "the graph lags the seed"), so the line stays vague on purpose.
const LAG_DAYS = 2;
const FAMILY_WORDS = {
  workItems: 'work items assigned to or reported by the custodians',
  linkedPages: "Confluence pages linked from the custodians' work items",
  remoteLinks: "links on the custodians' work items",
  personPages: 'pages the custodians created, contributed to or are mentioned in',
};
const DAY = 864e5, DATE = /^\d{4}-\d{2}-\d{2}$/;
export const daysBefore = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

// limits: { from, to, on, empty } from runSearch. Older runs carry none and get no lines. Dates and family names are
// checked here because a browser-run search sends its own coverage.
export function graphLimitLines(limits) {
  if (!limits || ![limits.from, limits.to, limits.on].every(d => DATE.test(d || ''))) return [];
  const { from, to, on } = limits, lines = [];
  const cutoff = daysBefore(on, LINK_TTL_DAYS);
  if (from < cutoff) lines.push(`Links between Confluence pages and work items expire from the Teamwork Graph after ${LINK_TTL_DAYS} days. This request's range starts ${from}, before ${cutoff}, so a page linked to a work item before ${cutoff} may no longer be found through that link. It was found only if the keyword search found it or a remote link on the work item points to it.`);
  for (const f of (Array.isArray(limits.empty) ? limits.empty : []).filter(f => FAMILY_WORDS[f]))
    lines.push(`The graph returned nothing for ${FAMILY_WORDS[f]}. If the app's Teamwork Graph access was switched off for this site, that looks the same as no records, so treat this path as not searched.`);
  if (to >= daysBefore(on, LAG_DAYS)) lines.push('Links made in the last day or two may not have reached the graph yet.');
  return lines;
}

// Email (src/retrieval/mail.js). With a connector connected, the mail walks ran from every custodian work item;
// without one, email is not searched and says so. Shared drives and paper are never searched.
export function emailLines(mail) {
  if (!mail) return ['Email: not searched, because no mail archive is connected. Shared drives and paper: not searched, because Silcrow can\'t reach them. Track them as collection tasks below.'];
  const archives = plural(mail.archives, 'connected mail archive', 'connected mail archives');
  return [
    mail.failed
      ? `Email: partly searched through the Teamwork Graph, ${archives}: ${mail.failed} of ${mail.walks} mail queries failed, listed below as not searched. Shared drives and paper: not searched, because Silcrow can't reach them. Track them as collection tasks below.`
      : `Email: searched through the Teamwork Graph, ${archives}. Shared drives and paper: not searched, because Silcrow can't reach them. Track them as collection tasks below.`,
    `Messages that mention the custodians' work items: ${plural(mail.kept, 'message', 'messages')} found${mail.threads ? ` in ${plural(mail.threads, 'thread', 'threads')}` : ''}. A message reaches the graph a few minutes after the archive loads it, so a message added in the last 15 minutes may not be found yet.`,
    ...(mail.outOfWindow ? [`${plural(mail.outOfWindow, 'message', 'messages')} left out because ${mail.outOfWindow === 1 ? 'it was' : 'they were'} sent outside the date range.`] : []),
  ];
}

// The panel's coverage box only (card T5): while no mail archive is connected on the site, the email line says where
// to go. The search record page, the exhibit and the appeal note keep the plain line, since a reader there has no
// setup page. connections: how many connections the connector's KV list holds now.
// Beside "Ask Rovo to propose a scope" until the graph has named anyone (Dec 10, the development site: asked on a fresh request, the
// agent had only the request text and named two people from it; after Run keyword search it named the custodian
// through PWIT2-11).
export const ROVO_FIRST_HINT = 'For a proposal built on the Teamwork Graph, run the keyword search first: the graph then names the people who worked on what it finds, and Rovo can propose them. Asked now, Rovo has only the request text.';
// Why a proposed scope wasn't loaded (src/ledger/proposalcheck.js). No names: the clerk may not be allowed to see what is wrong.
const BY_HAND = 'fill in the scope form by hand.';
export const PROPOSAL_NONE = `There is no proposal on this request now. Ask for a new one, or ${BY_HAND}`;
export const PROPOSAL_PERSON = `This proposal wasn't loaded, because someone it names no longer has an active account here, or you can't see that account. Ask for a new proposal, or ${BY_HAND}`;
export const PROPOSAL_ITEM_CLOSED = `This proposal wasn't loaded, because a work item it rests on was deleted or isn't open to you. Run the keyword search again, then ask for a new proposal, or ${BY_HAND}`;
export const PROPOSAL_ITEM_MOVED = `This proposal wasn't loaded, because a work item it rests on is no longer assigned to or reported by the person it was meant to connect. Run the keyword search again, then ask for a new proposal, or ${BY_HAND}`;
export const PROPOSAL_UNREAD = `This proposal couldn't be checked just now, so it wasn't loaded. Try again, or ${BY_HAND}`;
export const NO_MAIL_ARCHIVE = 'No mail archive is connected on this site (see the setup page).';
export const panelCoverage = (lines, connections) => (connections ? lines
  : lines.map(l => (l.startsWith(NO_ARCHIVE_LEAD) ? l.replace(NO_ARCHIVE_LEAD, `Email: not searched. ${NO_MAIL_ARCHIVE} `) : l)));
const NO_ARCHIVE_LEAD = 'Email: not searched, because no mail archive is connected. ';

// The count is every work item the graph returned. When some of them are records requests in the service project
// (left out by pickWorkItems), say so here, so "34 searched" isn't read as 34 of the custodians' own (Dec 10 race,
// a fresh test site: 34 searched, 8 of them the custodian's work, 26 requests).
export function searchedLine(n, w) {
  const r = Number.isInteger(w?.requests) && w.requests > 0 && w.requests < n && typeof w.project === 'string' && w.project.length <= 100 ? w.requests : 0;
  if (!r) return `${plural(n, 'work item', 'work items')} searched.`;
  return `${plural(n, 'work item', 'work items')} searched: ${n - r} ${n - r === 1 ? 'is' : 'are'} the custodians' work, and ${r} ${r === 1 ? 'is a records request' : 'are records requests'} in ${w.project}, left out below.`;
}

// Pages reached from a person (src/retrieval/personpages.js): what was listed, and what was not and why.
const personPagesLine = p => ['Pages the custodians created, contributed to or are mentioned in, where no work item links the page: ' + `${p.listed} listed.`,
  p.rest && `${plural(p.rest, 'other is', 'others are')} not listed, because ${p.rest === 1 ? 'its title shares' : 'their titles share'} fewer than two words with the request.`,
  p.built && `${plural(p.built, 'other was', 'others were')} made by Silcrow's demo Build, not written by a custodian, so ${p.built === 1 ? 'it is' : 'they are'} not listed.`,
  p.hidden && `${p.hidden} more you cannot open.`,
  p.notCurrent && `${p.notCurrent} more ${p.notCurrent === 1 ? 'is' : 'are'} not current or archived in Confluence, so ${p.notCurrent === 1 ? 'it is' : 'they are'} not listed.`].filter(Boolean).join(' ');

export function coverageLines(c) {
  const lines = [
    'Searched as you. Work items assigned to or reported by the custodians, and Confluence pages linked from them.',
    searchedLine(c.workItems, c.workItemRecords),
    ...emailLines(c.mail),
  ];
  if (c.ownTasks) lines.push(c.ownTasks === 1 ? '1 custodian task Silcrow made is not counted as a work item or a record: it asks someone to search.'
    : `${c.ownTasks} custodian tasks Silcrow made are not counted as work items or records: they ask people to search.`);
  const unreadable = c.unreadable.reduce((n, u) => n + u.count, 0);
  if (unreadable) lines.push(`${plural(unreadable, 'linked record', 'linked records')} you cannot open, linked from ${c.unreadable.map(u => u.workItemKey).join(', ')}.`);
  if (c.unresolvedLinks) lines.push(`${plural(c.unresolvedLinks, 'link', 'links')} could not be resolved to a Confluence page.`);
  if (c.outOfWindow) lines.push(`${plural(c.outOfWindow, 'page', 'pages')} left out because ${c.outOfWindow === 1 ? 'it was' : 'they were'} last updated outside the date range.`);
  if (c.personPages) lines.push(personPagesLine(c.personPages));
  if (c.ownPages) lines.push(`${plural(c.ownPages, 'page', 'pages')} Silcrow wrote itself ${c.ownPages === 1 ? 'is not a record' : 'are not records'}: the search record of a sent response.`);
  // Whiteboards and databases (src/retrieval/forms.js), only when their queries ran. The statute phrase is quoted from
  // KRS 61.870(2) as reproduced in 26-ORD-119 and 25-ORD-224.
  if (c.forms) {
    lines.push('Also searched: whiteboards and databases the custodians created or contributed to. KRS 61.870(2) makes a record public "regardless of physical form or characteristics." A whiteboard or database reaches the graph about 11 minutes after it is made, so one made in the last 15 minutes may not be found yet.');
    if (c.forms.outOfWindow) lines.push(`${plural(c.forms.outOfWindow, 'whiteboard or database', 'whiteboards or databases')} left out because ${c.forms.outOfWindow === 1 ? 'it was' : 'they were'} last updated outside the date range.`);
  }
  lines.push(...workItemCoverageLines(c.workItemRecords)); // card T1, only on a run that listed work items as records
  if (c.archive) lines.push(`Older records system, loaded into the graph by Silcrow's connector: searched through the graph for the requester's words, ${plural(c.archive.kept, 'record', 'records')} found${c.archive.rows > c.archive.kept ? ` (${plural(c.archive.rows - c.archive.kept, 'other document', 'other documents')} there did not match)` : ''}.`);
  // Each line once: several linked pages that failed are one line, as graphFailedCount counts them as one query.
  lines.push(...new Set([...(c.notSearched || []).map(notSearchedLine), ...(c.partial || []).map(partialLine)]));
  lines.push(...crosscheckLines(c.crosscheck));
  lines.push(...graphLimitLines(c.limits));
  lines.push('An empty result is not proof that no records exist.');
  return lines;
}

// "Check the record" (src/ledger/verify.js), on the panel and the log page's banner. Red only when something differs.
export const CHECK_SHOWS = {
  matches: { banner: 'success', lozenge: 'success', label: 'Matches', title: k => `This page matches the response sent on ${k}` },
  differs: { banner: 'error', lozenge: 'removed', label: 'Does not match', title: k => `This record no longer matches what was sent on ${k}` },
  unread: { banner: 'information', lozenge: 'default', label: "Couldn't be checked", title: k => `Part of this record couldn't be checked against what was sent on ${k}` },
};

// The production log page's title. The keyword search drops hits with exactly this shape: they are
// the app's own output, not agency records. Exact match only, so a real page about records survives.
// Kept simple: title is the only marker the shipped scopes allow (a label needs a new scope).
// Shown dates and times are in the site's time zone, like localDate (JUDGE-RUN-1217: after 7 PM eastern a UTC date read as tomorrow).
// A bare YYYY-MM-DD is already a day and passes through. The title keeps its YYYY-MM-DD HH:MM:SS shape, so isLogPageTitle reads old and new.
export const localDay = t => !t ? '' : /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : localDate(t);
export const localStamp = (iso, timeZone = 'America/New_York') => new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
export const logPageTitle = (issueKey, iso) => `Search record ${issueKey}, ${localStamp(iso)}`;
// The search declaration (src/ledger/declaration.js, declarationTitle) is the app's own output too, so it matches.
export const isLogPageTitle = t => /^Search (record|declaration) [A-Z][A-Z0-9_]*-\d+, \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(t || '');
// The request a log page belongs to, read from its title, or null for any other page.
export const logPageIssueKey = t => isLogPageTitle(t) ? t.slice(t.indexOf(' ', 7) + 1, t.indexOf(',')) : null;

export const keywordCql = phrase => `text ~ "${phrase.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}" AND type = page`;

// Calendar date of an instant in the agency's time zone (Kentucky's records offices here use Eastern).
export const localDate = (iso, timeZone = 'America/New_York') =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

// One line per custodian and work item. A remote link to a page that also smart-links the same
// work item is Jira's automatic "mentioned in" link, so it adds nothing and is dropped.
export function pathLines(paths, title) {
  const groups = new Map(), people = new Map(); // a person path (src/retrieval/personpages.js) has no work item
  for (const p of paths) {
    if (p.via === 'person') { people.set(p.custodian, [...(people.get(p.custodian) || []), p.relation]); continue; }
    const k = `${p.custodian}|${p.workItemKey}`;
    const g = groups.get(k) || { custodian: p.custodian, workItemKey: p.workItemKey, relations: [], content: false };
    if (!g.relations.includes(p.relation)) g.relations.push(p.relation);
    g.content ||= p.via === 'content_link';
    groups.set(k, g);
  }
  return [...[...groups.values()].map(g =>
    `${g.custodian} (${g.relations.sort().join(', ')}), ${g.workItemKey}, ${g.content ? 'linked from' : 'links to'}, ${title}`),
  ...[...people].map(([who, rel]) => `${who} (${rel.sort().join(', ')}), no work item links this page`)];
}

// Which search found each record, on whatever site the panel runs on. No labels needed, so a judge
// sees the graph-versus-keyword split on their own data, not only on the seeded corpus.
// Files a custodian handed over count as their own source, never as graph or keyword.
export function overlapCounts(records) {
  let graph = 0, keyword = 0, both = 0, files = 0;
  for (const r of records) {
    if (inWorkItemGroup(r.candidate)) continue; // work item records are their own group (src/retrieval/workitems.js)
    if (r.candidate.file) { files++; continue; }
    const g = r.candidate.paths.length > 0;
    if (g && r.keyword) both++; else if (g) graph++; else if (r.keyword) keyword++;
  }
  return { graph, keyword, both, files };
}

// "Records: 12 (graph 9, keyword 5, files 1)". Files only when there are some, so the heading the video
// capture reads is unchanged on a request without them.
// Documents the app's connector loaded from the agency's older records system, read back through the graph and
// matched on the requester's words (archiveRecords in src/retrieval/run.js). Listed apart: nothing here is decided or attached.
export const lastArchive = runs => [...(runs || [])].reverse().find(r => Array.isArray(r.archive))?.archive || [];
export const archiveHeading = a => `In the older records system: ${a.length}`;
export const ARCHIVE_NOTE = "Found through the Teamwork Graph. Silcrow's connector loaded the agency's older records system into the graph, and these titles share the requester's words. They aren't in the records to decide and aren't attached to the response: get each one from that system, or ask a custodian to attach it to their task, then decide the file.";
export const archiveLine = a => `older records system, title shares: ${a.matched.join(', ')}`;

// Work item records and their files (card T1) are never counted here: the heading counts what it always counted.
export function recordsHeading(all) {
  const records = all.filter(r => !inWorkItemGroup(r.candidate));
  const graph = records.filter(r => r.candidate.paths.length).length, keyword = records.filter(r => r.keyword).length;
  const { files } = overlapCounts(records);
  return `Records: ${records.length} (graph ${graph}, keyword ${keyword}${files ? `, files ${files}` : ''})`;
}

// The blank scope form (src/frontend/panel.jsx, src/ledger/scope.js). Typed searches have no answer key.
export const USE_SAMPLE_SCOPE = 'Use the sample scope';
export const SCOPE_BLANK_HINT = 'Pick a custodian and type a phrase, then press Start search record. On the sample request, Use the sample scope fills the form in instead.';
export const NO_ANSWER_KEY_LINE = 'No answer key exists for a typed search. The answer key only covers the sample scope.';
export const ZERO_RESULTS_LINE = 'The searches that ran found no records. Try another phrase, a wider date range, or another custodian.';
// Run both searches: the graph count lands seconds before the keyword count, so the heading says so meanwhile.
export const KEYWORD_BUSY = 'Running the keyword search...';
export const KEYWORD_PENDING = ' (keyword search still running)';
// While a search waits for a throttled graph (BUSY_WAITS in src/retrieval/run.js). progress: { queries, pending, phase, busy? }.
export const searchProgress = (doing, p) => p.busy ? `${doing}: Atlassian's graph is busy, so Silcrow is waiting to ask again (${p.queries} queries done, ${p.pending} to go)...`
  : `${doing}: ${p.queries} queries done, ${p.pending} to go (${p.phase})...`;
export const SLOW_LINE ='This search is taking a while. It keeps running, and the page updates when it finishes. If it stops, press Run both searches again.';

// Custodian files (src/ledger/collect.js). Each one sent is downloaded and uploaded again inside the
// 25 s resolver limit, so one file is at most 10 MB and one send at most 10 MB of files.
// Kept simple: fixed caps; send larger files outside the app until Send runs as an async event.
export const FILE_MAX_BYTES = 10 * 1024 * 1024;
export const SEND_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const fileOverCap = c => !!c.file && !(c.file.size <= FILE_MAX_BYTES);
export const mb = n => `${+(n / 1024 / 1024).toFixed(1)} MB`;
export const FILE_NO_REDACT = 'Files can\'t be redacted here. Release whole or withhold.';

// A custodian's file, and for an email why it is here: the phrase, work item, page or thread that led to it (src/mail/walk.js).
const filePathLines = c => {
  const via = c.file.email?.via || c.file.via;
  return [`${c.file.email ? `In ${c.file.filename}, attached` : 'Attached'} by ${c.file.attachedBy} to ${c.file.taskKey}`, ...(via ? [viaLine(via)] : [])];
};
// What the record row prints under the title: graph paths, or where a custodian's file came from.
export const recordPathLines = c => isWorkItem(c) ? workItemPathLines(c) : c.file ? filePathLines(c) : c.form === 'message' ? messagePathLines(c.paths) : c.form ? formPathLines(c) : [...pathLines(c.paths, c.title), ...(c.archived ? ['Archived in Confluence'] : [])];

// A message (src/retrieval/mail.js): one line per custodian and work item, "Cassi Owens (assigned), PWIT-11, mentioned
// in a message, mail archive (fictional)".
export function messagePathLines(paths) {
  const groups = new Map();
  for (const p of paths) {
    const k = `${p.custodian}|${p.workItemKey}`;
    const g = groups.get(k) || { custodian: p.custodian, workItemKey: p.workItemKey, relations: [] };
    if (!g.relations.includes(p.relation)) g.relations.push(p.relation);
    groups.set(k, g);
  }
  return [...groups.values()].map(g => `${g.custodian} (${g.relations.sort().join(', ')}), ${g.workItemKey}, mentioned in a message, ${MAIL_SOURCE}`);
}
// Answered before (card S1): a response letter this app sent earlier, found by the mail walk on the custodians' work
// items (src/retrieval/mail.js). One line per earlier request; the request on screen is never listed.
export const answeredBeforeLines = (letters, requestKey) => (letters || []).filter(l => l.requestKey !== requestKey)
  .sort((a, b) => b.sentOn.localeCompare(a.sentOn) || a.requestKey.localeCompare(b.requestKey))
  .map(l => `Answered before: the letter sent ${monthDay(l.sentOn)} for ${l.requestKey} names records on ${listKeys(l.workItemKeys)}.`);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthDay = d => `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
const listKeys = k => (k.length < 3 ? k.join(' and ') : `${k.slice(0, -1).join(', ')} and ${k.at(-1)}`);
// After a send: what the panel says about the letter's copy in the graph (src/index.js, letterToGraph).
export const letterInGraphLine = r => (r?.workItemKeys?.length && !r.error
  ? `The letter is in the Teamwork Graph, tied to ${listKeys(r.workItemKeys)}. A later search on those work items shows it under Answered before, once the graph has it (a few minutes).`
  : r?.error || null);
export const lastMail = runs => [...(runs || [])].reverse().find(r => r.mail)?.mail || null;

// Above Ask custodians (src/frontend/panel.jsx, Custodians). mailSearched: the last search walked the connected mail
// archive (run.coverage.mail), so only email held elsewhere is left for the custodians.
export const askCustodiansIntro = mailSearched => mailSearched
  ? "The search above covers Jira, Confluence and the email in the connected mail archive. Ask custodians creates one work item for each custodian, assigned to them, asking them to check email held anywhere else, shared drives and paper files and answer by moving it to Done. Once you ask, sending waits for every answer."
  : 'The search above covers Jira and Confluence only. Ask custodians creates one work item for each custodian, assigned to them, asking them to check their email, shared drives and paper files and answer by moving it to Done. Once you ask, sending waits for every answer.';
// Only a mail search with no failed walk counts (review B2): a partial one leaves email to the custodians as before.
export const mailSearchedIn = ledger => { const m = ledger?.runs?.at(-1)?.coverage?.mail; return !!m && !m.failed; };

// What a record provided by hand is, in the letter and on the search record: "a Confluence whiteboard", "an email".
export const byHandKind = c => (c.form === 'message' ? 'an email' : `a Confluence ${c.form}`);
export const MESSAGE_NO_ATTACH = "Emails can't be attached from here. If this one is responsive, forward or print it from the mail archive and hand it over, then press Provided by hand. To withhold it, pick an exemption and say how it applies.";

// A whiteboard or database (src/retrieval/forms.js): one line per custodian, "Cassi Owens (created, contributed), whiteboard".
export function formPathLines(c) {
  const by = new Map();
  for (const p of c.paths) by.set(p.custodian, [...(by.get(p.custodian) || []), p.relation]);
  return [...by].map(([who, rel]) => `${who} (${rel.join(', ')}), ${c.form}`);
}
// Under a whiteboard or database in the records list. Nothing is attached for them: Provided by hand records that
// the clerk handed it over outside the app.
export const FORM_NO_ATTACH = "Whiteboards and databases can't be attached. If this one is responsive, export it from Confluence and attach it by hand, or describe it in the response, then press Provided by hand. To withhold it, pick an exemption and say how it applies.";
export const FORM_NO_LINK = 'Open Confluence and search for this title.';
export const FORM_BY_HAND = 'Provided by hand';

export function overlapLine(records) {
  const { graph, keyword, both } = overlapCounts(records);
  return `Found only by the graph: ${graph}. Only by the keyword search: ${keyword}. By both: ${both}.`;
}

// Under the records heading: how many of the records share words with the request (src/retrieval/split.js).
export const sharesWordsLine = (shares, n) => `${shares} of ${n} share words with the request.`;

// Above the second group. Names are the scope's custodians; the group is still listed and decidable.
export function otherRecordsLine(names, n) {
  const who = names.length === 0 ? '' : names.length === 1 ? `${names[0]}'s work items` : `the work items of ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Other records${who ? ` on ${who}` : ''} (${n}). None shares a word with the request. Each still needs your decision.`;
}

// Shown under the clock. The lead-ins say what the window contains; the decision follows as a quote.
export const PRECEDENT_HEADING = 'Attorney General decisions on this window';
export const PRECEDENT_NOTE = 'Quotes from Attorney General appeal decisions on the five-day clock. They do not cover exemptions.';
export const PRECEDENT_LEAD = {
  'after-hours': 'Received after business hours.',
  'closed-receipt': 'Received on a day state offices were closed.',
  holiday: 'The window includes a day state offices are closed.',
};
export const precedentLine = p => `${PRECEDENT_LEAD[p.situation]} Decision ${p.ord.replace(/ \(.*\)$/, '')}: "${p.sentence}"`;

// The order the panel lists records in: undecided first, then records that share words with the request (order,
// from the server), then by title. The panel computes it once per record set, not on every decision, so a row the
// clerk just decided stays where it is and the next row does not slide under the cursor.
export function recordOrder(records, order) {
  const pos = new Map((order || []).map((ari, i) => [ari, i]));
  return Object.entries(records).sort(([x, a], [y, b]) =>
    (!!a.relevance - !!b.relevance) || (pos.get(x) ?? 1e9) - (pos.get(y) ?? 1e9) || a.candidate.title.localeCompare(b.candidate.title)).map(([ari]) => ari);
}

// "Rerun the search" after a send (src/ledger/rerun.js). Facts only: never whether the search was adequate.
export const RERUN_BUTTON = 'Rerun the search';
export const RERUN_NOTE_BUTTON = 'Add an internal note';
export const RERUN_NONE = 'The rerun reached no records that weren\'t in the response.';
export const RERUN_NO_GRAPH = 'This response was sent without a graph search, so there is no search to rerun.';
export const RERUN_EXPLAIN = 'Runs the graph search behind this response again, with the same stored queries and the same scope, and lists what it reaches now that the response didn\'t include. The rerun itself sends the requester nothing.';
export const rerunIntro = (at, sealedAt) => `Rerun ${localDay(at)}. The search behind the response ran ${sealedAt ? localDay(sealedAt) : 'before it was sent'}. The rerun used the same stored graph queries and the same scope.`;
export const rerunCountLine = (n, when) => `Reachable now and not in the response: ${n} record${n === 1 ? '' : 's'} last changed ${when === 'before' ? 'before the day' : 'on or after the day'} this request was received.`;
export const rerunChangedLine = names => `The stored graph queries changed after this response was sent (${names.join(', ')}), so a rerun wouldn't be the same search.`;
export const rerunDeniedLine = n => n === 1 ? "One page your account can't open also turned up. It may be restricted, moved or deleted." : `${n} pages your account can't open also turned up. They may be restricted, moved or deleted.`;
export const rerunUnreadLine = n => n === 1 ? "One page couldn't be read just now, so its title isn't here." : `${n} pages couldn't be read just now, so their titles aren't here.`;
export const rerunNoteDeniedLine = n => n === 1 ? "One page isn't named here, because the person who posted this note can't open it." : `${n} pages aren't named here, because the person who posted this note can't open them.`;
export const rerunFailedLine = n => `${n} graph ${n === 1 ? 'query' : 'queries'} failed during the rerun, so it may have reached fewer records than the graph holds.`;
// Sending a page a rerun found (sendLate in src/ledger/rerunreview.js, src/frontend/findreview.jsx).
export const LATE_SEND_BUTTON = 'Send to the requester';
export const LATE_CHECK_BUTTON = 'Check the request';
export const lateStatement = version => `I've read version ${version} of this page, and nothing in it is exempt.`;
export const LATE_EXPLAIN = "This posts the page's whole text as a file on a public reply, with its fingerprint. Images and files on the page aren't included. Silcrow can't redact a page sent from here. If any of it is exempt, don't press this: write a reply on the request instead.";
export const lateUnfinishedLine = at => `Sending this page started at ${String(at || '').replace('T', ' ').slice(0, 16)} UTC and isn't confirmed yet, so it may be on the request. Wait a minute, then press ${LATE_CHECK_BUTTON}.`;
// The comment goes through Jira's wiki markup, so nothing in the file name may read as markup. "Found later" keeps it
// apart from every file of the first response (attachmentNames in letter.js).
export const lateFileName = (requestKey, title) => `${requestKey} - Found later - ${String(title).replace(/[\\\/:*?"<>|[\]{}()!^~_#+\p{Cc}]/gu, ' ').replace(/-{2,}/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120)}.html`;
// The file is named as the letter names one, so docs/verify.html can check it from this reply. No request key in the
// sentences: Jira draws one as a link card with the request's title and status.
export const lateReply = ({ respondedAt, name, sha256 }) => [
  `We found another record for your request after our response of ${shortDate(respondedAt)}.`,
  `Its full text is attached to this reply, with nothing redacted (attached as "${name}", SHA-256 ${sha256.slice(0, 16)}).`,
  'The SHA-256 is the start of the file\'s fingerprint. Any tool that computes SHA-256 gives the same value for the file you download, and a different one if a single character changed.',
  'Images and files on the page are not included; ask in a reply here if you need them.',
  'Our earlier response and its files have not changed.',
].join('\n\n');
// "Edited after receipt" (src/ledger/versions.js). Plain facts, no warning: edits after receipt are often routine.
// Under "Arrived after business hours" before the first save. The app doesn't know the agency's hours, so it never ticks the box.
export const createdLine = iso => `This ticket was created ${new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso))}. If that was after the agency's business hours, tick Arrived after business hours.`;
export const shortDate = iso => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));
const receivedOn = received => shortDate(`${received}T12:00:00Z`);
export function versionLine(f, received) {
  if (f?.status === 'changed') return `Changed after this request was received: version ${f.latest.number}, ${shortDate(f.latest.createdAt)}. Received ${receivedOn(received)}.`;
  if (f?.status === 'new') return `Created after this request was received: ${shortDate(f.created)}. Received ${receivedOn(received)}.`;
  return null;
}
export const versionOptions = f => [
  { label: `Release version ${f.atReceipt.number}, current at receipt`, value: 'receipt' },
  { label: `Release the latest version (${f.latest.number} when checked)`, value: 'latest' },
];
export const versionSentLine = (version, receipt) => `Sent version ${version}${receipt ? ', the version current at receipt' : ', the latest'}.`;
// uploadReleased (src/forge.js) when Jira has no service desk for the work item. A 404 means the work item has no
// request type (made with Create in Jira, not the portal), so the clerk sets one. Other statuses keep their text.
export const serviceDeskError = (key, status) => status === 404
  ? `${key} has no request type, so Silcrow can't find its service desk. Set one in its Request type field, then send again. Nothing was sent.`
  : `Could not find the service desk for ${key} (${status}). Nothing was sent.`;
// "Does this file match?" (src/frontend/filecheck.jsx, src/match/). Names only the request key and the reply
// date, both already in the public log.
export const CHECKER_TITLE = 'Does this file match?';
export const CHECKER_INTRO = 'Pick a file this agency sent you. Your browser works out the file\'s SHA-256 hash and sends only that. The file stays on your computer.';
export const CHECKER_BACK = 'Back to the log';
export const CHECKER_LINK = 'Check a file you received against the released files';
export const CHECKER_NO_MATCH = 'No released file matches this one.';
export const CHECKER_UNREAD = 'This file could not be read here, so it was not checked.';
export const CHECKER_FAILED = 'The check could not be run. Try again later.';
export const checkerMatch = (repliedOn, key) => `This file matches one released on ${receivedOn(repliedOn)}, in answer to ${key}.`;

// Drafted decisions (src/drafts/): the lines the panel shows under a record and above the list.
export const DRAFT_HEADER = 'Drafted by Claude via Forge LLMs';
export const DRAFT_ACCEPTED = 'Accepted from a draft';
export const DRAFT_FOUND = '(found in the record)';
export const DRAFT_CHANGE_NOTE = "Change the draft, then save it as your own decision. The explanation goes to the requester in the letter, so keep the record's own words out of it.";
export const draftLine = (d, exemptions) => {
  if (!d.responsive) return 'Draft: Not responsive.';
  if (d.release) return 'Draft: Responsive, release.';
  return `Draft: Responsive, withhold under ${exemptions.find(e => e.id === d.exemptionId)?.citation || d.exemptionId}.`;
};
export const draftingLine = p => `Drafting ${p.drafted} of ${p.total}`;

// Bulk accept (src/drafts/bucket.js).
export const bulkAcceptLine = n => `Accept ${n} draft${n === 1 ? '' : 's'}: not responsive`;
export const bulkSkippedLine = n => `${n} ${n === 1 ? 'draft was' : 'drafts were'} skipped because the record changed, couldn't be opened or ran out of time.`;

export const PREVIEW_BUTTON = 'Draft the whole response';
export const PREVIEW_NOTE = 'This is the letter as it would go out if you agreed to every draft below. Nothing is saved. Send stays blocked until every record has your decision.';
export const PREVIEW_STOPPED = 'Drafting stopped before every record had a draft, so this letter uses only the decisions made so far.';
export const PREVIEW_NO_SHA = "This preview leaves out each released file's SHA-256, because reading the files took too long or one couldn't be read. Send reads them again and prints them.";
// "3 records still need you: 1 withholding to open, 2 drafts to agree, 0 ..." with zero parts left out.
// w: withholding drafts to open, a: other drafts to agree, x: records without a usable draft.
export function stillNeedLine({ w = 0, a = 0, x = 0 }) {
  const n = w + a + x;
  const parts = [w && `${w} withholding${w === 1 ? '' : 's'} to open`, a && `${a} draft${a === 1 ? '' : 's'} to agree`, x && `${x} without a usable draft`].filter(Boolean);
  return `${n} record${n === 1 ? '' : 's'} still need${n === 1 ? 's' : ''} you${parts.length ? `: ${parts.join(', ')}` : ''}`;
}

// Clerk time (eval/timing/PROTOCOL.md): "12 decisions, 1:52 from first record." From ledger.firstListed (the first
// search put records on the list) to the last decidedAt. null when any decided record has no time (a ledger from
// before decision times), so an old ledger shows no line rather than a wrong one.
export const clockTime = s => {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
export function clockLine(ledger) {
  const decided = Object.entries(ledger?.records || {}).filter(([, r]) => r.relevance).map(([a]) => ledger.decidedAt?.[a]);
  if (!ledger?.firstListed || !decided.length || decided.some(t => !t)) return null;
  const s = Math.max(0, Math.round((Math.max(...decided.map(Date.parse)) - Date.parse(ledger.firstListed)) / 1000));
  return `${decided.length} decision${decided.length === 1 ? '' : 's'}, ${clockTime(s)} from first record.`;
}

// The gate box's title. Never "Ready to respond" while Send is off waiting for the search declaration (review F19,
// keyboard finding 3 in eval/results/2026-12-15-keyboard.md).
export const READY_TITLE = 'Ready to send';
// A graph search that failed in part (Dec 16: PERMISSION_RATE_LIMITED on every try for over 10 minutes). Counted as the
// search declaration counts it (limitationLines): queries whose last try failed, plus queries that returned rows with
// an error. The panel shows the line on the coverage box and in the gate box; Send stays on.
export const graphFailedCount = run => (!run ? 0 : (run.queries || []).filter(q => q.errors?.length).length + (run.coverage?.partial || []).length);
export const incompleteLine = n => `This search is incomplete: ${n} graph ${n === 1 ? 'query' : 'queries'} failed. Press Search the graph again.`;
// The attestation names a partial search, in the panel's checkbox and on the declaration alike.
export const withIncomplete = (statement, n) => (n ? `${statement} I am sending it knowing the search is incomplete: ${n} graph ${n === 1 ? 'query' : 'queries'} failed, as this declaration lists.` : statement);
// Bulk marking of any subset (beside Mark the rest): the status line, the checkbox on each undecided record, the button.
export const selectedLine = n => `${n} record${n === 1 ? '' : 's'} selected.`;
export const SELECT_LABEL = 'Select to mark not responsive';
export const markSelectedButton = (n, armed) => armed ? `Press again to mark ${n} selected not responsive` : `Mark ${n} selected not responsive`;
export const ATTEST_LEFT_TITLE = 'Confirm the search declaration';
// V19E: the gate box names the next thing that blocks Send (next from src/ledger/snapshot.js, nextOf). Past every
// server-side check it is the declaration tick, which only the panel knows about.
export const gateTitle = (next, attested) => (next?.state === 'declaration' ? (attested ? READY_TITLE : ATTEST_LEFT_TITLE) : next?.line || 'Search required');
// A partial graph search blocks Send until the clerk searches again or acknowledges it (V19E contract panel.json).
export const failedSearchReason = n => `${n} graph ${n === 1 ? 'query' : 'queries'} failed on the last search. Press Search the graph again, or acknowledge the incomplete search.`;
export const ACK_BUTTON = 'Acknowledge the incomplete search';
export const INCOMPLETE_ACK_LINE = 'Incomplete search acknowledged';
// The coverage box's first line: pages and work items counted apart, from the server snapshot (counts).
export const coverageSummaryLine = c => `Found ${c.pages} ${c.pages === 1 ? 'page' : 'pages'} (graph ${c.graph}, keyword ${c.keyword}, both ${c.both}) and ${c.workItems} ${c.workItems === 1 ? 'work item' : 'work items'}${c.files ? `, plus ${c.files} ${c.files === 1 ? 'file' : 'files'}` : ''}. ${c.decisions.undecided ? `${c.decisions.undecided} of ${c.decisions.total} still need a decision.` : `All ${c.decisions.total} decided.`}`;
// The split review's host and setup lines (V19E CUSTOM UI). Classic stays the default; JUDGES item 19 quotes these.
export const SPLIT = {
  returnToClassic: 'Return to classic',
  open: 'Open the split review',
  retry: 'Try the split review again',
  fellBack: "The split review didn't load, so this is the classic panel. Nothing was changed.",
  useSplit: 'Use the split review panel',
  useClassic: 'Use the classic review panel',
};
export const STALE_LINE = 'This request changed since you opened it. Reload it, then decide again.';

// The public log's statewide section: the Attorney General's 2026 timeliness decisions. Our own words never say an
// agency violated anything; only the quoted findings do.
export const STATEWIDE_HEADING = 'Across Kentucky in 2026';
export const statewideLead = (n, through) => `Through ${through}, the Attorney General found in at least ${n} open records decisions that an agency missed the five-day deadline, delayed access without a proper notice, or subverted the intent of the Act through delay. Each one is listed below in the Attorney General’s own words, with a link to the decision.`;
export const statewideStripNote = n => `${n === 2 ? 'Two' : 'Three'} decisions from 2026, drawn day by day. Grey days don't count. Day five is the due date, worked out by Silcrow's clock from the request date the Attorney General gives.`;
export const STATEWIDE_STRIP_NOTE = statewideStripNote(3);
export const STATEWIDE_MAP_NOTE = 'Where the agencies in those decisions are, by county. State agencies are counted separately.';
export const STATEWIDE_METHOD = "Source: the Attorney General's 2026 open records decisions through 26-ORD-542. An automated pass read each decision. On Dec 16 every quote below was matched word for word against the text of its decision, and the dates of the decisions drawn on the strip were checked against the PDFs. Counted: decisions finding a missed five-day deadline under KRS 61.880(1), an improper delay under KRS 61.872(5), or that the agency subverted the intent of the Act through delay under KRS 61.880(4). Decisions the pass did not flag were not rechecked, so the count is a floor. County: the county in the agency's name, or the county its city is in. Due dates on the strip are Silcrow's clock, not the Attorney General's. Real agencies, named as the Attorney General names them; no requester is named.";
export const STATEWIDE_MIXED = 'Many of these decisions also found for the agency on other points. Each row shows the sentence on timeliness, and the link has the whole decision.';
// S3: what the rulings turned on, and what the app does at those two points. The app sentences describe the app only.
export const STATEWIDE_KINDS_HEADING = 'The decisions, by what each finding is about';
export const STATEWIDE_KINDS_NOTE = "Grouped by what each decision's finding is about, as read by an automated pass.";
export const statewideKindLine = (label, n) => `${label}: ${n} ${n === 1 ? 'decision' : 'decisions'}`;
export const statewideSubverted = n => `In ${n} of these, the sentence quoted says the agency subverted the intent of the Act (KRS 61.880(4)). In the others, the sentence quoted says it violated the Act.`;
export const STATEWIDE_APP_HEADING = 'What Silcrow does at those two points';
export const STATEWIDE_APP_DEADLINE = "The deadline: Silcrow shows each request's due date, counted in business days under KRS 61.880(1), and its docket lists open requests by due date with the business days left.";
export const STATEWIDE_APP_DELAY = "The delay notice: Silcrow's delay form asks for one of the three grounds in KRS 61.872(5), an explanation and a date, and it warns when the explanation only restates the statute.";
export const STATEWIDE_APP_LIMIT = 'These two sentences describe the app. They say nothing about what any agency listed here did or could have done.';
// S4: the way in from the setup page and the panel, with the agency's own log on or off.
export const statewideWhy = n => `Why this exists: in 2026 the Kentucky Attorney General found, in at least ${n} open records decisions, that an agency missed the five-day deadline or delayed access improperly.`;
export const STATEWIDE_LINK = "See the 2026 rulings";
export const STATEWIDE_APPS_MENU = 'To see them, open Public records log from the Apps menu in Jira.';
export const LOG_OFF = 'This agency has not published a log of answered records requests.';
export const STATEWIDE_SHOW = 'Show every ruling';
export const STATEWIDE_HIDE = 'Hide the rulings';

// The next step when the five days have run with no answer. The portal panel shows it to the agency's own
// requesters, and the public log's "Pick the day you sent a request" shows it to anyone (T6).
export const OVERDUE_NEXT_STEP = 'If you have not heard back, you can complain in writing to the Attorney General. Under KRS 61.880(4), a complaint about a delay past the five-day period, or about excessive extensions of time, goes through the same process as a denial. Send a copy of your written request to oagappeals@ky.gov.';
export const DUE_DAY_HEADING = 'When is your own request due?';
export const DUE_DAY_PROMPT = 'Pick the day you sent a request to a Kentucky agency.';
export const DUE_DAY_LABEL = 'Day you sent it';
export const DUE_DAY_RANGE = 'Pick today or a day in the last year.';
export const DUE_DAY_FAILED = 'The date could not be worked out. Try again later.';
export const DUE_DAY_DELAY_NOTE = 'This counts only the five days in KRS 61.880(1). If the records are in active use, in storage or not otherwise available, the agency can set a later date by giving you a detailed explanation of the cause and the earliest date they will be available (KRS 61.872(5)). Nothing you pick is stored. Not legal advice.';

// The clock box's title carries the days left, so the heading alone says how close the decision is.
export const dueTitle = (due, daysLeft, unit = 'business days') => due == null ? 'No due date counted' : `Decision due ${due}, ${daysLeft < 0 ? `${-daysLeft} ${unit} late` : `${daysLeft} ${unit} left`}`;
// Outside Kentucky, one line in place of the Kentucky-only parts (Attorney General rulings, county map, statewide
// section, the KRS 61.872(5) delay notice and the appeal note).
export const KENTUCKY_ONLY_LINE = "The Attorney General rulings, county map, statewide section, delay notice and appeal note are built for Kentucky's law, so they show only on Kentucky requests.";

// The "What this search covered" box is a warning only when the Teamwork Graph refused a query (notSearchedLine);
// a query that failed for another reason, or any other line, leaves it informational.
export const coverageTone = lines => (lines || []).some(l => l.startsWith('Not searched') && l.includes('refused')) ? 'warning' : 'information';

// The error line after "Run both searches": each search's error once. A sealed record refuses both searches with the
// same sentence, which used to show twice (seen on the video site, Dec 12, a stale tab on a sent request).
export const joinErrors = (...errors) => [...new Set(errors.filter(Boolean))].join(' ');

// The scope form's React key (src/frontend/panel.jsx). The form keeps its own state, so only a new key shows it a new
// scope: a draft (the sample scope, or an Add under People connected) or a newly saved scope. Keyed on the saved scope
// itself, the form opens on what was saved once Save scope returns. A fixed key showed the scope from before the save:
// after Add then Save scope the custodian list read empty until a reload, and a second Save scope would have saved
// it empty (10.20.0 and earlier).
export const scopeFormKey = (ledger, draft) => draft ? `draft-${draft.at}` : ledger ? `edit-${JSON.stringify(ledger.scope ?? null)}` : 'new';
