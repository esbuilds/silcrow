// Suggested redactions (card T4): one record, read as the clerk, one model call, the reply checked by code.
// The suggested phrases are personal details. They go back to the clerk's panel in the resolver's answer, and they are
// kept in KV under suggest:<issueKey> so that opening the panel again makes no model call (a judge's site has 500,000
// Forge LLMs tokens per model). That is the same store, on the same site, where the ledger already keeps the phrases a
// clerk types. Nothing here logs. The caller may log the counts this returns, never a phrase. The kept list is
// deleted when the response is sent (src/index.js, respond).
import { kv, fetchPageBody, fetchWorkItem, fetchEmail } from '../forge.js';
import { pickModel, listModels, callModel } from '../drafts/model.js';
import { draftsKey, kindOf, hasText, modelError } from '../drafts/store.js';
import { chosenVersion } from '../ledger/versions.js';
import { htmlToText, countMatches } from '../ledger/redact.js';
import { buildSuggestMessages, SUGGEST_TEXT_LIMIT, SUGGEST_PROMPT_VERSION } from './prompt.js';
import { checkSuggestions } from './check.js';
import { patternSuggestions } from './patterns.js';
import { SUGGEST_UNAVAILABLE, SUGGEST_FAILED, SUGGEST_REFUSED, SUGGEST_QUOTA, SUGGEST_UNREADABLE, SUGGEST_AUTO_MAX } from './copy.js';
import { isRefusal, isQuota } from '../drafts/loop.js';

const FORGE = { kv, fetchPageBody, fetchWorkItem, fetchEmail, callModel, listModels };

// suggest:<issueKey> = { byAri: { [pageAri]: { version, prompt, suggestions: [{ phrase, kind }], cut } } }
// version: for a page, "page:<number>" of the version that was read; for a work item, "item:<its updated time>", which
// moves with every edit and every new comment. A list is used again only for the same version and the same prompt.
export const suggestKey = issueKey => `suggest:${issueKey}`;

// On send: the kept lists go (personal details with no use after it). The same key holds a seeded sample's prefill
// (src/setup/plan.js: custodians, dates, phrase), which the answer key and the setup tracker still read, so that stays.
export async function dropKept(issueKey, store = kv) {
  const { byAri, ...prefill } = (await store.get(suggestKey(issueKey))) || {};
  if (!byAri) return;
  if (Object.keys(prefill).length) await store.set(suggestKey(issueKey), prefill);
  else await store.delete(suggestKey(issueKey));
}

// The record as a release would send it: { title, text, kind, version }, or null when the clerk can't read it.
async function readText(ledger, ari, deps) {
  const c = ledger.records[ari].candidate, kind = kindOf(c);
  if (kind === 'work item') {
    const item = await deps.fetchWorkItem(c.workItem.key).catch(() => null);
    return item ? { title: c.title, text: item.body, kind, version: `item:${item.fields?.updated ?? ''}` } : null;
  }
  if (kind === 'email') { // an attachment never changes, so its hash is its version
    const mail = await deps.fetchEmail(c).catch(() => null);
    return mail ? { title: c.title, text: mail.body, kind, version: `email:${c.file.email.sha256}` } : null;
  }
  const page = await deps.fetchPageBody(c.pageId, chosenVersion(ledger, ari)).catch(() => null);
  return page ? { title: c.title, text: htmlToText(page.bodyHtml), kind, version: `page:${page.version ?? ''}` } : null;
}

// A kept list counted again on the text just read: a phrase is shown only while code still finds it there.
const recount = (list, { title, text }) => list.map(s => ({ ...s, count: countMatches(text, [s.phrase])[0] }))
  .filter(s => s.count > 0 && countMatches(title, [s.phrase])[0] === 0);
// The kept list for the record just read, or null when it was made from another version or another prompt.
const fromKept = (kept, record) => (kept && kept.version === record.version && kept.prompt === SUGGEST_PROMPT_VERSION
  ? recount(kept.suggestions || [], record) : null);

// Returns { suggestions: [{ phrase, kind, count, pattern? }], cut, stats, note? } or { error }. pattern: found by code
// (src/suggest/patterns.js), never kept in KV. note: why the model gave no list, when code found something. stats = { kept, dropped, cached } is the
// only part fit for a log. A model error's message is not passed on: it could repeat what the model was sent.
export async function suggestFor({ issueKey, pageAri, modelTimeoutMs = 15000 }, deps = FORGE) {
  const ledger = await deps.kv.get(`ledger:${issueKey}`);
  const rec = ledger?.records?.[pageAri];
  if (!rec) return { error: 'Unknown record.' };
  if (ledger.responded || ledger.sending) return { error: 'The response is already sent.' };
  if (!hasText(kindOf(rec.candidate))) return { error: 'This kind of record has no text the app can read.' };
  const record = await readText(ledger, pageAri, deps);
  if (!record) return { error: SUGGEST_UNREADABLE };
  const cut = record.text.length > SUGGEST_TEXT_LIMIT;
  // What code finds joins the model's list, and stands alone, with the reason, when the model gives none.
  const without = error => { const found = patternSuggestions(record); return found.length ? { suggestions: found, note: error, cut: false, stats: { kept: 0, dropped: 0, cached: false, patterns: found.length } } : { error }; };
  // Asked before, for this version of the record: no model call.
  const suggestions = fromKept((await deps.kv.get(suggestKey(issueKey)))?.byAri?.[pageAri], record);
  if (suggestions) return { suggestions: [...suggestions, ...patternSuggestions(record, suggestions)], cut, stats: { kept: suggestions.length, dropped: 0, cached: true } };
  // The model the drafts of this request use, so one request talks to one model; else the cheapest active haiku.
  let model = (await deps.kv.get(draftsKey(issueKey)))?.model;
  if (!model) {
    try { model = pickModel((await deps.listModels())?.models || [], 'haiku'); } catch (e) { if (isQuota(modelError(e))) return without(SUGGEST_QUOTA); }
    if (!model) return without(SUGGEST_UNAVAILABLE);
  }
  let reply, timer;
  try {
    reply = await Promise.race([deps.callModel(model, buildSuggestMessages({ record })), new Promise(r => { timer = setTimeout(() => r(null), modelTimeoutMs); })]);
  } catch (e) {
    // Only whether it was a refusal leaves here, never the message.
    const failed = modelError(e);
    if (isQuota(failed)) return without(SUGGEST_QUOTA);
    if (isRefusal(failed)) return without(SUGGEST_REFUSED);
    reply = null;
  } finally {
    clearTimeout(timer);
  }
  const checked = reply ? checkSuggestions(reply.text, record) : { ok: false };
  if (!checked.ok) return without(SUGGEST_FAILED); // not kept: the next open asks again
  // Read what is stored now and change only this record's entry, so another row's list written meanwhile stays.
  const cur = (await deps.kv.get(suggestKey(issueKey))) || { byAri: {} };
  await deps.kv.set(suggestKey(issueKey), { ...cur, byAri: { ...cur.byAri,
    [pageAri]: { version: record.version, prompt: SUGGEST_PROMPT_VERSION, suggestions: checked.suggestions.map(({ phrase, kind }) => ({ phrase, kind })), cut } } });
  return { suggestions: [...checked.suggestions, ...patternSuggestions(record, checked.suggestions)], cut, stats: { kept: checked.suggestions.length, dropped: checked.dropped, cached: false } };
}

// The panel's open: the kept lists of several rows in one call. One read of the ledger, one of suggest:<issueKey>,
// and never a model call. Each record with a kept list is still read as the clerk, so the version is the one there now
// and every phrase is counted again. Returns { byAri: { [pageAri]: { suggestions, cut } }, stats: { asked, kept } }. A
// row with no list for its current version is left out, and the panel asks suggestFor for it alone.
export async function keptFor({ issueKey, pageAris }, deps = FORGE) {
  const aris = [...new Set(Array.isArray(pageAris) ? pageAris : [])].slice(0, SUGGEST_AUTO_MAX);
  const [ledger, stored] = await Promise.all([deps.kv.get(`ledger:${issueKey}`), deps.kv.get(suggestKey(issueKey))]);
  const open = ledger?.records && !ledger.responded && !ledger.sending;
  const rows = await Promise.all(aris.map(async ari => {
    const kept = stored?.byAri?.[ari], rec = ledger?.records?.[ari];
    if (!open || !kept || !rec || !hasText(kindOf(rec.candidate))) return null;
    const record = await readText(ledger, ari, deps);
    const suggestions = record && fromKept(kept, record);
    return suggestions ? [ari, { suggestions: [...suggestions, ...patternSuggestions(record, suggestions)], cut: record.text.length > SUGGEST_TEXT_LIMIT }] : null;
  }));
  const byAri = Object.fromEntries(rows.filter(Boolean));
  return { byAri, stats: { asked: aris.length, kept: Object.keys(byAri).length } };
}
