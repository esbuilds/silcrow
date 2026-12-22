// The written response under the request's law (Kentucky: KRS 61.880(1); src/clock/law.js). Plain text, posted as the
// public reply on the request.
import { exemptionById } from './exemptions.js';
import { ledgerHash } from './state.js';
import { dueOf, lawOf, jurisdictionOf, isKentucky } from '../clock/law.js';
import { redactRecord, redactText } from './redact.js';
import { hideTitles } from './phrases.js';
import { isWorkItem, workItemFile, WORK_ITEM_LETTER_NOTE } from '../retrieval/workitems.js';
import { sourcesLines } from './collect.js';
import { isEmail, EMAIL_LETTER_NOTE, withheldEmail } from '../mail/lines.js';
import { mailFile } from '../mail/file.js';
import { SEND_MAX_FILE_BYTES, mb, localDate, byHandKind } from './copy.js';
import { sha256 } from './verify.js';
import { declarationLetterLine } from './declaration.js';

const ex = id => exemptionById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Released records reach the requester as files on the request. One send fetches, uploads and attaches them all inside the
// 25 s resolver limit. Jira takes about 0.4 s a file to attach (Dec 21, 2026: 15 files in 6.2 s, and 20 were accepted).
// Kept simple: hard cap of 15 files per send; batch across sends if agencies need more.
export const MAX_FILES = 15;
// The records the send attaches. A whiteboard or database provided by hand (byHand) is released in the letter but
// never attached (src/ledger/state.js, setDisclosure).
export const releasedRecords = ledger => Object.values(ledger.records).filter(r => r.relevance?.responsive === true && r.disclosure?.release === true && !r.disclosure.byHand && !r.candidate.form);

// pageAri -> "REC-2 - Main Street signal timing.html", unique within the request. A custodian's file keeps
// its own extension: "REC-2 - RE 5th and Main signal timing.eml".
export function attachmentNames(ledger) {
  const out = {}, used = new Set();
  for (const r of releasedRecords(ledger)) {
    const clean = r.candidate.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
    const ext = isEmail(r.candidate) ? '.txt' : r.candidate.file ? (clean.match(/\.[A-Za-z0-9]{1,8}$/)?.[0] || '') : isWorkItem(r.candidate) ? '.txt' : '.html';
    const base = `${ledger.requestKey} - ${(r.candidate.file && !isEmail(r.candidate) ? clean.slice(0, clean.length - ext.length) : clean).slice(0, 120)}`;
    let name = `${base}${ext}`;
    for (let n = 2; used.has(name); n++) name = `${base} (${n})${ext}`;
    used.add(name);
    out[r.candidate.pageAri] = name;
  }
  return out;
}

// Why this send can't carry its released records, or null. The panel shows it before Send (gateOf in src/index.js), and the send
// checks it again before anything is fetched (sendCapError). A single file
// over FILE_MAX_BYTES can't be released at all (setDisclosure).
export function sendCap(ledger) {
  const recs = releasedRecords(ledger);
  if (recs.length > MAX_FILES) return `This response releases ${recs.length} records, and one send can attach at most ${MAX_FILES}.`;
  const bytes = recs.reduce((n, r) => n + (r.candidate.file?.size || 0), 0);
  if (bytes > SEND_MAX_FILE_BYTES) return `The released custodian files add up to ${mb(bytes)}, and one send can carry at most ${mb(SEND_MAX_FILE_BYTES)}. Withhold some, or hand them over outside the app.`;
  return null;
}
export const sendCapError = ledger => { const why = sendCap(ledger); return why && `${why} Nothing was sent.`; };

// redactedUnder (a citation) is set only for a record released with redactions; bodyHtml is then the
// redacted plain-text body from redact.js. Without it the output is what it always was, byte for byte.
export const recordFile = ({ requestKey, title, pageId, version, exportedOn, bodyHtml, redactedUnder }) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>
<p><strong>${esc(title)}</strong><br>Confluence page ${esc(pageId)}, version ${esc(version)}. Released ${esc(exportedOn)} in response to request ${esc(requestKey)}. Images and files attached to the page are not included.</p>${redactedUnder ? `
<p>Parts of this record are redacted under ${esc(redactedUnder)}. Each redaction is marked in brackets where the text was. The rest of the record is shown as plain text, without its original layout.</p>` : ''}
<hr>
${bodyHtml}
</body></html>
`;

export const hasRedactions = r => r.disclosure?.release === true && r.disclosure.redactions?.length > 0;

// One released record as a file. With redactions it throws, naming the record, when a phrase matched
// nothing or can still be read (redact.js), so the caller sends nothing. redacted: passages replaced.
export function releasedFile({ requestKey, record, name, version, exportedOn, bodyHtml }) {
  const c = record.candidate, d = record.disclosure;
  const base = { requestKey, title: c.title, pageId: c.pageId, version, exportedOn };
  if (!hasRedactions(record)) return { name, content: recordFile({ ...base, bodyHtml }), redacted: 0 };
  const citation = ex(d.exemptionId).citation;
  const r = redactRecord({ title: c.title, bodyHtml, phrases: d.redactions, citation });
  return { name, content: recordFile({ ...base, bodyHtml: r.bodyHtml, redactedUnder: citation }), redacted: r.total };
}

// One released work item (card T1) as a plain text file: body is workItemBody's text, read as the clerk. Redaction
// phrases apply to it the way they apply to a page, and fail closed the same way (redactText). text: true tells
// multipartBody to send it as text/plain.
export function releasedWorkItem({ requestKey, record, name, updated, exportedOn, body }) {
  const c = record.candidate, d = record.disclosure;
  const base = { requestKey, key: c.workItem.key, title: c.title, updated, exportedOn };
  if (!hasRedactions(record)) return { name, content: workItemFile({ ...base, body }), redacted: 0, text: true };
  const citation = ex(d.exemptionId).citation;
  const r = redactText({ title: c.title, text: body, phrases: d.redactions, citation });
  return { name, content: workItemFile({ ...base, body: r.text, redactedUnder: citation }), redacted: r.total, text: true };
}

// One email from a custodian's mailbox as a plain text file (src/mail/parse.js, mailBody). Redacted the way a work item is.
export function releasedEmail({ requestKey, record, name, exportedOn, body }) {
  const c = record.candidate, d = record.disclosure;
  const base = { requestKey, title: c.title, file: c.file, exportedOn };
  if (!hasRedactions(record)) return { name, content: mailFile({ ...base, body }), redacted: 0, text: true };
  const citation = ex(d.exemptionId).citation;
  const r = redactText({ title: c.title, text: body, phrases: d.redactions, citation, what: 'email' });
  return { name, content: mailFile({ ...base, body: r.text, redactedUnder: citation }), redacted: r.total, text: true };
}

// multipart/form-data built by hand (no form-data package): part name "file", as attachTemporaryFile requires.
// File names come from attachmentNames, which strips quotes and control characters. content is a string
// (a released page, sent as UTF-8) or a Buffer (a custodian's file, sent byte for byte with its own type).
const safeType = t => /^[\w.+-]+\/[\w.+-]+$/.test(t || '') ? t : 'application/octet-stream';
export const multipartBody = (files, boundary) => Buffer.concat([...files.flatMap(f => [
  Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${f.name}"\r\nContent-Type: ${Buffer.isBuffer(f.content) ? safeType(f.type) : f.text ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8'}\r\n\r\n`, 'utf8'),
  Buffer.isBuffer(f.content) ? f.content : Buffer.from(f.content, 'utf8'),
  Buffer.from('\r\n'),
]), Buffer.from(`--${boundary}--\r\n`)]);

// Plain string for the service desk attachment comment (wiki markup path), so no citations in it.
export const attachmentComment = ledger => {
  const n = releasedRecords(ledger).length;
  return `Released records for request ${ledger.requestKey}: ${n} file${n === 1 ? '' : 's'} attached.`;
};

// The first thing the requester reads: what they get, in plain words, before any statute.
const records = n => `${n} record${n === 1 ? '' : 's'}`;
// byHand: how many of the released records are whiteboards or databases provided separately, never attached.
export function plainSummary(released, withheld, delayed, redacted = 0, byHand = 0) {
  const lead = delayed ? 'Our decision on your request is below. Some records will be available later, as explained under Delay.' : 'Your request is answered.';
  const attached = released - byHand;
  const files = `attached to this request as files${redacted ? ` (${redacted} with redactions, each marked where the text was)` : ''}`;
  const parts = [
    released && (!byHand ? `releasing ${records(released)}, ${files}`
      : !attached ? `releasing ${records(released)}, provided separately`
        : `releasing ${records(released)}: ${attached} ${files} and ${byHand} provided separately`),
    withheld && `withholding ${records(withheld)}, with the reason ${withheld === 1 ? '' : 'for each '}below`,
  ].filter(Boolean);
  return `${lead} ${parts.length ? `We are ${parts.join(', and ')}.` : 'We are not releasing or withholding any records.'}`;
}

// Quoted verbatim from https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=56330 (text-matched 2026-11-19).
export const KRS_61_878_4 = 'KRS 61.878(4): "If any public record contains material which is not excepted under this section, the public agency shall separate the excepted and make the nonexcepted material available for examination."';

// The released files as renderLetter takes them, from the built files ({ pageAri, name, content, version? }). The send
// and "Draft the whole response" both pass their files through here, so both letters print the same SHA-256 lines.
export const fileFingerprints = files => files.map(f => ({ pageAri: f.pageAri, name: f.name, sha256: sha256(f.content), ...(f.version ? { version: f.version } : {}) })); // multipartBody sends content as UTF-8

// The preview's files, inside a time budget well under the resolver's 25 s. build: () => releasedFiles(...). On a
// timeout or a failure the preview goes out without SHA-256 lines (files []) and says so (leftOut). status: the HTTP
// status a fetch error names, if any; the error's text names the record, so it is never returned or logged.
export const PREVIEW_FILES_MS = 10000;
export async function previewFingerprints(build, ms = PREVIEW_FILES_MS) {
  let timer;
  const late = new Promise(res => { timer = setTimeout(() => res({ files: [], leftOut: 'timeout', status: null }), ms); });
  const built = Promise.resolve().then(build).then(
    files => ({ files: fileFingerprints(files), leftOut: null, status: null }),
    e => ({ files: [], leftOut: 'failed', status: String(e?.message ?? '').match(/\((\d{3})\)/)?.[1] ?? null }));
  try { return await Promise.race([built, late]); } finally { clearTimeout(timer); }
}

// files: [{ pageAri, name, sha256 }] from fileFingerprints. With them, each released record gives the first 16
// characters of its file's SHA-256, so the requester can match the file she downloaded. Without them the
// letter is what it always was.
// declarationUrl: the search declaration page (src/ledger/declaration.js); null leaves the line out.
export function renderLetter(real, { agency, today, files = [], statusUrl = null, declarationUrl = null }) {
  const ledger = hideTitles(real)(real);
  const sha = Object.fromEntries(files.map(f => [f.pageAri, f.sha256]));
  const recs = Object.values(ledger.records).filter(r => r.relevance?.responsive && r.disclosure);
  const released = recs.filter(r => r.disclosure.release);
  const names = attachmentNames(ledger);
  const withheld = recs.filter(r => !r.disclosure.release);
  const redacted = released.filter(hasRedactions);
  const due = dueOf(ledger), L = lawOf(ledger), j = jurisdictionOf(ledger);
  const separation = isKentucky(j) ? KRS_61_878_4 : j.text?.separation || null;
  const lines = [
    agency,
    `Response to open records request ${ledger.requestKey}`,
    '',
    plainSummary(released.length, withheld.length, !!ledger.delay, redacted.length, released.filter(r => r.disclosure.byHand).length),
    '',
    `We received your request on ${ledger.received}${ledger.receivedAfterHours ? ', after business hours' : ''}. This response is issued on ${today}. ${L.gives(due)}`,
    '',
    `Released records (${released.length}):`,
    ...(released.length ? released.map(r => {
      if (r.disclosure.byHand) return `- ${r.candidate.title} (${byHandKind(r.candidate)}, which can't be attached as a file, so it is provided separately)`;
      const h = sha[r.candidate.pageAri];
      const from = r.candidate.file?.workItemFile ? `, a file attached to work item ${r.candidate.file.taskKey}`
        : isEmail(r.candidate) ? `, one email from ${r.candidate.file.filename}, a mailbox file on ${r.candidate.file.custodian}'s task`
        : r.candidate.file ? `, a file handed over by ${r.candidate.file.custodian}` : isWorkItem(r.candidate) ? ', a Jira work item with its comments' : '';
      const line = `- ${r.candidate.title} (attached as "${names[r.candidate.pageAri]}"${from}${h ? `, SHA-256 ${h.slice(0, 16)}` : ''})`;
      if (!hasRedactions(r)) return line;
      const e = ex(r.disclosure.exemptionId);
      return `${line}. Released with redactions under ${e.citation}, which covers: "${e.text}" How it applies: ${r.disclosure.explanation}`;
    }) : ['None.']),
    redacted.length ? `Where a record is released with redactions, the exempt material was taken out and the rest is provided. Each redaction is marked in the file where the text was.${separation ? ` ${separation}` : ''}` : null,
    released.some(r => sha[r.candidate.pageAri]) ? 'The SHA-256 beside each file is the start of its fingerprint. Any tool that computes SHA-256 gives the same value for the file you download, and a different one if a single character changed.' : null,
    released.some(r => !r.disclosure.byHand && isWorkItem(r.candidate)) ? WORK_ITEM_LETTER_NOTE : null,
    released.some(r => isEmail(r.candidate)) ? EMAIL_LETTER_NOTE : null,
    released.some(r => !r.disclosure.byHand) ? `Copies of the released records are attached to this request as files. Images and files embedded in a page are not included; ask in a reply here if you need them.${L.inspect}` : null,
    '',
    `Withheld records (${withheld.length}):`,
    ...(withheld.length ? withheld.map(r => {
      const e = ex(r.disclosure.exemptionId);
      return `- ${isEmail(r.candidate) ? withheldEmail(r.candidate) : r.candidate.title}. Withheld under ${e.citation}, which covers: "${e.text}" How it applies: ${r.disclosure.explanation}`;
    }) : ['None.']),
  ];
  const sources = sourcesLines(ledger);
  if (sources.length) lines.push('', ...sources);
  // A delay notice went out on its own (src/ledger/delaynotice.js): the letter points to it instead of repeating it.
  if (ledger.delay && ledger.delayNotice) lines.push('', `Delay (${L.delayCite}): A delay notice was sent on ${localDate(ledger.delayNotice.at)}. The records will be available on ${ledger.delay.availableOn}.`);
  else if (ledger.delay) lines.push('', `Delay (${L.delayCite}): ${ledger.delay.explanation} The records will be available on ${ledger.delay.availableOn}.`);
  lines.push(
    '',
    withheld.length || redacted.length ? L.appeal : null,
    'This response is issued by the official custodian of records or under the custodian\'s authority.',
    statusUrl ? `Track this request without signing in: ${statusUrl}` : null,
    declarationUrl ? declarationLetterLine(declarationUrl) : null,
    `Search record ${ledgerHash(real)}`,
  );
  return lines.filter(l => l !== null).join('\n');
}

// Atlassian Document Format for the comment API. Plain text nodes, so nothing in a citation such as
// "(1)(i)" is read as wiki markup. Lines starting "- " become bullet lists; blank lines are dropped.
export function toAdf(text) {
  // A line ending in an https URL (the status link) gets that URL as a link mark, so the requester can click it.
  const para = t => {
    const m = t.match(/^(.*?)(https:\/\/\S+)$/);
    if (!m) return { type: 'paragraph', content: [{ type: 'text', text: t }] };
    const link = { type: 'text', text: m[2], marks: [{ type: 'link', attrs: { href: m[2] } }] };
    return { type: 'paragraph', content: m[1] ? [{ type: 'text', text: m[1] }, link] : [link] };
  };
  const content = [];
  for (const line of text.split('\n').filter(l => l.trim())) {
    if (line.startsWith('- ')) {
      const last = content.at(-1);
      const item = { type: 'listItem', content: [para(line.slice(2))] };
      if (last?.type === 'bulletList') last.content.push(item);
      else content.push({ type: 'bulletList', content: [item] });
    } else content.push(para(line));
  }
  return { type: 'doc', version: 1, content };
}
