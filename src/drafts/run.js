// One step of the background drafting loop: the panel (and the Rovo action) call it until done, the way the search
// loop runs. Each call drafts a few records and saves each one under drafts:<issueKey> as it goes. It reads the ledger and never writes it. Pages are read as the clerk (fetchPageBody),
// one record per model call, so one record's text can't reach another record's draft.
import { kv, fetchPageBody, fetchWorkItem, fetchEmail } from '../forge.js';
import { pickModel, listModels, callModel } from './model.js';
import { buildDraftMessages } from './prompt.js';
import { draftsKey, PER_CALL, UNAVAILABLE, UNREADABLE, STALE, modelError, kindOf, pendingRecords, draftProgress, judgeReply, acceptPlan, recheckDraft, markStale, sharesWordsOf } from './store.js';
import { chosenVersion } from '../ledger/versions.js';
import { htmlToText, countMatches, cleanPhrases } from '../ledger/redact.js';
import { SUGGEST_GONE } from '../suggest/copy.js';
import { exemptionsFor } from '../ledger/exemptions.js';
import { jurisdictionOf, isKentucky } from '../clock/law.js';
// The request's own exemption catalog; Kentucky's prompt is unchanged (place null).
const catalog = ledger => exemptionsFor(jurisdictionOf(ledger));
const placeOf = ledger => (isKentucky(jurisdictionOf(ledger)) ? null : jurisdictionOf(ledger));
import { confidentBucket } from './bucket.js';
import { isQuota } from './loop.js';
import { viaLine } from '../mail/lines.js';

const FORGE = { kv, fetchPageBody, fetchWorkItem, fetchEmail, callModel, listModels, now: Date.now };

// The record as the draft sees it: { title, text, kind } at the chosen version, read as the clerk. Whiteboards,
// databases and files are drafted from their title and path only (text ''). null when the clerk can't read the page.
async function readRecord(ledger, ari, deps) {
  const c = ledger.records[ari].candidate, kind = kindOf(c);
  // A work item (card T1) is read as the clerk: its description and comments. One record per model call, as for pages.
  if (kind === 'work item') {
    const item = await deps.fetchWorkItem(c.workItem.key).catch(() => null);
    return item ? { title: c.title, text: item.body, kind } : null;
  }
  if (kind === 'email') {
    const mail = await deps.fetchEmail(c).catch(() => null);
    return mail ? { title: c.title, text: mail.body, kind } : null;
  }
  if (kind !== 'page') return { title: c.title, text: '', kind };
  const page = await deps.fetchPageBody(c.pageId, chosenVersion(ledger, ari)).catch(() => null);
  return page ? { title: c.title, text: htmlToText(page.bodyHtml), kind } : null;
}

// Why an email is listed, with the summary of the work item it or its thread names. null for any other record.
function emailVia(ledger, c) {
  const via = c.file?.email?.via;
  if (!via) return null;
  const key = via.key || via.of?.key;
  const about = key && Object.values(ledger.records).flatMap(r => r.candidate.paths || []).find(p => p.workItemKey === key)?.workItemSummary;
  return `${viaLine(via)}.${about ? ` ${key}: ${about}.` : ''}`;
}

// A model call cut short by its timeout or the budget: nothing is stored, so the record stays pending.
const TIMED_OUT = Symbol('timed out');

// One record's draft entry, TIMED_OUT, or { modelError } when the model call failed (a rate limit, the tenant's token
// limit): that isn't stored either, so the record stays pending and a later call tries it again. Every other failure
// (an unreadable page, a reply that fails a check) becomes a drop with its reason. Nothing here throws.
// withPath false is the eval's no-graph arm (Task 9): no path reaches the model, and the split counts only the title
// and the keyword hit.
async function draftOne(ledger, ari, model, deps, time, withPath = true) {
  const rec = ledger.records[ari], c = rec.candidate;
  const base = { version: chosenVersion(ledger, ari), at: new Date(deps.now()).toISOString() };
  const record = await readRecord(ledger, ari, deps);
  if (!record) return { dropped: UNREADABLE, ...base };
  const { text, kind } = record;
  // The panel's G1b split (src/retrieval/split.js), the same one the records list groups by.
  const sharesWords = sharesWordsOf(ledger, withPath ? rec : { ...rec, candidate: { ...c, paths: [] } });
  const messages = buildDraftMessages({ requestText: ledger.requestText || '', record: { title: c.title, text, kind }, paths: withPath ? c.paths || [] : null, sharesWords, exemptions: catalog(ledger), place: placeOf(ledger), via: emailVia(ledger, c) });
  // budgetMs is the hard stop: the call gets modelTimeoutMs, or what is left of the budget if that is less.
  const wait = Math.min(time.modelTimeoutMs, time.budgetMs - (deps.now() - time.t0));
  if (wait <= 0) return TIMED_OUT;
  let reply, timer;
  try {
    reply = await Promise.race([deps.callModel(model, messages), new Promise(r => { timer = setTimeout(() => r(TIMED_OUT), wait); })]);
  } catch (e) {
    return { modelError: modelError(e) };
  } finally {
    clearTimeout(timer);
  }
  if (reply === TIMED_OUT) return TIMED_OUT;
  const usage = { input_tokens: reply.usage?.input_tokens ?? null, output_tokens: reply.usage?.output_tokens ?? null };
  return { ...judgeReply(reply.text, { title: c.title, text, kind }, catalog(ledger)), ...base, usage };
}

// Read what is stored now, change it, write it back. Every write goes through here and touches only its own part,
// so a stale mark, a redraft or another loop's record written meanwhile is never overwritten by an older copy.
async function update(deps, key, change) {
  const cur = await deps.kv.get(key);
  const next = change(cur);
  if (next !== cur) await deps.kv.set(key, next);
  return next;
}

// Each call drafts at most PER_CALL records. It starts no new record once budgetMs - reserveMs has passed, and a
// model call never runs past budgetMs (nor past modelTimeoutMs), so the resolver keeps its 25 s with room for the view.
// cls and withPath are for the eval (draftBenchmark in src/index.js); the panel and Rovo use the defaults.
export async function draftStep({ issueKey, restart = false, redraft = null, budgetMs = 18000, reserveMs = 8000, modelTimeoutMs = 7000, cls = 'haiku', withPath = true }, deps = FORGE) {
  const t0 = deps.now(), time = { t0, budgetMs, modelTimeoutMs };
  const ledger = await deps.kv.get(`ledger:${issueKey}`);
  if (!ledger) return { done: true, progress: { drafted: 0, total: 0 } };
  const key = draftsKey(issueKey);
  let drafts = (!restart && await deps.kv.get(key)) || { byAri: {} };
  let header = null;
  if (!drafts.model && !drafts.unavailable) {
    // One model for every draft of one request. A site with no active haiku says so once. A list that fails is
    // not kept: nothing is saved, and the next call asks again.
    // A site without Forge LLMs may fail the list rather than list nothing: the panel shows the same plain line.
    let models;
    try { models = (await deps.listModels())?.models || []; }
    catch (e) {
      const failed = modelError(e);
      if (isQuota(failed)) return { done: false, progress: draftProgress(ledger, drafts), modelError: failed };
      return { done: true, progress: draftProgress(ledger, drafts), unavailable: UNAVAILABLE };
    }
    const model = pickModel(models, cls);
    header = model ? { model } : { unavailable: UNAVAILABLE };
  }
  if (restart) {
    drafts = { ...header, byAri: {} }; // a new drafts object replaces the old one whole
    await deps.kv.set(key, drafts);
  } else if (header || redraft) {
    drafts = await update(deps, key, cur => {
      const c = cur || { byAri: {} };
      const byAri = { ...c.byAri };
      if (redraft) delete byAri[redraft];
      return { ...c, ...(c.model || c.unavailable ? {} : header), byAri };
    });
  }
  const model = drafts.model;
  const todo = drafts.unavailable || ledger.responded || ledger.sending ? [] : pendingRecords(ledger, drafts);
  let n = 0, tried = 0, failed = null;
  for (const ari of todo) {
    if (tried >= PER_CALL || deps.now() - t0 >= budgetMs - reserveMs) break;
    const entry = await draftOne(ledger, ari, model, deps, time, withPath);
    if (entry === TIMED_OUT) break; // stays pending: the next call tries it again
    tried++;
    if (entry.modelError) { // stays pending too; the others go on, unless the hour's quota is used up
      failed = entry.modelError;
      if (isQuota(failed)) break;
      continue;
    }
    n++;
    // Only this record's entry is written. A drafts object restarted with another model meanwhile is left alone.
    drafts = await update(deps, key, cur => (cur && cur.model !== model ? cur : { ...(cur || { model }), byAri: { ...(cur?.byAri || {}), [ari]: entry } }));
  }
  return { done: n === todo.length, progress: draftProgress(ledger, drafts), ...(failed ? { modelError: failed } : {}) };
}

// Before a draft is accepted: the accept rules first (src/drafts/store.js, acceptPlan), then the record is read again
// as the clerk at the chosen version and the stored draft checked against it. A draft that no longer checks is
// marked stale and not accepted. A record the clerk can't read now isn't accepted either, and isn't marked.
// Returns { ok: true, drafts } (the stored drafts it checked, so the caller needn't read them again) or { error }.
// phrases (card T4): the suggested phrases the clerk ticked. Each must still be found in the record just read, or
// nothing is accepted; the answer names no phrase.
export async function recheckForAccept({ issueKey, pageAri, phrases = [] }, deps = FORGE) {
  const [ledger, drafts] = await Promise.all([deps.kv.get(`ledger:${issueKey}`), deps.kv.get(draftsKey(issueKey))]);
  if (!ledger) return { error: 'Start the search first.' };
  const plan = acceptPlan(ledger, drafts, pageAri);
  if (plan.error) return { error: plan.error };
  const record = await readRecord(ledger, pageAri, deps);
  if (!record) return { error: UNREADABLE };
  const checked = drafts.byAri[pageAri];
  const c = recheckDraft(checked.draft, record, catalog(ledger));
  if (c.ok && countMatches(record.text, cleanPhrases(phrases)).some(n => n === 0)) return { error: SUGGEST_GONE };
  if (c.ok) return { ok: true, drafts };
  // Marked on what is stored now, and only if the entry is still the draft that was checked (not a newer one).
  await update(deps, draftsKey(issueKey), cur => (cur?.byAri?.[pageAri]?.at === checked.at ? markStale(cur, pageAri, c.why) : cur));
  return { error: STALE };
}

// Bulk accept: every record in the confident bucket (src/drafts/bucket.js) is re-read and re-checked, the same check
// as one Agree (recheckForAccept: a failed quote marks the draft stale), `concurrency` at a time. No re-check starts
// once budgetMs has passed; records not re-checked are skipped, not marked. Returns the records that passed and how
// many were skipped (changed, unreadable, or out of time), for the panel to say.
export async function recheckConfident({ issueKey, budgetMs = 15000, concurrency = 4 }, deps = FORGE) {
  const t0 = deps.now();
  const [ledger, drafts] = await Promise.all([deps.kv.get(`ledger:${issueKey}`), deps.kv.get(draftsKey(issueKey))]);
  if (!ledger) return { aris: [], skipped: 0 };
  const bucket = confidentBucket(ledger, drafts), aris = [];
  let next = 0;
  const worker = async () => {
    while (next < bucket.length && deps.now() - t0 < budgetMs) {
      const pageAri = bucket[next++];
      if ((await recheckForAccept({ issueKey, pageAri }, deps)).ok) aris.push(pageAri);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, bucket.length) }, worker));
  return { aris, skipped: bucket.length - aris.length };
}
