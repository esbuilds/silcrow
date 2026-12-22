// Mail (card S1): the messages and conversations that mention a custodian's work items, read back through the
// Teamwork Graph from what a connector loaded (src/connector/). Pure. The walk starts at each work item the
// custodian is assigned or reported (the curated queries in ./run.js) and follows external_message_mentions_jira_
// work_item and external_conversation_mentions_jira_work_item backwards, so a message is reached the same way a page
// is: custodian, work item, then the record. No title matching.
// Rows: { workItemKey, kind: 'message' | 'conversation', n } where n is the graph node (or a data: null wrapper).

import { FIXTURE_SOURCE } from '../connector/fixtures.js';

export const MAIL_QUERIES = { workItemMessages: 'message', workItemConversations: 'conversation' };
// Only the app's own connector's objects are read (review N2, Dec 4): its fictional mail, and the letters it writes
// back. A message another connector loaded (Slack, Gmail) is skipped, so it is never labeled with MAIL_SOURCE and its
// body never becomes a record title. Told apart by the externalId the connector gave it.
const OURS = `${FIXTURE_SOURCE}:`, LETTERS = 'responsive-letter:';
// What the path line names as the source. The app's connector loads fictional mail only (src/connector/fixtures.js).
export const MAIL_SOURCE = 'mail archive (fictional)';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = t => (t || '').slice(0, 10);
const str = (x, n) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, n) : null);

// "RE: Main corridor retiming, Oct 5": the message's first line, then its date. A message has no title of its own
// (the connector can't set displayName on one), so the connector puts the subject on the first line.
export function messageTitle(description, createdAt) {
  const subject = str(String(description ?? '').split('\n')[0], 120) || 'Message';
  const d = /^\d{4}-(\d{2})-(\d{2})/.exec(createdAt || '');
  return d ? `${subject}, ${MONTHS[Number(d[1]) - 1]} ${Number(d[2])}` : subject;
}

// Answered before (card S1): the first line of a response letter the app wrote back into the graph
// (src/connector/objects.js, buildLetterRequests). A message whose first line has this shape is the app's own output:
// it is never a record to decide, the way the search record page is never a keyword hit.
export const letterSubject = (requestKey, sentOn) => `Response letter for ${requestKey}, sent ${sentOn}`;
const LETTER = /^Response letter for ([A-Z][A-Z0-9_]*-\d+), sent (\d{4}-\d{2}-\d{2})$/;
export const letterOf = description => {
  const m = LETTER.exec(String(description ?? '').split('\n')[0].trim());
  return m ? { requestKey: m[1], sentOn: m[2] } : null;
};

// The work items a sent letter is tied to: every work item on the path of a record the letter names (responsive, with
// a decision). Pure.
export const letterWorkItems = ledger => [...new Set(Object.values(ledger?.records || {})
  .filter(r => r.relevance?.responsive === true && r.disclosure)
  .flatMap(r => (r.candidate.paths || []).map(p => p.workItemKey)).filter(k => typeof k === 'string' && k))].sort();

// workItems: [{ custodian, relation, i }] from the curated queries, so every message carries each custodian and
// relation that reached its work item. Messages are kept when their date falls in the scope's dates, the same test
// pages get (./candidates.js). A node the clerk can't read (data: null) has no type and is left out.
export function mailRecords(rows, workItems, { from, to }) {
  const tags = new Map();
  for (const { custodian, relation, i } of workItems) {
    if (!i?.key) continue;
    const t = tags.get(i.key) || [];
    if (!t.some(x => x.custodian === custodian && x.relation === relation)) t.push({ custodian, relation, workItemSummary: i.summary ?? null });
    tags.set(i.key, t);
  }
  const messages = new Map(), conversations = new Set(), letters = new Map();
  for (const { workItemKey, n } of rows) {
    if (n?.__typename === 'ExternalConversation' && typeof n.id === 'string') { conversations.add(n.id); continue; }
    if (n?.__typename !== 'ExternalMessage' || typeof n.id !== 'string') continue;
    const ext = typeof n.externalId === 'string' ? n.externalId : '';
    const letter = ext.startsWith(LETTERS) ? letterOf(n.description) : null;
    if (!letter && !ext.startsWith(OURS)) continue;
    if (letter) {
      const l = letters.get(letter.requestKey) || { ...letter, workItemKeys: [] };
      if (letter.sentOn > l.sentOn) Object.assign(l, letter);
      if (!l.workItemKeys.includes(workItemKey)) l.workItemKeys.push(workItemKey);
      letters.set(letter.requestKey, l);
      continue;
    }
    let m = messages.get(n.id);
    if (!m) {
      const at = str(n.createdAt, 40) || str(n.lastUpdatedAt, 40);
      m = { ari: n.id, title: messageTitle(n.description, at), at, container: typeof n.containerId === 'string' ? n.containerId : null, paths: [] };
      messages.set(n.id, m);
    }
    for (const t of tags.get(workItemKey) || []) {
      const p = { custodian: t.custodian, relation: t.relation, workItemKey, workItemSummary: t.workItemSummary };
      if (!m.paths.some(x => x.custodian === p.custodian && x.relation === p.relation && x.workItemKey === p.workItemKey)) m.paths.push(p);
    }
  }
  const all = [...messages.values()].filter(m => m.paths.length);
  const kept = all.filter(m => day(m.at) >= from && day(m.at) <= to);
  // Threads: the conversations the walk returned that hold a message kept here, so a letter's own conversation and
  // another connector's threads aren't counted.
  const threads = new Set(kept.map(m => m.container).filter(c => conversations.has(c))).size;
  const records = kept.map(({ container, ...m }) => m);
  return { records, outOfWindow: all.length - records.length, threads, letters: [...letters.values()].map(l => ({ ...l, workItemKeys: l.workItemKeys.sort() })) };
}

// The search's messages as records to decide, beside the pages (src/index.js, finishSearch). They ride the same
// rules as a whiteboard (candidate.form): no page id and no link, so nothing reads or attaches a page body; the clerk
// provides one by hand or withholds it (src/ledger/state.js, setDisclosure).
export const mailCandidates = mail => (mail?.records || []).map(m => ({
  pageAri: m.ari, form: 'message', contentId: '', title: m.title, webUrl: null, lastUpdatedAt: m.at,
  paths: m.paths.map(p => ({ ...p, via: 'message' })),
}));

// What a browser-run search may send back for run.mail (./run.js, browserRunError). Returns true when the shape is right.
const MESSAGE_ARI = /^ari:cloud:graph::message\/\S+$/;
const short = (x, n) => typeof x === 'string' && x.length <= n;
export const mailShapeOk = m => Array.isArray(m?.records) && m.records.length <= 500 && Number.isInteger(m.outOfWindow) && m.outOfWindow >= 0
  && Number.isInteger(m.threads) && m.threads >= 0 && m.threads <= 10000
  && Array.isArray(m.letters) && m.letters.length <= 200 && m.letters.every(l => short(l?.requestKey, 100) && /^[A-Z][A-Z0-9_]*-\d+$/.test(l.requestKey)
    && short(l.sentOn, 10) && /^\d{4}-\d{2}-\d{2}$/.test(l.sentOn) && Array.isArray(l.workItemKeys) && l.workItemKeys.length <= 200 && l.workItemKeys.every(k => short(k, 100)))
  && m.records.every(r => short(r?.ari, 500) && MESSAGE_ARI.test(r.ari) && short(r.title, 200) && (r.at === null || short(r.at, 40))
    && Array.isArray(r.paths) && r.paths.length >= 1 && r.paths.length <= 200
    && r.paths.every(p => short(p?.custodian, 200) && (p.relation === 'assigned' || p.relation === 'reported') && short(p.workItemKey, 100)
      && (p.workItemSummary === null || short(p.workItemSummary, 1000))));
