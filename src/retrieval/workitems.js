// The work item is a record too (card T1): KRS 61.870(2) makes a record public "regardless of physical form or
// characteristics", and in an agency that works in Jira the discussion is in the comments. Pure: no Forge, no KV.
//
// The graph search already returns every work item the custodians are assigned or reported (the curated queries in
// ./run.js). Listing them all would bury the clerk: for the labeled request R1 that is 34 work items, 2 of them about
// the outage. So a work item is listed as a record only when its summary shares words with the request, and the rest
// are counted in one line. The rule was measured on the six labeled requests before it was built
// (Dec 5 kill test): 12 listed, 10 of them about the request.
//
// Work item records sit in their own group. They are never counted in "Records: N", the answer key or the benchmark
// (src/ledger/copy.js recordsHeading and overlapCounts skip them; the benchmark resolvers never call this module).
import { terms } from './rank.js';

// Kept simple: at most 12 work items listed per search; past that the extra ones go to the count line.
export const WORK_ITEM_CAP = 12;
// Text a draft or a released file reads from one work item. A longer thread is cut and says so.
export const WORK_ITEM_COMMENTS_MAX = 200;

const ISSUE_ARI = /^ari:cloud:jira:[^:\s]+:issue\/\d+$/;
const KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
const short = (x, n) => typeof x === 'string' && x.length <= n;
const day = t => String(t || '').slice(0, 10);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const isWorkItem = c => !!c?.workItem;
// A file attached to a listed work item (fileCandidates below). It sits in the work item group, not among the
// custodians' handed-over files.
export const isWorkItemFile = c => !!c?.file?.workItemFile;
export const inWorkItemGroup = c => isWorkItem(c) || isWorkItemFile(c);

// graphItems: [{ custodian, relation, key, id, summary, webUrl }] from runSearch, possibly from the clerk's browser, so
// every field is checked here. candidates: the search's page candidates, whose paths name the work items that link them.
// Listed: the summary shares two words with the request and its phrase, or shares one and the work item is on the
// path of a page whose title shares two. Returns { listed: [{ key, id, summary, webUrl, tags }], rest, total, requests }.
// requestProject: the records service project (the request's own). Its work items are the requests themselves, and the
// files on them are responses Silcrow attached on send (JUDGE-RUN-1060 FAIL 5): never listed, never in rest, only
// counted in requests. On a one-person site the clerk reports every request, so without this REC-1 would list itself.
export function pickWorkItems({ graphItems, candidates, requestText, keywordPhrase, exclude = [], requestProject = null }) {
  const q = new Set(terms(`${requestText || ''} ${keywordPhrase || ''}`));
  const share = text => terms(text).filter(t => q.has(t)).length;
  const skip = new Set(exclude), by = new Map(), requests = new Set();
  for (const g of Array.isArray(graphItems) ? graphItems : []) {
    if (!short(g?.key, 100) || !KEY.test(g.key) || skip.has(g.key)) continue;
    if (requestProject && g.key.slice(0, g.key.lastIndexOf('-')) === requestProject) { requests.add(g.key); continue; }
    if (!short(g.custodian, 200) || (g.relation !== 'assigned' && g.relation !== 'reported')) continue;
    let w = by.get(g.key);
    if (!w) {
      w = { key: g.key, id: short(g.id, 300) && ISSUE_ARI.test(g.id) ? g.id : null, summary: short(g.summary, 1000) ? g.summary : '',
        webUrl: short(g.webUrl, 2000) && /^https:\/\/\S+$/.test(g.webUrl) ? g.webUrl : null, tags: [] };
      by.set(g.key, w);
    }
    if (!w.tags.some(t => t.custodian === g.custodian && t.relation === g.relation)) w.tags.push({ custodian: g.custodian, relation: g.relation });
  }
  const onPath = new Map(); // work item key -> most request words in the title of a page it leads to
  for (const c of candidates || []) {
    if (c?.form || c?.file || c?.workItem || typeof c?.title !== 'string') continue;
    const t = share(c.title);
    for (const p of c.paths || []) onPath.set(p.workItemKey, Math.max(onPath.get(p.workItemKey) || 0, t));
  }
  const all = [...by.values()].filter(w => w.id);
  const scored = all.map(w => ({ w, s: share(w.summary) })).filter(({ w, s }) => s >= 2 || (s >= 1 && (onPath.get(w.key) || 0) >= 2))
    .sort((a, b) => b.s - a.s || a.w.key.localeCompare(b.w.key, 'en', { numeric: true }));
  const listed = scored.slice(0, WORK_ITEM_CAP).map(x => x.w);
  return { listed, rest: by.size - listed.length, total: by.size, requests: requests.size };
}

// Plain text of a Jira rich-text field (ADF): one line per block, mentions and links kept as their text.
export function adfPlain(node) {
  if (typeof node === 'string') return node;
  const inline = n => n?.type === 'text' ? String(n.text ?? '')
    : n?.type === 'hardBreak' ? '\n'
    : n?.type === 'mention' || n?.type === 'emoji' || n?.type === 'status' ? String(n.attrs?.text ?? '')
    : n?.type === 'inlineCard' ? String(n.attrs?.url ?? '')
    : (n?.content || []).map(inline).join('');
  const LEAF = new Set(['paragraph', 'heading', 'codeBlock']);
  const blocks = n => !n || typeof n !== 'object' ? []
    : LEAF.has(n.type) || !(n.content || []).some(c => c?.content) ? [inline(n)]
    : (n.content || []).flatMap(blocks);
  return blocks(node).map(l => l.replace(/[^\S\n]+/g, ' ').trim()).filter(Boolean).join('\n');
}

const who = u => (typeof u?.displayName === 'string' && u.displayName.trim() ? u.displayName.trim().slice(0, 200) : 'Unknown');

// details: Map(key -> fields | null) from GET /rest/api/3/issue/{key}?fields=summary,created,updated,comment,attachment,assignee,reporter,
// read as the clerk. null: the clerk can't open the work item, so it isn't listed and is counted. A work item is kept
// when it was created on or before the range's end and last updated on or after its start.
// Returns { candidates, files, unreadable, outOfWindow }.
export function workItemCandidates(listed, details, { from, to }) {
  const candidates = [], files = [];
  let unreadable = 0, outOfWindow = 0;
  for (const w of listed) {
    const f = details.get(w.key);
    if (!f) { unreadable++; continue; }
    if ((f.created && day(f.created) > to) || (f.updated && day(f.updated) < from)) { outOfWindow++; continue; }
    const summary = typeof f.summary === 'string' && f.summary.trim() ? f.summary.trim().slice(0, 500) : w.summary || 'No summary';
    const attachments = (f.attachment || []).filter(a => a?.id != null);
    // The work item's assignee and reporter, for the search lead ledger (src/ledger/leads.js): anyone here outside the
    // scope is a lead. Only when Jira returned them, so a record read before this stays the same shape.
    const people = [['assignee', f.assignee], ['reporter', f.reporter]].filter(([, u]) => typeof u?.accountId === 'string' && u.accountId)
      .map(([role, u]) => ({ accountId: u.accountId, name: who(u), role }));
    candidates.push({
      pageAri: w.id, title: `${w.key}, ${summary}`, webUrl: w.webUrl, lastUpdatedAt: f.updated || null,
      workItem: { key: w.key, comments: Number(f.comment?.total ?? f.comment?.comments?.length ?? 0) || 0, attachments: attachments.length, ...(people.length ? { people } : {}) },
      paths: w.tags.map(t => ({ custodian: t.custodian, relation: t.relation, workItemKey: w.key, workItemSummary: summary, via: 'work_item' })),
    });
    // The same kind of row a custodian's upload gets (src/ledger/collect.js, fileCandidates), marked as the work item's.
    for (const a of attachments) files.push({
      pageAri: `file:${a.id}`, title: String(a.filename), paths: [], webUrl: a.content || null,
      file: { attachmentId: String(a.id), filename: String(a.filename), size: Number(a.size) || 0, mimeType: a.mimeType || 'application/octet-stream',
        custodian: who(a.author), attachedBy: who(a.author), taskKey: w.key, attachedAt: a.created || null, workItemFile: true },
    });
  }
  return { candidates, files, unreadable, outOfWindow };
}

// What the record row prints under the title: "Work item, 3 comments, 1 attachment. Cassi Owens (assigned)."
export function workItemPathLines(c) {
  const by = new Map();
  for (const p of c.paths || []) by.set(p.custodian, [...(by.get(p.custodian) || []), p.relation]);
  const people = [...by].map(([name, rel]) => `${name} (${rel.sort().join(', ')})`).join(', ');
  return [`Work item, ${plural(c.workItem.comments, 'comment', 'comments')}, ${plural(c.workItem.attachments, 'attachment', 'attachments')}.${people ? ` ${people}.` : ''}`];
}

// The work item as the text a draft reads and a release sends: summary, description, then each comment with its
// author and date, then the attached files by name. fields: summary, description, status, assignee, reporter,
// created, updated, attachment. comments: [{ author, created, body }] oldest first, all of them (the comment endpoint).
export function workItemBody({ key, fields: f, comments }) {
  const list = (comments || []).slice(0, WORK_ITEM_COMMENTS_MAX);
  const files = (f?.attachment || []).filter(a => a?.id != null);
  const description = adfPlain(f?.description);
  return [
    `Summary: ${String(f?.summary ?? '').trim()}`,
    `Status: ${f?.status?.name || 'Unknown'}. Assignee: ${f?.assignee ? who(f.assignee) : 'Unassigned'}. Reporter: ${f?.reporter ? who(f.reporter) : 'Unknown'}. Created ${day(f?.created) || 'unknown'}.`,
    '',
    'Description',
    description || '(none)',
    '',
    `Comments (${(comments || []).length})`,
    ...(list.length ? list.flatMap(c => ['', `${who(c.author)}, ${day(c.created) || 'no date'}:`, adfPlain(c.body) || '(empty)']) : ['(none)']),
    ...((comments || []).length > list.length ? ['', `Only the first ${WORK_ITEM_COMMENTS_MAX} comments are included here. The rest are in ${key}.`] : []),
    '',
    `Files attached to the work item (${files.length})`,
    ...(files.length ? files.map(a => `- ${String(a.filename)}, attached by ${who(a.author)}${a.created ? `, ${day(a.created)}` : ''}`) : ['(none)']),
  ].join('\n');
}

// The released file: a header, then the body (already redacted by the caller when the clerk listed phrases).
export const workItemFile = ({ requestKey, key, title, updated, exportedOn, body, redactedUnder }) => [
  title,
  `Jira work item ${key}${updated ? `, last updated ${day(updated)}` : ''}. Released ${exportedOn} in response to request ${requestKey}. Files attached to the work item are listed by name and are not part of this file.`,
  ...(redactedUnder ? [`Parts of this record are redacted under ${redactedUnder}. Each redaction is marked in brackets where the text was.`] : []),
  '----------------------------------------',
  body,
  '',
].join('\n');

// On screen and on the search record (src/ledger/copy.js coverageLines; src/frontend/panel.jsx).
export const KRS_FORM = 'KRS 61.870(2)';
export const workItemsHeading = n => `Work items that share words with the request: ${n}. Each is a record in its own right (${KRS_FORM}).`;
export const workItemsRestLine = (rest, listed) => `${plural(rest, listed ? 'more work item' : 'work item', listed ? 'more work items' : 'work items')} assigned to or reported by the custodians ${rest === 1 ? 'is' : 'are'} not listed as ${rest === 1 ? 'a record' : 'records'}: ${rest === 1 ? 'its summary shares' : 'their summaries share'} too few words with the request. Open ${rest === 1 ? 'it' : 'them'} in Jira if the request reaches further.`;
export const WORK_ITEM_RELEASE_NOTE = 'Release sends this work item to the requester as a text file: its summary, its description and each comment with its author and date. Files attached to it are listed by name only. If part of it is exempt, list the exact phrases to redact below, then pick the exemption and say how it applies.';
export const WORK_ITEM_FILE_NOTE = 'A file attached to the work item above.';
export const WORK_ITEM_LETTER_NOTE = 'A released work item is provided as a text file with its summary, its description and each comment with its author and date. Files attached to a work item are listed in it by name and are separate records.';

// w: run.coverage.workItemRecords = { listed, rest, unreadable, outOfWindow }, set by finishSearch. Older runs have none.
export function workItemCoverageLines(w) {
  if (!w || ![w.listed, w.rest].every(n => Number.isInteger(n) && n >= 0)) return [];
  const lines = [`Work items as records (${KRS_FORM}, "regardless of physical form or characteristics"): ${plural(w.listed, 'work item', 'work items')} listed because ${w.listed === 1 ? 'its summary shares' : 'their summaries share'} words with the request, with ${w.listed === 1 ? 'its' : 'their'} comments read as you.${w.rest ? ` ${plural(w.rest, 'other work item', 'other work items')} of the custodians ${w.rest === 1 ? 'was' : 'were'} not listed.` : ''}`];
  if (w.unreadable) lines.push(`${plural(w.unreadable, 'work item', 'work items')} could not be opened as you, so ${w.unreadable === 1 ? 'it is' : 'they are'} not listed.`);
  if (w.outOfWindow) lines.push(`${plural(w.outOfWindow, 'work item', 'work items')} left out because ${w.outOfWindow === 1 ? 'it was' : 'they were'} created after the date range or last updated before it.`);
  if (Number.isInteger(w.requests) && w.requests > 0 && short(w.project, 100)) lines.push(`${plural(w.requests, 'work item', 'work items')} in ${w.project} left out, with the files on ${w.requests === 1 ? 'it' : 'them'}: ${w.requests === 1 ? 'it is a records request' : 'they are records requests'}, not ${w.requests === 1 ? 'a record' : 'records'} of this one.`);
  return lines;
}
