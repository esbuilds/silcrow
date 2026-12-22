// A clerk's decision on a page a rerun found after the response was sent: "Needs follow-up" or "Outside this request",
// with a reason. It sits under its own KV key, tied to the hash the letter carries, and nothing here writes the ledger or
// reopens the request. Only sendLate posts: a page marked Needs follow-up, whole, as one public reply. kv, get, mine and
// the calls that read, upload and attach come from src/index.js, or are fakes in tests.
import { route } from '@forge/api';
import { ledgerHash } from './state.js';
import { writeRefusal } from '../authz.js';
import { pageIdOfAri } from '../retrieval/candidates.js';
import { readPages, visibleRerun } from './rerunaccess.js';
import { recordPathLines, STALE_LINE, localDate, lateFileName, lateReply, lateStatement, lateUnfinishedLine } from './copy.js';
import { recordFile } from './letter.js';
import { markedPhrases, readable } from './phrases.js';
import { htmlToText } from './redact.js';
import { sha256 } from './verify.js';

const STATUSES = ['follow-up', 'outside'];
const REASON_MAX = 500;
const CHANGED = 'The page changed since you decided on it. Nothing was sent. Read it, then decide again.';
// { rev, sentHash, byPage: { [pageId]: [{ version, status, reason, by, at, rerunAt }] } }: the last entry is the
// decision, the ones before it are kept. No page title is stored, since a later viewer may not be allowed to see it.
const reviewKey = issueKey => `rerun-review:${issueKey}`;
// { at, by, version, name, sha256, statement, sentAt, commentId }: one page's send. The store creates the key only once
// and it goes on before the reply, so a page is sent at most once. Without sentAt, that send didn't finish (checkLate).
const sendKey = (issueKey, pageId) => `late-send:${issueKey}:${pageId}`;
const heldLine = s => (s.sentAt ? 'This page was already sent to the requester.' : lateUnfinishedLine(s.at));

// Why nothing can be decided on this request, or null.
function reviewOff(ledger, stored) {
  const sent = ledger.responded.ledgerHash;
  if (!sent) return "This response was sent before Silcrow kept the value a decision is tied to, so pages found later can't be decided here.";
  if (ledgerHash(ledger) !== sent || (stored && stored.sentHash !== sent)) return 'The stored search record no longer matches the value in the letter, so pages found later can\'t be decided here. Press Check the record.';
  return null;
}

// What the panel shows of a rerun, to the person asking (src/ledger/rerunaccess.js), with the decisions on its pages.
export async function rerunView({ issueKey, ledger, kept, kv, get, mine }) {
  if (!kept) return kept;
  const stored = await kv.get(reviewKey(issueKey));
  const [r, refusal] = await Promise.all([visibleRerun(kept, get, stored?.byPage), writeRefusal(issueKey, mine)]);
  const found = [...r.before, ...r.after], decided = [...found, ...r.earlier].map(c => c.review).filter(Boolean);
  const sends = await Promise.all([...found, ...r.earlier].filter(c => c.review).map(async c => [c.review, await kv.get(sendKey(issueKey, c.pageId))]));
  const names = new Map(await Promise.all([...new Set([...decided.map(d => d.by), ...sends.map(([, s]) => s?.by).filter(Boolean)])].map(async id =>
    [id, await get('jira', 'GET', route`/rest/api/3/user?accountId=${id}`).then(u => (u.ok && u.json?.displayName) || null).catch(() => null)])));
  for (const d of decided) d.byName = names.get(d.by);
  for (const [d, s] of sends) {
    if (s?.sentAt) d.sent = { at: s.sentAt, byName: names.get(s.by), version: s.version, sha256: s.sha256.slice(0, 16) };
    else if (s) d.unfinished = lateUnfinishedLine(s.at);
  }
  return { ...r, paths: Object.fromEntries(found.map(c => [c.pageAri, recordPathLines(c)])),
    deciding: { rev: stored?.rev || 0, ledgerRev: ledger.rev || 0, off: reviewOff(ledger, stored), canResolve: refusal === null } };
}

// One decision. Resolve issues is checked before this runs (WRITE_RESOLVERS); by is the context's account.
// Kept simple: read then write, as the ledger is saved, so two saves in the same instant can lose one.
export async function saveReview({ issueKey, ledger, kept, payload, by, kv, get, mine }) {
  if (!ledger?.responded) return { error: 'Send the response first.' };
  const answer = async more => ({ rerun: await rerunView({ issueKey, ledger, kept, kv, get, mine }), ...more });
  const p = payload || {}, id = String(p.pageId ?? ''), reason = typeof p.reason === 'string' ? p.reason.trim() : '';
  if (!STATUSES.includes(p.status)) return answer({ error: 'Pick Needs follow-up or Outside this request.' });
  if (!reason) return answer({ error: 'Give a reason first.' });
  if (reason.length > REASON_MAX) return answer({ error: `Keep the reason under ${REASON_MAX} characters.` });
  const page = /^\d+$/.test(id) ? (await readPages([id], get)).get(id) : null;
  const stored = await kv.get(reviewKey(issueKey)); // after the page read, so as little as possible happens before the write
  const off = reviewOff(ledger, stored);
  if (off) return answer({ error: off });
  if (p.rev !== (ledger.rev || 0)) return answer({ error: STALE_LINE });
  if (p.reviewRev !== (stored?.rev || 0)) return answer({ error: 'Another decision was saved since you opened this. Read it, then decide again.' });
  const found = [...(kept?.before || []), ...(kept?.after || [])].some(c => pageIdOfAri(c.pageAri) === id);
  if (!page || !(found || stored?.byPage?.[id])) return answer({ error: "That page isn't one the rerun found. Rerun the search, then decide." });
  if (Object.keys(ledger.records).some(ari => pageIdOfAri(ari) === id)) return answer({ error: 'That page was already decided in the response.' });
  if (page.state === 'denied') return answer({ error: "Your account can't open this page now, so nothing was saved. It may be restricted, moved or deleted." });
  if (page.state !== 'open') return answer({ error: "The page couldn't be read just now, so nothing was saved. Try again." });
  const held = await kv.get(sendKey(issueKey, id));
  if (held) return answer({ error: heldLine(held) });
  if (p.version !== page.version) return answer({ error: `The page changed since you opened it (version ${Number(p.version) || 'unknown'} to ${page.version}). Read it, then decide again.` });
  const entry = { version: page.version, status: p.status, reason, by: String(by), at: new Date().toISOString(), rerunAt: kept?.at || null };
  await kv.set(reviewKey(issueKey), { rev: (stored?.rev || 0) + 1, sentHash: ledger.responded.ledgerHash, byPage: { ...stored?.byPage, [id]: [...(stored?.byPage?.[id] || []), entry] } });
  return answer({ notice: 'Decision saved.' });
}

// Sends one page marked Needs follow-up to the requester: the whole page as a file on one public reply, with its
// fingerprint. Resolve issues is checked before this runs, as for Send. read: fetchPageBody, upload: uploadFiles, attach:
// attachUploaded (src/forge.js). The ledger, the letter, the log page and the public log row are never written here.
export async function sendLate({ issueKey, ledger, kept, payload, by, kv, get, mine, read, upload, attach }) {
  if (!ledger?.responded) return { error: 'Send the response first.' };
  const answer = async more => ({ rerun: await rerunView({ issueKey, ledger, kept, kv, get, mine }), ...more });
  const p = payload || {}, id = String(p.pageId ?? ''), key = sendKey(issueKey, id);
  const refusal = async () => {
    const stored = await kv.get(reviewKey(issueKey)), d = /^\d+$/.test(id) ? stored?.byPage?.[id]?.at(-1) : null;
    return reviewOff(ledger, stored) || (p.rev !== (ledger.rev || 0) ? STALE_LINE
      : d?.status !== 'follow-up' ? 'Decide Needs follow-up on this page first.'
      : p.reviewRev !== stored.rev ? 'Another decision was saved since you opened this. Read it, then decide again.'
      : p.version !== d.version ? CHANGED : null);
  };
  if (p.confirmed !== true) return answer({ error: 'Tick the box first: it says you read the page and nothing in it is exempt.' });
  const no = await refusal();
  if (no) return answer({ error: no });
  const held = await kv.get(key);
  if (held) return answer({ error: heldLine(held) });
  // The page as it is now, as this clerk. The title and the text must both be the version decided on.
  const [page, body] = await Promise.all([readPages([id], get).then(m => m.get(id)), read(id).catch(() => null)]);
  if (page.state === 'denied') return answer({ error: "Your account can't open this page now, so nothing was sent. It may be restricted, moved or deleted." });
  if (page.state !== 'open' || !body) return answer({ error: "The page couldn't be read just now, so nothing was sent. Try again." });
  if (page.version !== p.version || body.version !== p.version) return answer({ error: CHANGED });
  const at = new Date().toISOString(), name = lateFileName(issueKey, page.title);
  const content = recordFile({ requestKey: issueKey, title: page.title, pageId: id, version: p.version, exportedOn: localDate(at), bodyHtml: body.bodyHtml });
  if (markedPhrases(ledger).some(x => [page.title, content, htmlToText(content)].some(t => readable(t, x))))
    return answer({ error: "Something redacted in the response can be read on this page, and Silcrow can't redact a page sent from here. Nothing was sent. Write a reply on the request instead." });
  let ids;
  try { ids = await upload(issueKey, [{ name, content }]); } catch (e) { return answer({ error: /Nothing was sent/.test(e.message) ? e.message : "Jira didn't take the file. Nothing was sent. Try again." }); }
  if (ids?.length !== 1) return answer({ error: "Jira didn't take the file. Nothing was sent. Try again." });

  const send = { at, by: String(by), version: p.version, name, sha256: sha256(content), statement: lateStatement(p.version) };
  try { await kv.set(key, send, { keyPolicy: 'FAIL_IF_EXISTS' }); } catch {
    return answer({ error: (await kv.get(key)) ? 'Another press got there first, so this one sent nothing. Reload the request in a minute to see how it ended.' : "Silcrow couldn't start this, so nothing was sent. Try again." });
  }
  const changed = await refusal(); // a decision saved while the page was read and uploaded
  if (changed) { await kv.delete(key); return answer({ error: changed }); }
  const reply = await attach(issueKey, ids, lateReply({ respondedAt: ledger.responded.at, name, sha256: send.sha256 })).catch(() => ({ ok: false, status: 'no answer' }));
  if (!reply.ok && reply.status < 500) { await kv.delete(key); return answer({ error: `Jira refused the reply (${reply.status}). Nothing was sent.` }); }
  // No answer or a 5xx may have taken effect, so the key stays and the clerk checks the request.
  const done = reply.ok && await kv.set(key, { ...send, sentAt: new Date().toISOString(), commentId: reply.json?.comment?.id ?? null }).then(() => true, () => false);
  return answer(done ? { notice: 'The page was sent to the requester as a public reply. The first response is unchanged.' } : { error: lateUnfinishedLine(at) });
}

// How a send that didn't finish ended: the file or the reply is on the request, so it's recorded as sent, or neither is, so
// the page can be sent again. Waits a minute first, since a press has at most 25 seconds and may still be running.
export async function checkLate({ issueKey, ledger, kept, payload, kv, get, mine }) {
  if (!ledger?.responded) return { error: 'Send the response first.' };
  const answer = async more => ({ rerun: await rerunView({ issueKey, ledger, kept, kv, get, mine }), ...more });
  const key = sendKey(issueKey, String(payload?.pageId ?? '')), send = await kv.get(key);
  if (!send || send.sentAt) return answer({});
  if (Date.now() - Date.parse(send.at) < 60000) return answer({ error: 'That send may still be running. Try again in a minute.' });
  const [issue, comments] = await Promise.all([route`/rest/api/3/issue/${issueKey}?fields=attachment`, route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=100`].map(path => get('jira', 'GET', path).catch(() => null)));
  const files = issue?.ok && issue.json?.fields?.attachment, replies = comments?.ok && comments.json?.comments;
  if (!Array.isArray(files) || !Array.isArray(replies)) return answer({ error: "The request's files and replies couldn't be read just now, so nothing changed. Try again." });
  if ((await kv.get(key))?.at !== send.at) return answer({}); // checked and sent again by someone else meanwhile
  // The reply carries the start of the file's SHA-256, so it's known even if Jira changed the file's name.
  const reply = replies.find(c => c.jsdPublic !== false && JSON.stringify(c.body ?? '').includes(send.sha256.slice(0, 16)));
  // A file with this name from before that press (5 s for clocks that differ) isn't this one. A time that can't be read
  // counts as this one.
  if (reply || files.some(f => f.filename === send.name && !(Date.parse(f.created) < Date.parse(send.at) - 5000))) {
    await kv.set(key, { ...send, sentAt: send.at, commentId: reply?.id ?? null });
    return answer({ notice: "It's on the request, so the page is recorded as sent." });
  }
  await kv.delete(key);
  return answer({ notice: "It isn't on the request, so the page wasn't sent. You can send it again." });
}
