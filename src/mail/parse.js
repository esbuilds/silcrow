// Opens a mailbox a custodian attached to their task: an .mbox export, or one .eml. Pure: bytes in, messages out.
// The MIME decoding is postal-mime's (MIT-0, no dependencies of its own, no network); the mbox splitting is here.
import PostalMime from 'postal-mime';
import { createHash } from 'node:crypto';
import { htmlToText } from '../ledger/redact.js';

// The off switch. false: an .mbox is one file, released whole or withheld, as before this existed.
export const MAILBOX_ON = true;
export const MAILBOX_MAX_BYTES = 5 * 1024 * 1024;
export const MAILBOX_MAX_MESSAGES = 500;
export const MAILBOX_MAX_TOTAL = 15 * 1024 * 1024; // all mailboxes of one request, read again on each refresh inside Forge's 25 s

const sha = b => createHash('sha256').update(b).digest('hex');
const oneLine = s => String(s ?? '').replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim();

// An mbox separator: "From sender date" with a header line next. Some Thunderbird files write a bare "From " or "From - ", taken
// only after a blank line; so is any other line with a clock time. A full Unix date (Thu Oct  1 13:00:00) needs no blank
// line: some exports leave it out, and missing one would join two emails, so releasing one would release both. A sentence
// that starts "From " inside a message has no header line under it, so it doesn't split one.
const FROM_FULL = /^From .*\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \w{3} +\d{1,2} \d{2}:\d{2}:\d{2}/;
const FROM_LINE = /^From (\S.*\d{1,2}:\d{2}|-?\s*$)/;
const HEADER = /^>?[A-Za-z][A-Za-z0-9-]*:/;

// The messages of an mbox as Buffers, or [] when the file isn't one. latin1 keeps every byte as it is.
export function splitMbox(bytes) {
  const lines = bytes.toString('latin1').split('\n');
  const starts = lines.flatMap((l, i) => ((FROM_FULL.test(l) || (FROM_LINE.test(l) && (i === 0 || !lines[i - 1].trim()))) && HEADER.test(lines[i + 1] || '') ? [i] : []));
  if (starts[0] !== 0) return [];
  return starts.map((s, i) => Buffer.from(lines.slice(s + 1, starts[i + 1]).map(l => l.replace(/^>(>*From )/, '$1')).join('\n'), 'latin1'));
}

const ids = s => String(s ?? '').match(/<[^<>\s]+>/g) || [];
const person = a => oneLine(a?.name || a?.address || a?.group?.[0]?.address);
const people = list => (list || []).map(a => (a.group ? `${oneLine(a.name)}: ${people(a.group)}` : a.name ? `${oneLine(a.name)} <${oneLine(a.address)}>` : oneLine(a.address))).join(', ');

// An attached mailbox is a stranger's input, and htmlToText (src/ledger/redact.js) was written for Confluence's own HTML: an
// unclosed comment, script or tag repeated thousands of times would stall it. This takes those out first, in one pass each,
// the way a browser reads them: an unclosed one runs to the end.
export function tameHtml(html) {
  let s = String(html ?? '').replaceAll('<![CDATA[', '');
  for (const [open, close] of [[/<!--/g, /-->/g], [/<script\b/gi, /<\/script/gi], [/<style\b/gi, /<\/style/gi]]) {
    let out = '', at = 0;
    for (let m; at < s.length && (open.lastIndex = at, m = open.exec(s));) {
      out += `${s.slice(at, m.index)} `;
      close.lastIndex = open.lastIndex;
      const end = close.exec(s);
      at = end ? (close.source === '-->' ? close.lastIndex : end.index) : s.length;
    }
    s = out + s.slice(at);
  }
  const last = s.lastIndexOf('>') + 1; // a "<" after the last ">" opens no tag
  return s.slice(0, last) + s.slice(last).replaceAll('<', '&lt;');
}

// One message. n is its place in the mailbox, which Jira never changes (an attachment can't be edited in place).
export async function parseMessage(bytes, n = 0) {
  const m = await PostalMime.parse(bytes);
  const at = Date.parse(m.date ?? '');
  return {
    n, sha256: sha(bytes),
    subject: oneLine(m.subject).slice(0, 200) || 'No subject', from: person(m.from) || 'Unknown sender',
    date: Number.isNaN(at) ? null : new Date(at).toISOString(),
    messageId: ids(m.messageId)[0] || null, refs: [...new Set([...ids(m.references), ...ids(m.inReplyTo)])],
    header: [['From', people(m.from ? [m.from] : [])], ['To', people(m.to)], ['Cc', people(m.cc)], ['Bcc', people(m.bcc)], ['Date', oneLine(m.headers.find(h => h.key === 'date')?.value)], ['Subject', oneLine(m.subject)]].filter(([, v]) => v),
    text: (m.text?.trim() ? m.text : htmlToText(tameHtml(m.html))).replace(/\r\n?/g, '\n').trim(),
    attachments: m.attachments.map(a => oneLine(a.filename) || a.mimeType),
  };
}

// Every message of the mailbox, or throws with the reason it stays one file.
export async function readMailbox(bytes) {
  if (bytes.length > MAILBOX_MAX_BYTES) throw new Error('it is over 5 MB');
  const parts = splitMbox(bytes);
  if (!parts.length) throw new Error("it isn't an mbox file Silcrow can read");
  if (parts.length > MAILBOX_MAX_MESSAGES) throw new Error(`it holds ${parts.length} emails, and Silcrow opens at most ${MAILBOX_MAX_MESSAGES}`);
  const out = [];
  for (const [n, p] of parts.entries()) {
    try { out.push(await parseMessage(p, n)); } catch { throw new Error(`email ${n + 1} in it can't be read`); }
  }
  return out;
}

// What the clerk reads, what a redaction counts in, and what a release sends: the same text.
export const mailBody = m => [
  ...m.header.map(([k, v]) => `${k}: ${v}`),
  ...(m.attachments.length ? [`Files attached to the email, by name only: ${m.attachments.join(', ')}`] : []),
  '', m.text || '(no text)',
].join('\n');
