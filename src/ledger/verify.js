// "Check the record": after a send, three lines on whether what was sent still stands. Pure; the
// verifyRecord resolver in src/index.js does the reads. It reads only; the restore is a separate press (src/ledger/tamper.js).
import { createHash } from 'node:crypto';
import { route } from '@forge/api';
import { ledgerHash } from './state.js';
import { changedLines } from './tamper.js';

export const sha256 = s => createHash('sha256').update(s).digest('hex');
const short = h => h.slice(0, 16);

// Each line, and the whole check, has one of three outcomes: matches, differs, or unread when something couldn't be
// read. Unread is not a difference: a viewer who can't open the request must never be told the record was changed.
// ok is the same thing for callers that want one value: true, false, or null for unread.
const line = (state, text, more = {}) => ({ state, ok: { matches: true, differs: false, unread: null }[state], text, ...more });
const overall = lines => { const state = ['differs', 'unread'].find(s => lines.some(l => l.state === s)) || 'matches'; return { state, ok: line(state).ok, lines }; };
// The people the stored record already names, by account id (src/ledger/tamper.js shows a name, never an id).
const namesIn = l => Object.fromEntries([...(l.scope?.custodians || []), ...(l.suggestions?.people || []), ...Object.values(l.records || {}).flatMap(r => r.candidate?.workItem?.people || [])]
  .filter(p => p?.accountId && p.name).map(p => [p.accountId, p.name]));

// ledger: as stored now, with responded as respond wrote it.
// page: the log page read now, { body (storage format), version, editor (display name or null), original }, or null.
// original: the body of the version the app wrote, read when the page is at another version, else absent or null.
// attachments: file names on the request now, or null when the read failed.
export function checkRecord(ledger, { page, attachments }) {
  const sent = ledger.responded;
  if (!sent?.ledgerHash) return overall([line('unread', 'This response was sent before Silcrow kept the values this check compares against, so there is nothing to check it with.')]);

  const now = ledgerHash(ledger);
  const one = now === sent.ledgerHash
    ? line('matches', `The stored search record still hashes to ${short(sent.ledgerHash)}, the value sent in the letter.`)
    : line('differs', `The stored search record changed after the response was sent: the letter says ${short(sent.ledgerHash)}, the record now hashes to ${short(now)}.`);

  const by = page?.editor ? ` Last edited by ${page.editor}.` : '';
  // A page edited and then restored (src/ledger/tamper.js) is at a later version but reads exactly as written.
  const asWritten = b => b.includes(sent.ledgerHash) && ((sent.logPageSha256 && sha256(b) === sent.logPageSha256) || b === page.original);
  const two = !page ? line('unread', "The log page could not be read, so it wasn't checked. It may have been deleted, moved or restricted.")
    : page.version !== sent.logPageVersion && asWritten(page.body)
      ? line('matches', `The log page is at version ${page.version} and reads exactly as the app wrote it in version ${sent.logPageVersion}, with the same hash.`)
    : page.version !== sent.logPageVersion && page.body.includes(sent.ledgerHash) && !sent.logPageSha256 && typeof page.original !== 'string'
      ? line('unread', `The log page is at version ${page.version}, and version ${sent.logPageVersion}, which the app wrote, could not be read to compare.${by}`)
    : page.version !== sent.logPageVersion ? line('differs', `The log page was edited after the response was sent (version ${page.version}). The app wrote version ${sent.logPageVersion}.${by}`,
      typeof page.original === 'string' ? { diff: { ...changedLines(page.original, page.body, 10, namesIn(ledger)), wrote: sent.logPageVersion }, restore: true } : {})
    : !page.body.includes(sent.ledgerHash) || (sent.logPageSha256 && sha256(page.body) !== sent.logPageSha256)
      ? line('differs', `The log page no longer matches what the app wrote, though it is still at version ${page.version}.${by}`)
      : line('matches', `The log page is still at version ${page.version}, as the app wrote it, and carries the same hash.`);

  const files = sent.files || [];
  const missing = attachments ? files.filter(f => !attachments.includes(f.name)) : files;
  const three = !files.length ? line('matches', 'No files were sent with this response, so there are none to look for.')
    : !attachments ? line('unread', "The files on the request could not be read, so they weren't checked. You may not have access to the request.")
    : missing.length ? line('differs', `Missing from the request: ${missing.map(f => f.name).join(', ')}.`)
    : line('matches', files.length === 1 ? 'The released file is still on the request.' : `All ${files.length} released files are still on the request.`);

  return overall([one, two, three]);
}

// The reads behind the check, all GETs as the user: the log page now, the version the app wrote when the page has
// moved on, the last editor's name and the request's files. get: rest from src/forge.js, or a fake in tests. Writes
// nothing; verifyFor in src/index.js tags the log page itself (pageRead), the verify-search-record tool doesn't.
export async function readCheck(issueKey, ledger, get) {
  const { logPageId: id, logPageVersion: sentVersion } = ledger.responded;
  const [pg, issue] = await Promise.all([
    id ? get('confluence', 'GET', route`/wiki/api/v2/pages/${id}?body-format=storage`) : null,
    get('jira', 'GET', route`/rest/api/3/issue/${issueKey}?fields=attachment`),
  ]);
  const authorId = pg?.ok && pg.json.version?.authorId;
  const who = authorId ? await get('jira', 'GET', route`/rest/api/3/user?accountId=${authorId}`) : null;
  const orig = pg?.ok && pg.json.version?.number !== sentVersion
    ? await get('confluence', 'GET', route`/wiki/api/v2/pages/${id}?body-format=storage&version=${sentVersion}`) : null;
  // An answer without the field it was asked for is unread, not an empty page or a missing file.
  const body = pg?.ok ? pg.json.body?.storage?.value : null;
  const page = typeof body === 'string' ? { body, version: pg.json.version?.number, editor: who?.ok ? who.json.displayName : null, original: orig?.ok ? orig.json.body?.storage?.value ?? null : null } : null;
  const listed = issue.ok ? issue.json.fields?.attachment : null;
  const attachments = Array.isArray(listed) ? listed.map(a => a.filename) : null;
  return { pageRead: !!pg?.ok, checkedAt: new Date().toISOString(), ...checkRecord(ledger, { page, attachments }) };
}
