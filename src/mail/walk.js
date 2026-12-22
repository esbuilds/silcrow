// Which emails in a custodian's mailbox belong to the request: the ones that use the requester's phrase, the ones that
// name a work item or page the searches found, and then the rest of each of those threads, whose replies often name
// nothing. Pure, except openMailboxes, which reads through the function it is given.
import { localDate } from '../ledger/copy.js';
import { MAILBOX_MAX_RECORDS, isEmail } from './lines.js';
import { MAILBOX_ON, MAILBOX_MAX_BYTES, MAILBOX_MAX_TOTAL, readMailbox, parseMessage, mailBody } from './parse.js';

const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
// Whole-phrase match: "signal plan" is not in "signal planning".
const has = (text, phrase) => {
  for (let i = text.indexOf(phrase); i >= 0; i = text.indexOf(phrase, i + 1))
    if (!/[\p{L}\p{N}]/u.test(text[i - 1] || ' ') && !/[\p{L}\p{N}]/u.test(text[i + phrase.length] || ' ')) return true;
  return false;
};

// What the searches found, to look for in mail. A record the clerk marked not responsive leads nowhere.
export function mailSeeds(ledger) {
  const keys = new Set(), pages = [];
  for (const r of Object.values(ledger.records)) {
    const c = r.candidate;
    if (c.file || r.relevance?.responsive === false) continue;
    if (c.workItem?.key) keys.add(c.workItem.key);
    for (const p of c.paths || []) if (p.workItemKey) keys.add(p.workItemKey);
    if (c.pageId && !c.form) pages.push({ id: String(c.pageId), title: c.title });
  }
  return { keys, pages, phrase: flat(ledger.scope?.keywordPhrase), from: ledger.scope?.from, to: ledger.scope?.to };
}

// Why one email matches by itself, or null.
function direct(m, seeds) {
  const text = `${m.subject}\n${m.text}`, low = flat(text);
  if (seeds.phrase && has(low, seeds.phrase)) return { by: 'phrase' };
  const key = (text.match(/(?<![A-Za-z0-9_-])[A-Za-z][A-Za-z0-9_]*-\d+(?![A-Za-z0-9])/g) || []).map(k => k.toUpperCase()).find(k => seeds.keys.has(k));
  if (key) return { by: 'work item', key };
  // A title counts from three words up: a page called "Overview" would match half the mailbox.
  const page = seeds.pages.find(p => new RegExp(`/pages/${p.id}(?!\\d)`).test(text) || (p.title.trim().split(/\s+/).length > 2 && has(low, flat(p.title))));
  return page ? { by: 'page', title: page.title } : null;
}

// Returns { hits: [{ m, t, via }], outOfRange, repeats }. via: { by: 'phrase' | 'work item' | 'page' | 'thread', ... }.
export function walkMail(messages, seeds) {
  // Threads: messages joined by any shared id (their own, In-Reply-To, References), so a missing parent still joins
  // its replies. Kept simple: no matching on subject alone, which would join unrelated mail; LIMITS.md says so.
  const root = new Map(), find = x => { while (root.get(x) !== x) { root.set(x, root.get(root.get(x))); x = root.get(x); } return x; };
  const seen = new Set(), kept = [];
  let repeats = 0;
  for (const m of messages) {
    if (seen.has(m.sha256)) { repeats++; continue; } // the same email exported twice
    seen.add(m.sha256);
    kept.push(m);
    const all = [`#${m.n}`, m.messageId, ...m.refs].filter(Boolean);
    for (const id of all) if (!root.has(id)) root.set(id, id);
    for (const id of all.slice(1)) root.set(find(id), find(all[0]));
  }
  const why = new Map(kept.map(m => [m.n, direct(m, seeds)])), lead = new Map();
  for (const m of [...kept].sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    const t = find(`#${m.n}`);
    if (why.get(m.n) && !lead.has(t)) lead.set(t, { by: 'thread', subject: m.subject, of: why.get(m.n) });
  }
  const first = new Map(); // thread -> the place of its first email, so the panel can keep a thread together
  for (const m of kept) if (!first.has(find(`#${m.n}`))) first.set(find(`#${m.n}`), m.n);
  const all = kept.map(m => ({ m, t: first.get(find(`#${m.n}`)), via: why.get(m.n) || lead.get(find(`#${m.n}`)) })).filter(h => h.via);
  const inRange = ({ m }) => !m.date || ((!seeds.from || localDate(m.date) >= seeds.from) && (!seeds.to || localDate(m.date) <= seeds.to));
  const hits = all.filter(inRange);
  return { hits, outOfRange: all.length - hits.length, repeats };
}

export const emailKey = (attachmentId, n) => `file:${attachmentId}#${n}`;
export const isMailboxFile = c => /\.mbox$/i.test(c?.file?.filename || '') && !c.file.workItemFile && !isEmail(c);
const isEml = c => /\.eml$/i.test(c?.file?.filename || '') && !c.file.workItemFile;

// One email as a record: a custodian's file like any other, with file.email naming which message and why.
export const emailCandidate = (c, m, via, t = m.n) => ({
  pageAri: emailKey(c.file.attachmentId, m.n), title: `${m.subject} (email from ${m.from.slice(0, 80)}${m.date ? `, ${localDate(m.date)}` : ''})`, paths: [], webUrl: null,
  file: { ...c.file, size: Buffer.byteLength(mailBody(m)), mimeType: 'text/plain', email: { n: m.n, t, date: m.date ? localDate(m.date) : null, sha256: m.sha256, via } },
});

// files: the custodians' attachments as records (src/ledger/collect.js, fileCandidates). read: candidate -> Buffer, as
// the clerk. Each .mbox becomes one record per matching email; one that can't be opened stays the single file it was,
// with the reason. A single .eml stays one file, sent as it is, and gains the reason it matches. Returns { files, mailboxes, drop }: drop
// names the records of mailboxes that were one undecided file until now.
// After a send nothing is opened. A mailbox the clerk already decided as one file stays one file.
export async function openMailboxes(ledger, files, read, on = MAILBOX_ON) {
  const known = ledger.mailboxes || {}, mailboxes = {}, out = [], drop = [];
  const opened = c => !!known[c.file.attachmentId]?.read;
  if (!on || ledger.responded) return { files: files.filter(c => !opened(c)), mailboxes: known, drop };
  const seeds = mailSeeds(ledger);
  let total = 0;
  // Mailboxes already opened come first, so a new one never uses up the total they need.
  for (const c of [...files.filter(opened), ...files.filter(c => !opened(c))]) {
    const rec = ledger.records[c.pageAri];
    if (isEml(c) && !rec && c.file.size <= MAILBOX_MAX_BYTES) {
      const hit = await read(c).then(b => parseMessage(b)).then(m => walkMail([m], seeds).hits[0]).catch(() => null);
      out.push(hit ? { ...c, file: { ...c.file, via: hit.via } } : c);
      continue;
    }
    if (!isMailboxFile(c) || rec?.relevance) { out.push(c); continue; }
    const box = { filename: c.file.filename, custodian: c.file.custodian, attachedBy: c.file.attachedBy, taskKey: c.file.taskKey };
    try {
      if (c.file.size > MAILBOX_MAX_BYTES) throw new Error('it is over 5 MB');
      if ((total += c.file.size) > MAILBOX_MAX_TOTAL) throw new Error('the mailboxes on this request add up to more than 15 MB');
      const messages = await readMailbox(await read(c));
      const { hits, outOfRange, repeats } = walkMail(messages, seeds);
      const count = by => hits.filter(h => by.includes(h.via.by)).length;
      mailboxes[c.file.attachmentId] = { ...box, read: messages.length, repeats, outOfRange, phrase: count(['phrase']), named: count(['work item', 'page']), thread: count(['thread']), over: Math.max(0, hits.length - MAILBOX_MAX_RECORDS) };
      out.push(...hits.slice(0, MAILBOX_MAX_RECORDS).map(h => emailCandidate(c, h.m, h.via, h.t)));
      if (rec) drop.push(c.pageAri);
    } catch (e) {
      // Its emails are records already, so a read that fails now changes nothing: never the whole file beside them.
      if (opened(c)) { mailboxes[c.file.attachmentId] = known[c.file.attachmentId]; continue; }
      mailboxes[c.file.attachmentId] = { ...box, why: e.message };
      out.push(c);
    }
  }
  return { files: out, mailboxes, drop };
}
