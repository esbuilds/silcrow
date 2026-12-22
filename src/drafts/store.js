// Drafts kept apart from the ledger, under KV drafts:<issueKey>, the way suggestions are: a draft can never
// overwrite or pass for a decision. Pure: no Forge, no KV. src/drafts/run.js does the reading and the model calls.
//
// drafts = { model, unavailable?, byAri: { [pageAri]: { draft?, dropped?, version, at, usage?, stale?, why? } } }
// version is the chosen version the draft was made from (chosenVersion, null for the latest), so a draft made
// before the clerk picked another version is stale. stale: true (with why) marks a draft whose quote no longer
// checks against the record as it is now, found when the clerk tried to accept it (src/drafts/run.js). A hand decision always wins: records with a relevance
// decision are never drafted, and a draft can't be accepted over one.
import { parseDraft, checkDraft, reasonForRecord } from './check.js';
import { chosenVersion } from '../ledger/versions.js';
import { containsPhrase, cleanPhrases } from '../ledger/redact.js';
import { SUGGEST_EXEMPTION } from '../suggest/copy.js';
import { setRelevance, setDisclosure } from '../ledger/state.js';
import { rankOrder } from '../retrieval/rank.js';
import { splitByWords } from '../retrieval/split.js';

export const draftsKey = k => `drafts:${k}`;
export const PER_CALL = 3;
export const UNAVAILABLE = "Drafts aren't available on this site.";
export const UNREADABLE = "Couldn't open this record as you.";
export const STALE = 'The record changed since this draft. Draft it again.';
// @forge/llm puts the HTTP status and the error code (FORGE_LLMS_USAGE_QUOTA_EXCEEDED) beside the message, not in it, and
// src/drafts/loop.js reads them from this text.
export const modelError = e => `The model didn't answer: ${[e?.status, e?.code, String(e?.message || e || 'no message').split('\n')[0].trim()].filter(Boolean).join(' ').slice(0, 200)}`;

// The panel's G1b split (src/retrieval/split.js) for one record of a ledger: does its title, keyword flag or a path's
// work item summary share a word with the request and keyword phrase? The draft step and the confident bucket both use it.
export const sharesWordsOf = (ledger, rec) =>
  splitByWords(ledger.requestText, ledger.scope?.keywordPhrase, [{ title: rec.candidate.title, keyword: !!rec.keyword, paths: rec.candidate.paths || [] }]).shares.length > 0;

// 'page', 'work item', 'email', 'whiteboard', 'database' or 'file'.
export const kindOf = c => (c.workItem ? 'work item' : c.file?.email ? 'email' : c.file ? 'file' : c.form || 'page');
// A page, a work item (card T1: its description and comments) and an email from a custodian's mailbox have text the draft reads and quotes from.
export const hasText = kind => kind === 'page' || kind === 'work item' || kind === 'email';

const entryOf = (drafts, ari) => drafts?.byAri?.[ari] ?? null;
const current = (ledger, ari, e) => !!e && e.version === chosenVersion(ledger, ari);
const fresh = (ledger, ari, e) => current(ledger, ari, e) && !e.stale;
const undecided = ledger => Object.keys(ledger.records).filter(a => !ledger.records[a].relevance);

// Undecided records with no draft or drop at the version the clerk chose, in the panel's display order, so the
// records at the top of the list are drafted first.
export function pendingRecords(ledger, drafts) {
  const todo = new Set(undecided(ledger).filter(a => !current(ledger, a, entryOf(drafts, a))));
  const order = rankOrder(ledger.requestText || '', Object.entries(ledger.records).map(([id, r]) =>
    ({ id, title: r.candidate.title, keyword: !!r.keyword, paths: r.candidate.paths })));
  return order.filter(a => todo.has(a));
}

// Records whose draft was made from another version than the one now chosen, or was marked stale on accept.
export const staleDrafts = (ledger, drafts) =>
  Object.keys(ledger.records).filter(a => entryOf(drafts, a)?.draft && !fresh(ledger, a, entryOf(drafts, a)));

// "Drafting 7 of 12": undecided records with a current draft or drop, out of all undecided records.
export function draftProgress(ledger, drafts) {
  const open = undecided(ledger);
  return { drafted: open.filter(a => current(ledger, a, entryOf(drafts, a))).length, total: open.length };
}

// The model's reply as a draft, or why it was dropped, in words the panel shows as is. A whiteboard, database
// or file is drafted from its title only (text ''), so its quote must be the whole title.
const said = why => (why === 'quote not found in the record' ? "No draft: the model's quote wasn't found in the record. Decide by hand." : `No draft: ${why}. Decide by hand.`);

// checkDraft, plus the rule for records drafted from their title alone. { ok, draft } or { ok: false, why }.
function checkFor(value, { title, text, kind }, exemptions) {
  const checked = checkDraft(value, { title, text: hasText(kind) ? text : '' }, exemptions);
  if (!checked.ok) return { ok: false, why: said(checked.why) };
  const q = checked.draft.quote;
  if (!hasText(kind) && !(containsPhrase(title, q) && containsPhrase(q, title))) return { ok: false, why: said(`a ${kind} is drafted from its title, and the quote is not the whole title`) };
  return checked;
}

export function judgeReply(raw, record, exemptions) {
  const parsed = parseDraft(raw);
  if (!parsed.ok) return { dropped: said(parsed.why) };
  const c = checkFor(parsed.value, record, exemptions);
  return c.ok ? { draft: c.draft } : { dropped: c.why };
}

// A stored draft checked again against the record as it reads now ({ title, text, kind }, text '' for non-pages),
// before it is accepted: a page edited since the draft, while the clerk keeps the latest version, can lose the quote.
export function recheckDraft(draft, record, exemptions) {
  const c = checkFor(draft, record, exemptions);
  return c.ok ? { ok: true } : { ok: false, why: c.why };
}

export const markStale = (drafts, pageAri, why) =>
  ({ ...drafts, byAri: { ...drafts.byAri, [pageAri]: { ...drafts.byAri[pageAri], stale: true, why } } });

// What accepting one draft would write, or why it can't be accepted. drafted = { model, at }: the model and the
// time the draft was made. redact (card T4): { redactions, explanation }, the suggested phrases the clerk ticked and how
// the exemption applies. They ride only on a draft that releases, and the release then carries them under KRS
// 61.878(1)(a), the one exemption suggestions are made for. With no phrase the plan is what it always was.
export const REDACT_NEEDS_RELEASE = 'Ticked phrases go only with a draft that releases the record. Decide this one by hand.';
// Dec 10 race: Agree on a release draft sent a phone number the suggestions had found. redact.suggested: how many
// phrases are kept as suggestions for this record. With some suggested and none ticked, a release needs the clerk's
// redact.unredacted (the panel's "Release without redacting").
export const UNREDACTED_CONFIRM = 'Phrases were suggested for redaction in this record. Tick the ones to take out, or press Release without redacting.';
export function acceptPlan(ledger, drafts, pageAri, redact = null) {
  const rec = ledger.records?.[pageAri];
  if (!rec) return { error: 'Unknown record.' };
  if (rec.relevance) return { error: 'This record already has a decision. A draft never replaces it.' };
  const e = entryOf(drafts, pageAri);
  if (!e) return { error: 'This record has no draft yet.' };
  if (e.dropped || !e.draft) return { error: "This record's draft was dropped. Decide by hand." };
  if (!fresh(ledger, pageAri, e)) return { error: STALE };
  const d = e.draft;
  const reason = reasonForRecord(d.reason);
  if (!reason) return { error: "This draft's reason only speaks to the clerk. Decide by hand." };
  const plan = { relevance: { responsive: d.responsive, reason } };
  const phrases = cleanPhrases(redact?.redactions || []);
  if (phrases.length && !(d.responsive && d.release && !rec.candidate.form)) return { error: REDACT_NEEDS_RELEASE };
  if (!phrases.length && d.responsive && d.release && !rec.candidate.form && (redact?.suggested || 0) > 0 && !redact?.unredacted) return { error: UNREDACTED_CONFIRM };
  // A whiteboard or database can't be attached, so releasing one means the clerk hands it over outside the app.
  if (d.responsive) plan.disclosure = !d.release ? { release: false, exemptionId: d.exemptionId, explanation: d.explanation }
    : rec.candidate.form ? { release: true, byHand: true }
      : phrases.length ? { release: true, redactions: phrases, exemptionId: SUGGEST_EXEMPTION, explanation: String(redact.explanation ?? '') } : { release: true };
  return { ...plan, drafted: { model: drafts.model, at: e.at } };
}

// Accepting writes through the clerk's own setRelevance and setDisclosure, so every check on a hand decision
// applies (a whiteboard can't be released as an attachment, say), and either both decisions land or neither does.
export function acceptDraft(ledger, drafts, pageAri, redact = null) {
  const p = acceptPlan(ledger, drafts, pageAri, redact);
  if (p.error) throw new Error(p.error);
  const l = setRelevance(ledger, pageAri, p.relevance.responsive, p.relevance.reason, p.drafted);
  if (!p.disclosure) return l;
  const { release, exemptionId, explanation, redactions = [], byHand = false } = p.disclosure;
  return setDisclosure(l, pageAri, release, exemptionId, explanation, redactions, byHand, p.drafted);
}

// The whole response: a copy of the ledger with every acceptable draft applied through acceptDraft, so a stale,
// dropped, missing or other-version draft, and any hand decision, are left as they are. Never saved: it feeds the
// letter preview only. The clerk's own decisions are still the only ones that count (canRespond).
export function applyDrafts(ledger, drafts) {
  return undecided(ledger).reduce((l, a) => {
    if (acceptPlan(l, drafts, a).error) return l;
    try { return acceptDraft(l, drafts, a); } catch { return l; }
  }, ledger);
}

// Undecided records whose acceptable draft withholds. Each is opened and agreed on its own.
export const draftedWithholds = (ledger, drafts) =>
  undecided(ledger).filter(a => { const p = acceptPlan(ledger, drafts, a); return !p.error && p.disclosure?.release === false; });

// What the clerk still has to do, from the ledger and drafts as they are now: every record with no decision, split
// into drafted withholdings to open (w), other acceptable drafts to agree (a), and records with no usable draft (x:
// none, dropped, stale or drafted from another version).
export function needCounts(ledger, drafts) {
  const c = { w: 0, a: 0, x: 0 };
  for (const ari of undecided(ledger)) {
    const p = acceptPlan(ledger, drafts, ari);
    if (p.error) c.x++; else if (p.disclosure?.release === false) c.w++; else c.a++;
  }
  return c;
}
