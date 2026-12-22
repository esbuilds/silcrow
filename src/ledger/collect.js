// Custodians answer for what the graph can't see. "Ask custodians" turns the email, shared drives and
// paper line into one Jira work item per custodian, and the response waits for each answer. Pure; the
// askCustodians, refreshCollection and closeCollection resolvers in src/index.js do the Jira calls.
// Opt-in: a ledger whose collection tasks carry no issueKey behaves exactly as before.
//
// A custodian task on ledger.collectionTasks:
//   { source: 'Custodian', custodian: { name, accountId }, issueKey, askedAt, due, status: 'asked' | 'answered',
//     answer: 'nothing further' | 'see comment', answeredAt, note (their last comment), closed: { reason, at } }
import { dueDate, holidaySet, jurisdiction, DEFAULT_JURISDICTION } from '../clock/engine.js';
import { law } from '../clock/law.js';
import { adfText } from '../retrieval/rank.js';
import { localDate } from './copy.js';

const prev = d => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
const isBusinessDay = (d, holidays) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !holidays.has(d); };
const before = (d, holidays) => { do d = prev(d); while (!isBusinessDay(d, holidays)); return d; };

export const isCustodianTask = t => !!t.issueKey;
export const collectionKeys = ledger => (ledger.collectionTasks || []).filter(isCustodianTask).map(t => t.issueKey);

// The custodian tasks of every request on the site, KV: [work item key]. A later request's search reaches an earlier
// request's tasks too, since they are assigned to its custodians. askCustodians adds to it. On a site that asked before
// the index existed it is built once (ownTaskKeys in src/index.js) from the work items that carry a task's exact title,
// each confirmed by the stored ledger of the request the title names, so a person's work item that only looks like one
// is still searched.
export const TASK_INDEX = 'collection:keys';
const TASK_TITLE = /^Records search for ([A-Z][A-Z0-9_]*-\d+): check your email, shared drives and paper files$/;
export const TASK_JQL = 'summary ~ "\\"Records search for\\""';
// issues: [{ key, summary }]. readLedger: request key -> ledger or null.
export async function confirmedTaskKeys(issues, readLedger) {
  const named = issues.map(i => ({ key: i.key, request: String(i.summary ?? '').match(TASK_TITLE)?.[1] })).filter(i => i.request);
  const made = new Map();
  for (const k of new Set(named.map(i => i.request))) made.set(k, new Set(collectionKeys((await readLedger(k)) || {})));
  return named.filter(i => made.get(i.request).has(i.key)).map(i => i.key);
}

// One plan per custodian not yet asked, deduplicated by account (on a one-person site every demo
// custodian maps onto the installing admin, who gets one task). Due one business day before the deadline.
// mailSearched: the last search walked the connected mail archive (card S1), so the task asks only about email held elsewhere.
// j: the request's jurisdiction (src/clock/law.js jurisdictionOf); with no counted deadline the task has no due date.
export function taskPlans({ requestKey, requestUrl, scope, received, receivedAfterHours, j = jurisdiction(DEFAULT_JURISDICTION), tasks, mailSearched = false }) {
  const deadline = dueDate(j, received, receivedAfterHours);
  const due = deadline ? before(deadline, holidaySet(j)) : null;
  const asked = new Set((tasks || []).filter(isCustodianTask).map(t => t.custodian.accountId));
  const seen = new Set();
  return scope.custodians.filter(c => !asked.has(c.accountId) && !seen.has(c.accountId) && seen.add(c.accountId)).map(custodian => ({
    custodian, due,
    summary: `Records search for ${requestKey}: check your email, shared drives and paper files`,
    description: [
      `Open records request ${requestKey} is answered ${deadline ? `by ${deadline} ` : ''}under ${law(j).clockCite}. ${mailSearched
        ? 'The agency searched Jira, Confluence and the email in its connected mail archive; it cannot search email held anywhere else, your shared drives or paper files.'
        : 'The agency searched Jira and Confluence; it cannot search your email, shared drives or paper files.'}`,
      `Please check them for records about: ${scope.keywordPhrase || 'the request linked here'}. Dates: ${scope.from} to ${scope.to}.`,
      `${due ? `By ${due}, move` : "Move"} this work item to Done and add one comment:`,
      '- "Nothing further" if you hold nothing more about it, or',
      '- what you found and where it is, so the clerk can collect it.',
      requestUrl ? `Request: ${requestUrl}` : null,
    ].filter(Boolean).join('\n'),
  }));
}

export const askedTask = (plan, issueKey, today) =>
  ({ source: 'Custodian', custodian: plan.custodian, issueKey, askedAt: today, due: plan.due, status: 'asked' });

// Jira types: Task when the project has one, else the first type that is not a subtask.
export const pickTaskType = types => (types || []).find(t => /^task$/i.test(t.name)) || (types || []).find(t => !t.subtask) || null;

// fields: GET /rest/api/3/issue/{key}?fields=status,comment,resolutiondate. Only the custodian's own
// last comment counts as their answer, and only "Nothing further" answers without the clerk.
export function refreshTask(task, fields) {
  if (task.closed) return task;
  const { answer, answeredAt, note, ...waiting } = task;
  if (fields?.status?.statusCategory?.key !== 'done') return { ...waiting, status: 'asked' };
  const mine = (fields.comment?.comments || []).filter(c => c.author?.accountId === task.custodian.accountId);
  const text = adfText(mine.at(-1)?.body).replace(/\s+/g, ' ').trim();
  return {
    ...waiting, status: 'answered',
    answer: /^\W*nothing further\b/i.test(text) ? 'nothing further' : 'see comment',
    answeredAt: localDate(fields.resolutiondate || new Date().toISOString()),
    note: text.slice(0, 1000),
  };
}

// Files the custodian attached to their task become records of kind 'file', keyed "file:<attachment id>".
// attachments: fields.attachment from GET /rest/api/3/issue/{key}?fields=attachment. paths stays empty so
// code written for pages (ranking, the log page, the Rovo summary) reads a file as found by neither search.
export const fileKey = id => `file:${id}`;
export const fileCandidates = (task, attachments) => (attachments || []).filter(a => a?.id != null).map(a => ({
  pageAri: fileKey(a.id), title: String(a.filename), paths: [], webUrl: a.content || null,
  file: {
    attachmentId: String(a.id), filename: String(a.filename), size: Number(a.size) || 0, mimeType: a.mimeType || 'application/octet-stream',
    custodian: task.custodian.name, attachedBy: a.author?.displayName || task.custodian.name, taskKey: task.issueKey, attachedAt: a.created || null,
  },
}));

// New files join the records undecided; a file already there keeps its decisions (dedupe by attachment id).
// After a send the record set is frozen, so the search record still hashes to what the letter says. Files
// attached since are only counted (lateFiles, outside the hash) for one line in the panel.
// drop: records to take out first, a mailbox that was one undecided file until it could be opened (src/mail/walk.js).
export function mergeFiles(ledger, candidates, drop = []) {
  if (drop.length && !ledger.responded) ledger = { ...ledger, records: Object.fromEntries(Object.entries(ledger.records).filter(([k]) => !drop.includes(k))) };
  const fresh = candidates.filter(c => !ledger.records[c.pageAri]);
  if (ledger.responded) return (ledger.lateFiles || 0) === fresh.length ? ledger : { ...ledger, lateFiles: fresh.length };
  if (!fresh.length) return ledger;
  const records = { ...ledger.records };
  for (const c of fresh) records[c.pageAri] = { candidate: c, relevance: null, disclosure: null, stillFound: true };
  return { ...ledger, records };
}

// Once a custodian's mailbox is read, the clerk's Email line stops saying "Not collected". Partly: it is one export, not all mail.
// A status the clerk set stays.
export const mailReadStatus = (tasks, mailboxes) => (Object.values(mailboxes || {}).some(b => b.read)
  ? tasks.map(t => (t.source === 'Email' && t.status === 'Not collected' ? { ...t, status: 'Partly collected' } : t)) : tasks);

// The collection section's line for files a custodian attached after the send, or null.
export function lateFilesLine(ledger) {
  const n = ledger?.responded ? ledger.lateFiles || 0 : 0;
  if (!n) return null;
  return n === 1 ? '1 file was attached after the response was sent. It is not part of it.'
    : `${n} files were attached after the response was sent. They are not part of it.`;
}

// The clerk closes a task without a "Nothing further": an answer the clerk read, or none before the deadline.
// The reason is printed in the letter.
export function closeTask(ledger, issueKey, reason, today) {
  const i = ledger.collectionTasks.findIndex(t => t.issueKey === issueKey);
  if (i < 0) throw new Error(`Unknown custodian task ${issueKey}.`);
  if (typeof reason !== 'string' || !reason.trim()) throw new Error('Closing a custodian task needs a reason. It is printed in the letter.');
  return { ...ledger, collectionTasks: ledger.collectionTasks.with(i, { ...ledger.collectionTasks[i], closed: { reason: reason.trim(), at: today } }) };
}

const names = ts => ts.map(t => `${t.custodian.name} (${t.issueKey})`).join(' and ');

// Reasons for canRespond. Empty when nobody was asked.
export function collectionReasons(ledger) {
  const open = (ledger.collectionTasks || []).filter(t => isCustodianTask(t) && !t.closed);
  const waiting = open.filter(t => t.status === 'asked');
  const unclear = open.filter(t => t.status === 'answered' && t.answer !== 'nothing further');
  return [
    waiting.length && `Waiting on ${names(waiting)} to answer the records search. Refresh, or close the task with a reason.`,
    unclear.length && `${names(unclear)} answered with something other than "Nothing further". Read the answer and close the task with what the agency did.`,
  ].filter(Boolean);
}

// "Sources outside Jira and Confluence" for the letter. Says who reported what and when, as their own
// report; never that email or paper was fully searched.
export function sourcesLines(ledger) {
  const ts = (ledger.collectionTasks || []).filter(isCustodianTask);
  if (!ts.length) return [];
  const line = t => {
    const head = `- ${t.custodian.name}: asked ${t.askedAt}`;
    if (t.status === 'answered' && t.answer === 'nothing further' && !t.closed) return `${head}, reported ${t.answeredAt}: nothing further.`;
    const said = t.status === 'answered' ? `, reported ${t.answeredAt}.` : ', no answer before this response.';
    return `${head}${said}${t.closed ? ` The agency's note: ${t.closed.reason}` : ''}`;
  };
  return [
    'Sources outside Jira and Confluence: the agency asked each custodian to check their own email, shared drives and paper files for this request. These are the custodians\' own reports.',
    ...ts.map(line),
  ];
}
