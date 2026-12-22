// What the panel, the log page and the declaration say about an opened mailbox (src/mail/walk.js). No imports: the panel
// bundles this file, and must not bundle the mail parser.

// At most this many emails of one mailbox become records, so the ledger stays under Forge's stored-value limit.
export const MAILBOX_MAX_RECORDS = 60;
export const isEmail = c => !!c?.file?.email;
export const emailsHeading = n => `Emails from the custodians' mailboxes: ${n}`;
// Panel rows [key, record]: each mailbox's emails by thread, oldest first, threads in the order they start.
export const emailOrder = ([, a], [, b]) => {
  const x = a.candidate.file, y = b.candidate.file;
  return x.attachmentId.localeCompare(y.attachmentId) || x.email.t - y.email.t || x.email.n - y.email.n;
};
// The words on an email's buttons in the panel: "Re: Controller visit Friday, Mitch Davis", a long subject cut at 60 characters.
export const emailLabel = (subject, from) => `${subject.length > 60 ? `${subject.slice(0, 57).trim()}...` : subject}, ${from}`;
export const emailLabelOf = c => { const m = c.title.match(/^(.*) \(email from (.*?)(?:, (\d{4}-\d\d-\d\d))?\)$/s); return m ? emailLabel(m[1], [m[2], m[3]].filter(Boolean).join(', ')) : c.title; };
export const EMAIL_RELEASE_NOTE = 'Release sends this email to the requester as a text file: its headers and its text, as shown by Read the email. Files attached to it are listed by name only. If part of it is exempt, list the exact phrases to redact below, then pick the exemption and say how it applies.';
export const MAILBOX_LIMIT = "Emails in a mailbox are found by the requester's exact phrase, by the key of a work item or the title or address of a page the search found, and by the reply headers that join a thread. An email that uses other words and isn't in such a thread is not found; it is counted with the ones not listed.";
// A withheld email in the letter: never its subject or sender, which can be the exempt part (a private person who wrote in).
// Its number in the file tells two of one day apart. "On the task", not "handed over": the clerk may have attached the file.
export const withheldEmail = c => `An email${c.file.email.date ? ` dated ${c.file.email.date}` : ''}, number ${c.file.email.n + 1} in the mailbox file on ${c.file.custodian}'s task`;
// For the search record, the declaration and the appeal note, which people beyond the clerk can open: an email that isn't
// released is named by its date, its mailbox and its number in the file, its relevance reason (often the model's, which can
// describe it) is left out, and no path quotes another email's subject. The
// ledger itself is unchanged, so each page prints the hash of the real one.
export const EMAIL_REASON = 'the reason is in the Silcrow panel, because it can describe this email.';
export function maskEmails(ledger) {
  const entries = Object.entries(ledger.records || {});
  if (!entries.some(([, r]) => isEmail(r.candidate))) return ledger;
  return { ...ledger, records: Object.fromEntries(entries.map(([k, r]) => {
    if (!isEmail(r.candidate)) return [k, r];
    const c = r.candidate, e = c.file.email;
    const out = !!r.disclosure?.release;
    return [k, { ...r, ...(!out && r.relevance ? { relevance: { ...r.relevance, reason: EMAIL_REASON } } : {}), candidate: { ...c, title: out ? c.title : withheldEmail(c), file: { ...c.file, email: { ...e, via: e.via.by === 'thread' ? { ...e.via, subject: null } : e.via } } } }];
  })) };
}
export const MAILBOX_READ_REFUSED = 'Only someone who can resolve this request can read the emails here. A Jira admin can grant Resolve issues in the project\'s permissions.';
export const MAILBOX_OFF = 'Opening mailboxes is switched off in this version of Silcrow.';
export const EMAIL_LETTER_NOTE = 'A released email is provided as a text file with its headers and its text. Files attached to an email are listed in it by name only; ask in a reply here if you need them.';

const because = via => via.by === 'phrase' ? "uses the requester's phrase" : via.by === 'work item' ? `names ${via.key}, a work item the search found` : `names "${via.title}", a page the search found`;
export const viaLine = via => via.by === 'clerk' ? 'Added by the clerk from the rest of the mailbox'
  : via.by === 'thread' ? `In the same thread as ${via.subject ? `"${via.subject}"` : 'another email'}, which ${because(via.of)}`
  : `${because(via)[0].toUpperCase()}${because(via).slice(1)}`;

// The coverage box's email line, once a custodian's mailbox has been read: "not searched" is no longer true, and one file isn't all mail.
export function mailboxCoverage(lines, ledger) {
  const boxes = Object.values(ledger?.mailboxes || {}).filter(b => b.read);
  if (!boxes.length) return lines;
  const what = `${s(boxes.length, 'mailbox file', 'mailbox files')} on the custodians' tasks (${s(boxes.reduce((n, b) => n + b.read, 0), 'email', 'emails')})`;
  const none = 'Email: not searched, because no mail archive is connected.';
  return lines.flatMap(l => l.startsWith(none) ? [`Email: read only from ${what}. No mail archive is connected.${l.slice(none.length)}`]
    : /^Email: (partly )?searched through/.test(l) ? [l, `Email also read from ${what}.`] : [l]);
}

const s = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// One line per mailbox, for the panel, the log page and the declaration. Nothing is left out unsaid.
export function mailboxLines(ledger) {
  return Object.entries(ledger?.mailboxes || {}).map(([id, b]) => {
    const head = `${b.filename}, attached to ${b.taskKey} by ${b.attachedBy}`;
    if (b.why) return { id, text: `${head}: not opened, because ${b.why}. It is listed as one file.`, rest: 0 };
    const listed = Object.keys(ledger.records).filter(k => k.startsWith(`file:${id}#`)).length, rest = b.read - b.repeats - listed;
    return { id, rest, read: b.read, text: [
      `${head}: ${s(b.read, 'email', 'emails')} read.`,
      `${s(b.phrase, "uses the requester's phrase", "use the requester's phrase")}, ${s(b.named, 'names a work item or page the search found', 'name a work item or page the search found')}, and ${s(b.thread, 'more is in the same threads', 'more are in the same threads')}.`,
      b.repeats ? `${s(b.repeats, 'repeated copy was', 'repeated copies were')} skipped.` : null,
      `${s(rest, "other email isn't", "other emails aren't")} listed as ${rest === 1 ? 'a record' : 'records'}.`,
      b.outOfRange ? `${s(b.outOfRange, 'of them matched but is', 'of them matched but are')} outside the date range.` : null,
      b.over ? `${b.over} of them matched past the limit of ${MAILBOX_MAX_RECORDS} records a mailbox.` : null,
    ].filter(Boolean).join(' ') };
  });
}
