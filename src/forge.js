// The only module (besides index.js and the frontend) that touches Forge. Everything else is pure.
import api, { route } from '@forge/api';
import { releasedRecords, attachmentNames, releasedFile, releasedWorkItem, releasedEmail, multipartBody, sendCapError, fileFingerprints } from './ledger/letter.js';
import { isWorkItem, workItemBody, WORK_ITEM_COMMENTS_MAX } from './retrieval/workitems.js';
import { FILE_MAX_BYTES, serviceDeskError } from './ledger/copy.js';
import { chosenVersion, changedError } from './ledger/versions.js';
import { readMailbox, parseMessage, splitMbox, mailBody } from './mail/parse.js';
import { isEmail } from './mail/lines.js';
import { kvs } from '@forge/kvs';

export const kv = kvs;
export const log = (tag, obj) => console.log(`[${tag}] ${JSON.stringify(obj)}`);

// One retry on 429, after Retry-After (at most 3 s, since a resolver has 25 s). A 429 was not processed,
// so a retried create is not made twice.
export async function retry429(call, wait = ms => new Promise(r => setTimeout(r, ms))) {
  const res = await call();
  if (res.status !== 429) return res;
  await wait(Math.min(Number(res.headers?.get?.('Retry-After')) || 1, 3) * 1000);
  return call();
}

// A call a send can go on without: after ms it settles with fallback and calls onCap, so one slow call can't run the
// send into Forge's 25 s limit (REC-52 on 10.25.0 stalled ~22 s after its pages were written). The call itself isn't
// cancelled; its late answer is dropped.
export function capAt(promise, ms, fallback, onCap = () => {}) {
  let t;
  const timer = new Promise(r => { t = setTimeout(() => { onCap(); r(fallback); }, ms); });
  return Promise.race([Promise.resolve(promise).finally(() => clearTimeout(t)), timer]);
}

// A gateway error page is not JSON. Read it as a failed query, so the search lists it as not searched
// instead of failing whole.
export const graphJson = res => res.json().catch(() => ({ errors: [{ message: `The graph answered ${res.status} with a body that is not JSON.` }] }));

export async function tg(opName, query, variables) {
  const t0 = Date.now();
  const res = await retry429(() => api.asUser().requestTeamworkGraph(query, variables));
  const json = await graphJson(res);
  const ms = Date.now() - t0;
  if (json.errors) log('tg-error', { opName, status: res.status, ms, errors: json.errors });
  return { ...json, status: res.status, ms };
}

export async function rest(product, method, path, body, headers) {
  const u = api.asUser();
  const call = product === 'jira' ? u.requestJira.bind(u) : u.requestConfluence.bind(u);
  const res = await retry429(() => call(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }));
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  if (!res.ok) log('rest-error', { product, method, path: path?.value ?? String(path), status: res.status, body: json });
  return { ok: res.ok, status: res.status, json };
}

// The blind-spot meter (src/retrieval/blindspot.js): a page's space id, read as the app, for a link that doesn't name
// its space. Returns only the status and the space id; never the title. The app's read is bound by page restrictions
// too, so a 404 here can mean restricted or deleted.
export async function pageSpaceAsApp(pageId) {
  const res = await retry429(() => api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: { Accept: 'application/json' } }));
  if (!res.ok) return { status: res.status, spaceId: null };
  const spaceId = String((await res.json().catch(() => ({}))).spaceId ?? '');
  return { status: res.status, spaceId: /^\d+$/.test(spaceId) ? spaceId : null };
}

// A space's key from its id, as the app, or null.
export async function spaceKeyAsApp(spaceId) {
  const res = await retry429(() => api.asApp().requestConfluence(route`/wiki/api/v2/spaces/${spaceId}`, { headers: { Accept: 'application/json' } }));
  return res.ok ? (await res.json().catch(() => ({}))).key ?? null : null;
}

// Released records as files on the request, in two steps around the letter. uploadReleased fetches each
// released page as the clerk and uploads them all as temporary service desk files; it throws, naming the
// record, on the first failure, so the caller stops before the letter. attachUploaded then posts one
// public comment carrying the files. Redaction (releasedFile) runs after the fetch and before the upload,
// and a phrase that matched nothing or survived is one of those failures.
// Returns { ids, redacted, files }: temporary attachment ids, pageAri -> passages redacted for the log page,
// and [{ pageAri, name, sha256 }] with the SHA-256 of each file's bytes as uploaded.

// One page body as the clerk, or null. export_view is unverified live; storage is the fallback.
// version: an older version to read (GET /pages/{id}?version=N, same read:page:confluence scope), or null for the current one.
export async function fetchPageBody(pageId, version = null) {
  for (const fmt of ['export_view', 'storage']) {
    const page = await rest('confluence', 'GET', version ? route`/wiki/api/v2/pages/${pageId}?body-format=${fmt}&version=${version}` : route`/wiki/api/v2/pages/${pageId}?body-format=${fmt}`);
    const bodyHtml = page.ok && page.json?.body?.[fmt]?.value;
    if (typeof bodyHtml === 'string') return { bodyHtml, format: fmt, version: page.json.version?.number ?? version, changedAt: page.json.version?.createdAt };
  }
  return null;
}

// One work item as the clerk (read:jira-work), for a draft, a redaction count or a release (card T1): its fields, then
// every comment oldest first from the comment endpoint, 100 a call. Returns { fields, comments, body } or null when
// the clerk can't read it. body is the plain text of src/retrieval/workitems.js, workItemBody.
export async function fetchWorkItem(key) {
  const issue = await rest('jira', 'GET', route`/rest/api/3/issue/${key}?fields=summary,description,status,assignee,reporter,created,updated,attachment`);
  if (!issue.ok || !issue.json?.fields) return null;
  const comments = [];
  for (let startAt = 0; startAt < WORK_ITEM_COMMENTS_MAX + 1;) {
    const page = await rest('jira', 'GET', route`/rest/api/3/issue/${key}/comment?startAt=${startAt}&maxResults=100&orderBy=created`);
    if (!page.ok) return null;
    const got = page.json?.comments || [];
    comments.push(...got);
    startAt += got.length;
    if (!got.length || startAt >= (page.json?.total ?? 0)) break;
  }
  return { fields: issue.json.fields, comments, body: workItemBody({ key, fields: issue.json.fields, comments }) };
}

// A custodian's file, byte for byte, as the clerk (read:jira-work). redirect=false returns the bytes instead
// of a redirect to the media service. Throws, naming the file, so the caller sends nothing.
export async function fetchAttachment(c) {
  const res = await retry429(() => api.asUser().requestJira(route`/rest/api/3/attachment/content/${c.file.attachmentId}?redirect=false`));
  const bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  log('attach-file', { attachmentId: c.file.attachmentId, status: res.status, bytes: bytes?.length });
  if (!bytes) throw new Error(`Could not read the file ${c.title} from ${c.file.taskKey} (${res.status}). Nothing was sent. If it was deleted, change the decision, then send again.`);
  if (bytes.length > FILE_MAX_BYTES) throw new Error(`${c.title} is larger than its record says. Nothing was sent.`);
  return bytes;
}

// One email of a mailbox a custodian attached, read again as the clerk: { body, message }. Only that message is decoded.
// Throws when it isn't the email the clerk was shown (its SHA-256 is on the record). bytes: the mailbox, when already read.
export async function fetchEmail(c, bytes = null) {
  const raw = splitMbox(bytes || await fetchAttachment(c))[c.file.email.n];
  const message = raw && await parseMessage(raw, c.file.email.n);
  if (!message || message.sha256 !== c.file.email.sha256) throw new Error(`Could not read ${c.title} in ${c.file.filename}. Nothing was sent.`);
  return { body: mailBody(message), message };
}
// Every email of a mailbox (its file record, or any email record from it), as the clerk.
export const fetchMailbox = async c => readMailbox(await fetchAttachment(c));

// Why a released work item can't go out as decided (changedError), or null. What counts is what the file holds: the
// comments, the summary, the description and the list of attached files. A link or a status change moves Jira's updated
// time too (Confluence adds a link when a page names the work item, as Silcrow's log page does), so a newer time alone
// sends this to the change history; a history that can't be read, or doesn't reach back to the decision, stops the send.
const TEXT_FIELDS = ['summary', 'description', 'Attachment'];
async function workItemChanged(title, key, item, read) {
  const since = changedAt => changedError(title, { ...read, changedAt });
  const comment = item.comments.map(c => since(c.updated || c.created)).find(Boolean);
  if (comment || !since(item.fields.updated)) return comment || null;
  if (Number.isNaN(Date.parse(item.fields.updated ?? ''))) return since(null);
  const r = await rest('jira', 'GET', route`/rest/api/3/issue/${key}?fields=updated&expand=changelog`);
  const log = r.ok && r.json?.changelog, list = log?.histories;
  if (!Array.isArray(list) || (log.total > list.length && list.every(h => since(h.created)))) return since(null);
  return list.filter(h => (h.items || []).some(i => TEXT_FIELDS.includes(i.field))).map(h => since(h.created)).find(Boolean) || null;
}

// The released records as the files the send attaches, fetched as the clerk and built (redactions applied), not
// uploaded. The send uploads them; "Draft the whole response" only fingerprints them for the letter preview.
// Throws, so nothing goes out, when a page or work item isn't what the clerk decided on. A custodian's file needs no such
// check: it is fetched by attachment id, and Jira never changes an attachment in place. Whiteboards, databases and
// emails are handed over outside the app (byHand).
export async function releasedFiles(ledger, today) {
  const recs = releasedRecords(ledger);
  if (!recs.length) return [];
  const capped = sendCapError(ledger);
  if (capped) throw new Error(capped);
  const names = attachmentNames(ledger);
  const boxes = new Map(); // attachment id -> its bytes, so ten emails of one mailbox are one download
  const boxOf = c => { const id = c.file.attachmentId; if (!boxes.has(id)) boxes.set(id, fetchAttachment(c)); return boxes.get(id); };
  return Promise.all(recs.map(async record => {
    const c = record.candidate, read = { decidedAt: ledger.decidedAt?.[c.pageAri], seenAt: ledger.seen?.[c.pageAri]?.at };
    const stopIf = error => { if (error) throw new Error(error); };
    if (isEmail(c)) return { ...releasedEmail({ requestKey: ledger.requestKey, record, name: names[c.pageAri], exportedOn: today, body: (await fetchEmail(c, await boxOf(c))).body }), pageAri: c.pageAri };
    if (c.file) return { name: names[c.pageAri], content: await fetchAttachment(c), type: c.file.mimeType, redacted: 0, pageAri: c.pageAri };
    if (isWorkItem(c)) {
      const item = await fetchWorkItem(c.workItem.key);
      if (!item) throw new Error(`Could not read the work item ${c.workItem.key}. Nothing was sent. Fix or change the decision, then send again.`);
      stopIf(await workItemChanged(c.title, c.workItem.key, item, read));
      const file = releasedWorkItem({ requestKey: ledger.requestKey, record, name: names[c.pageAri], updated: item.fields.updated, exportedOn: today, body: item.body });
      log('attach-work-item', { key: c.workItem.key, comments: item.comments.length, redacted: file.redacted });
      return { ...file, pageAri: c.pageAri };
    }
    const pinned = chosenVersion(ledger, c.pageAri);
    const page = await fetchPageBody(c.pageId, pinned);
    if (!page) throw new Error(`Could not attach: ${c.title}. Nothing was sent. Fix or change the decision, then send again.`);
    // A page pinned to the version current at receipt is that version whatever was edited since.
    if (!pinned) stopIf(changedError(c.title, { ...read, changedAt: page.changedAt }));
    const file = releasedFile({ requestKey: ledger.requestKey, record, name: names[c.pageAri], version: page.version, exportedOn: today, bodyHtml: page.bodyHtml });
    log('attach-page', { pageId: c.pageId, format: page.format, version: page.version, redacted: file.redacted });
    return { ...file, pageAri: c.pageAri, version: page.version };
  }));
}

// check(files) runs on the built files before any upload, and throws to stop the send.
export async function uploadReleased(ledger, today, check = () => {}) {
  const files = await releasedFiles(ledger, today);
  check(files);
  if (!files.length) return { ids: [], redacted: {}, files: [] };
  return {
    ids: await uploadFiles(ledger.requestKey, files),
    redacted: Object.fromEntries(files.filter(f => f.redacted).map(f => [f.pageAri, f.redacted])),
    files: fileFingerprints(files),
  };
}

// Files on a work item, as the clerk (write:jira-work). Only the sample mailbox uses it.
export async function attachToWorkItem(key, files) {
  const boundary = `responsive${Date.now().toString(36)}`;
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}/attachments`, {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'X-Atlassian-Token': 'no-check' }, body: multipartBody(files, boundary),
  });
  log('attach-to-work-item', { key, status: res.status });
  if (!res.ok) throw new Error(`Could not attach ${files[0].name} to ${key} (${res.status}).`);
}

// Built files as temporary service desk files, which the requester can't see until attachUploaded. Returns their ids, in order.
// Sent in groups side by side: 15 files took 2.5 s in groups of 5 and about 6 s in one (Dec 21, 2026). One group that fails stops
// the send, and what the others uploaded stays unseen.
const UPLOAD_GROUP = 5;
export async function uploadFiles(requestKey, files) {
  const req = await rest('jira', 'GET', route`/rest/servicedeskapi/request/${requestKey}`);
  if (!req.ok) throw new Error(serviceDeskError(requestKey, req.status));
  const groups = Array.from({ length: Math.ceil(files.length / UPLOAD_GROUP) }, (_, i) => files.slice(i * UPLOAD_GROUP, (i + 1) * UPLOAD_GROUP));
  return (await Promise.all(groups.map(g => uploadGroup(req.json.serviceDeskId, g)))).flat();
}
async function uploadGroup(serviceDeskId, files) {
  const boundary = `responsive${Date.now().toString(36)}`;
  const res = await api.asUser().requestJira(route`/rest/servicedeskapi/servicedesk/${serviceDeskId}/attachTemporaryFile`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'X-Atlassian-Token': 'no-check', 'X-ExperimentalApi': 'opt-in' },
    body: multipartBody(files, boundary),
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  if (!res.ok) { log('rest-error', { path: 'attachTemporaryFile', status: res.status, body: json }); throw new Error(`Could not upload the released records (${res.status}). Nothing was sent.`); }
  return json.temporaryAttachments.map(t => t.temporaryAttachmentId);
}

export async function attachUploaded(issueKey, temporaryAttachmentIds, body) {
  if (!temporaryAttachmentIds.length) return { ok: true };
  return rest('jira', 'POST', route`/rest/servicedeskapi/request/${issueKey}/attachment`, {
    temporaryAttachmentIds, public: true, additionalComment: { body },
  });
}
