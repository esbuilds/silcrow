// The search ledger for one request: runs, candidate records, and the clerk's decisions.
// Relevance (is it responsive?) and disclosure (release or withhold?) are separate decisions.
// Every function returns a new ledger; nothing is decided automatically.
import { createHash } from 'node:crypto';
import { exemptionsFor } from './exemptions.js';
import { jurisdictionOf, lawOf } from '../clock/law.js';
import { cleanPhrases, containsPhrase } from './redact.js';
import { readable } from './phrases.js';
import { collectionReasons } from './collect.js';
import { FILE_MAX_BYTES, FILE_NO_REDACT, fileOverCap, mb, graphFailedCount, failedSearchReason } from './copy.js';

const clone = x => structuredClone(x);
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
// Decisions are frozen once Send has started (sending) or finished (responded): the letter carries their hash.
const open = ledger => need(!ledger.responded && !ledger.sending, 'A response was already sent.');

// Clerk time (eval/timing/PROTOCOL.md). firstListed: when the first search put records on the list. decidedAt: per
// record, when its relevance or disclosure decision was last set, by hand or drafted. Both are top-level fields, so
// ledgerHash (which reads only requestKey, received, scope, records, delay) never sees them.
const now = () => new Date().toISOString();
// Stamped only when this merge lists the first records (prev had none), so a ledger whose records were listed before
// the field existed never gets a late firstListed, and its clock line stays hidden.
const listed = (prev, l) => { if (!l.firstListed && !Object.keys(prev.records).length && Object.keys(l.records).length) l.firstListed = now(); return l; };
// A new decision also takes down the places Send last stopped on (src/ledger/phrasestop.js).
const stamp = (l, pageAri) => { delete l.phraseStop; l.decidedAt = { ...l.decidedAt, [pageAri]: now() }; return l; };

// The scope form's checks. A keyword phrase alone is enough to start: the keyword search can then
// suggest who worked on the records (src/retrieval/people.js). The graph search still needs a custodian.
export function scopeError(received, scope) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(received || '')) return 'Received date must be a date.';
  if (!scope?.custodians?.length && !scope?.keywordPhrase?.trim()) return 'Pick at least one custodian, or enter the requester\'s phrase so a keyword search can suggest who worked on the records.';
  if (!(scope.from <= scope.to)) return 'The date range is empty.';
  return null;
}

export function newLedger({ requestKey, received, scope }) {
  return { requestKey, received, scope, runs: [], records: {}, delay: null, collectionTasks: [] };
}

export function mergeRun(ledger, run, candidates) {
  const l = clone(ledger);
  l.runs.push(run);
  const found = new Set(candidates.map(c => c.pageAri));
  for (const rec of Object.values(l.records)) rec.stillFound = found.has(rec.candidate.pageAri) || !!rec.keyword || !!rec.candidate.file;
  for (const c of candidates) {
    if (l.records[c.pageAri]) l.records[c.pageAri].candidate = c;
    else l.records[c.pageAri] = { candidate: c, relevance: null, disclosure: null, stillFound: true };
  }
  return listed(ledger, l);
}

// Keyword-search hits join the same record set (the clerk decides them too). `keyword` marks the
// method; graph paths stay in candidate.paths, so the side-by-side comparison survives.
export function mergeKeywordHits(ledger, hits) {
  const l = clone(ledger);
  const found = new Set(hits.map(h => h.pageAri));
  for (const rec of Object.values(l.records)) {
    rec.keyword = found.has(rec.candidate.pageAri);
    delete rec.direct;
    if (!rec.candidate.paths.length && !rec.candidate.file) rec.stillFound = rec.keyword;
  }
  for (const { direct, ...h } of hits) {
    if (!l.records[h.pageAri]) l.records[h.pageAri] = { candidate: { ...h, paths: [] }, keyword: true, relevance: null, disclosure: null, stillFound: true };
    // direct: a page read by Silcrow because Confluence's search didn't list it yet (src/ledger/searchindex.js). No key otherwise.
    if (direct) l.records[h.pageAri].direct = true;
  }
  return listed(ledger, l);
}

// drafted: { model, at } when the clerk accepted a model's draft (src/drafts/store.js, acceptDraft). It is stored on
// the decision, so the hash covers it and the search record says so. A decision without it has no drafted key at all.
// carried: { from, sentAt, version } when the clerk agreed with a decision sent on an earlier request
// (src/ledger/decided.js). Stored the same way; a decision without it has no carried key.
const provenance = (drafted, carried = null) => ({
  ...(drafted ? { drafted: { model: String(drafted.model), at: String(drafted.at) } } : {}),
  ...(carried ? { carried: { from: String(carried.from), sentAt: String(carried.sentAt), version: Number(carried.version) } } : {}),
});

export function setRelevance(ledger, pageAri, responsive, reason, drafted = null, carried = null) {
  open(ledger);
  need(ledger.records[pageAri], `Unknown record ${pageAri}`);
  need(typeof reason === 'string' && reason.trim(), 'A relevance decision needs a reason.');
  const l = clone(ledger);
  const rec = l.records[pageAri];
  rec.relevance = { responsive: !!responsive, reason: reason.trim(), ...provenance(drafted, carried) };
  if (!responsive) rec.disclosure = null;
  return stamp(l, pageAri);
}

// "Mark the rest not responsive": every record without a relevance decision gets the one reason the clerk
// typed. Records already decided keep their decisions. Each record still shows on the log page with it.
export function markRestNotResponsive(ledger, reason) {
  open(ledger);
  need(typeof reason === 'string' && reason.trim(), 'A relevance decision needs a reason.');
  const rest = Object.keys(ledger.records).filter(a => !ledger.records[a].relevance);
  need(rest.length, 'Every record already has a relevance decision.');
  return rest.reduce((l, a) => setRelevance(l, a, false, reason), ledger);
}

// "Mark N selected not responsive": one reason for the records the clerk ticked, any subset. Each must be on the
// search record and still undecided, or the whole call refuses, so a stale selection never overwrites a decision.
export function markSelectedNotResponsive(ledger, pageAris, reason) {
  open(ledger);
  need(typeof reason === 'string' && reason.trim(), 'A relevance decision needs a reason.');
  const picked = [...new Set(Array.isArray(pageAris) ? pageAris : [])];
  need(picked.length, 'Select at least one record.');
  need(picked.every(a => ledger.records[a]), 'A selected record is not on this search record.');
  need(picked.every(a => !ledger.records[a].relevance), 'A selected record already has a relevance decision. Clear the selection and select again.');
  return picked.reduce((l, a) => setRelevance(l, a, false, reason), ledger);
}

// KRS 61.880(1): a denial must state "the specific exception authorizing the withholding of the
// record and a brief explanation of how the exception applies to the record withheld."
//
// A release may carry phrases to redact (KRS 61.878(4)). Redacting is a denial in part, so it needs the
// same exemption and explanation as withholding. The phrases are stored on the ledger and go nowhere
// else: the explanation and the record's title are both printed in the letter, so neither may hold one.
// A whiteboard or database (candidate.form) can't be attached: the clerk withholds it, or hands it over outside the
// app and records that with byHand ({ release: true, byHand: true }), which the send never attaches (letter.js).
export function setDisclosure(ledger, pageAri, release, exemptionId, explanation, redactions, byHand = false, drafted = null, carried = null) {
  open(ledger);
  const rec = ledger.records[pageAri];
  need(rec, `Unknown record ${pageAri}`);
  need(rec.relevance?.responsive === true, 'Only a record marked responsive can be released or withheld.');
  need(!byHand || rec.candidate.form, 'Only a whiteboard, database or email is provided by hand.');
  need(!rec.candidate.form || !release || byHand, `${rec.candidate.form === 'message' ? 'Emails' : 'Whiteboards and databases'} can't be attached. Provide it by hand or withhold it.`);
  if (byHand) {
    need(!cleanPhrases(redactions).length, `${rec.candidate.form === 'message' ? 'Emails' : 'Whiteboards and databases'} can't be redacted here. Provide it by hand or withhold it.`);
    const l = clone(ledger);
    l.records[pageAri].disclosure = { release: true, byHand: true, ...provenance(drafted) };
    return stamp(l, pageAri);
  }
  const phrases = cleanPhrases(redactions);
  // On a withheld record, only a phrase its title holds: the letter then leaves the title out (hideTitles in phrases.js).
  const title = rec.candidate.title;
  need(release || phrases.every(p => readable(title, p)), 'Phrases to redact apply only to a released record.');
  need(!rec.candidate.file || rec.candidate.file.email || !phrases.length, FILE_NO_REDACT); // an email goes out as text, so it can be redacted
  need(!release || !fileOverCap(rec.candidate), `${rec.candidate.title} is over ${mb(FILE_MAX_BYTES)}, too large to send from here. Withhold it, or hand it over outside the app.`);
  const denial = !release || phrases.length > 0, what = release ? 'Redacting' : 'Withholding';
  // The exemption comes from the request's own law (Kentucky: KRS 61.878; federal: 5 U.S.C. 552(b)).
  const L = lawOf(ledger);
  need(!denial || exemptionsFor(jurisdictionOf(ledger)).some(e => e.id === exemptionId), `${what} needs an exemption from ${L.exemptionTable}.`);
  need(!denial || (typeof explanation === 'string' && explanation.trim()), `${what} needs a brief explanation of how the exemption applies (${L.explainCite}).`);
  need(!phrases.some(p => containsPhrase(explanation, p)), 'The explanation repeats a phrase marked for redaction, and the explanation is printed in the letter. Describe the material without quoting it.');
  need(!release || !phrases.some(p => readable(title, p)), 'The title of this record contains a phrase marked for redaction, and the title is printed in the letter and the file name. Withhold the record and leave its title out instead.');
  const l = clone(ledger);
  l.records[pageAri].disclosure = { ...(!release ? { release: false, exemptionId, explanation: explanation.trim(), ...(phrases.length ? { titlePhrases: phrases } : {}) }
    : phrases.length ? { release: true, redactions: phrases, exemptionId, explanation: explanation.trim() }
      : { release: true }), ...provenance(drafted, carried) };
  return stamp(l, pageAri);
}

export function clearDisclosure(ledger, pageAri) {
  open(ledger);
  need(ledger.records[pageAri], `Unknown record ${pageAri}`);
  const l = clone(ledger);
  l.records[pageAri].disclosure = null;
  return l;
}

// Once a send has started (sending) or finished (responded), the search record is sealed: a new search, a scope edit,
// a keyword search or a suggestion would change the hash the letter carries and "Check the record" would report tampering.
// Every resolver that writes the ledger checks this first and returns the message as a plain error.
export const SEALED_LINE = 'The response was already sent, so the search record is sealed. Nothing here changes it now.';
// Federal requests only: the clerk's foreseeable-harm statement (5 U.S.C. 552(a)(8)(A)(i)) for a withheld or redacted
// record. It sits on the top level by page ARI, like decidedBy, so ledgerHash and HASH-SPEC don't change, and it goes
// only to the declaration's withholding index, which stays off the public log. Empty text clears it. Sealed after a send.
export function setForeseeableHarm(ledger, pageAri, text) {
  open(ledger);
  need(jurisdictionOf(ledger).exemptions === 'foia', 'Foreseeable harm is recorded only for a federal request.');
  const d = ledger.records?.[pageAri]?.disclosure;
  need(d && !d.byHand && (!d.release || d.redactions?.length), 'Only a withheld or redacted record has a foreseeable harm.');
  const t = String(text || '').trim();
  need(t.length <= 1000, 'Keep the foreseeable harm under 1,000 characters.');
  const { [pageAri]: _, ...rest } = ledger.foreseeableHarm || {};
  return { ...ledger, foreseeableHarm: t ? { ...rest, [pageAri]: t } : rest };
}

export function sealedError(ledger) {
  return ledger?.responded || ledger?.sending ? SEALED_LINE : null;
}

// Who decided: the account that set a record's relevance or disclosure, kept on the ledger's top level (decidedBy,
// by page ARI), like decidedAt. ledgerHash does not read it, so it stays outside the hash. A record whose decision
// (relevance or disclosure) differs after this write is attributed to the account that made the write. Compared by
// content, not by timestamp, so two decisions in one millisecond are still both attributed.
const decisionOf = (l, ari) => {
  const r = l?.records?.[ari];
  return r && (r.relevance || r.disclosure) ? JSON.stringify([r.relevance ?? null, r.disclosure ?? null]) : null;
};
export function attributeDecisions(before, after, accountId) {
  if (!accountId) return after;
  const changed = Object.keys(after.records || {}).filter(ari => decisionOf(after, ari) !== null && decisionOf(after, ari) !== decisionOf(before, ari));
  if (!changed.length) return after;
  return { ...after, decidedBy: { ...(after.decidedBy || {}), ...Object.fromEntries(changed.map(ari => [ari, String(accountId)])) } };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// respond saves ledger.sending ({ at, by }) before its first outward write and drops it with responded. A marker
// with no responded means a send died part way (the 25 s limit, say): the letter or files may be out.
export function unfinishedSend(ledger) {
  if (!ledger?.sending || ledger.responded) return null;
  const { letter, files = [], attached } = ledger.sending;
  const at = String(ledger.sending.at || '').replace('T', ' ').slice(0, 16), head = `A send started at ${at} UTC and didn't finish.`;
  // respond notes the letter and the files on the marker once each is posted, so the clerk hears what is already out.
  if (attached) return `${head} The letter and its files were posted, so don't send again. If the request is still open, resolve it in Jira.`;
  if (letter) return `${head} The letter was posted, so don't send again. ${files.length ? `Check that these files are on the request: ${files.join(', ')}.${originalsLine(ledger)}` : 'It had no files. If the request is still open, resolve it in Jira.'}`;
  return `${head} Check the request's comments and attachments before sending again.`;
}

// Goes with every line that asks the clerk to attach files by hand: the page itself still has the redacted text.
export const originalsLine = ledger => (Object.values(ledger.records).some(r => r.disclosure?.redactions?.length) ? " Don't attach the original of a record released with redactions." : '');

export function clearSending(ledger) {
  need(unfinishedSend(ledger), 'There is no unfinished send to clear.');
  const { sending, ...rest } = ledger;
  return keepUnsentPages(rest, sending.pageIds);
}

// Pages a send wrote before it stopped (a log page, a declaration): respond notes each id on sending the moment it
// exists, and a stop or a cleared send keeps them here, so the search filter (logPageIdsIn) never lists Silcrow's
// own pages as records (REC-52's orphan declaration turned up in REC-55's search). Top level, outside ledgerHash.
export function keepUnsentPages(ledger, ids = []) {
  const all = [...new Set([...(ledger.unsentPages || []), ...ids].map(String))];
  return all.length ? { ...ledger, unsentPages: all } : ledger;
}

// The clerk's acknowledgment of a partial graph search: { runAt, graphFailed, by, at }, top level, outside ledgerHash.
// It holds only for the run it was given on, so a new run that fails again needs a new one.
export const incompleteAcknowledged = ledger => {
  const run = ledger?.runs?.at(-1), a = ledger?.incompleteAck, n = graphFailedCount(run);
  return n > 0 && !!a && a.runAt === run.at && a.graphFailed === n;
};

export function acknowledgeIncomplete(ledger, accountId, at = new Date().toISOString()) {
  open(ledger);
  const run = ledger.runs.at(-1), n = graphFailedCount(run);
  need(n > 0, 'The last search has no failed queries to acknowledge.');
  return { ...ledger, incompleteAck: { runAt: run.at, graphFailed: n, ...(accountId ? { by: String(accountId) } : {}), at } };
}

// Each gate line with the Send state it belongs to (V19E contract panel.json). canRespond keeps its old shape.
export function blockers(ledger) {
  const out = [], add = (state, text) => out.push({ state, text });
  if (!ledger.runs.length && !ledger.keywordRun) add('search-required', 'No search has run.'); // a keyword search is a search
  const failed = graphFailedCount(ledger.runs.at(-1));
  if (failed && !incompleteAcknowledged(ledger)) add('review-failed', failedSearchReason(failed));
  const recs = Object.values(ledger.records);
  const noRel = recs.filter(r => !r.relevance).length;
  const noDisc = recs.filter(r => r.relevance?.responsive && !r.disclosure).length;
  if (noRel) add('records', `${plural(noRel, 'record has', 'records have')} no relevance decision.`);
  if (noDisc) add('records', `${plural(noDisc, 'responsive record has', 'responsive records have')} no release or withhold decision.`);
  if (ledger.delay && !(ledger.delay.explanation?.trim() && ledger.delay.availableOn))
    add('other', 'A delay needs a detailed explanation and the earliest date the records will be available (KRS 61.872(5)).');
  for (const r of collectionReasons(ledger)) add('other', r); // only when the clerk pressed Ask custodians
  return out;
}

export function canRespond(ledger) {
  const reasons = blockers(ledger).map(o => o.text);
  return { ok: reasons.length === 0, reasons };
}

const canonical = v => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  : JSON.stringify(v ?? null);

// Hash of scope + candidate set + decisions. Runs (times, durations) are left out, so rerunning a
// search that returns the same records gives the same hash.
export function ledgerHash(l) {
  const { requestKey, received, scope, records, delay } = l;
  return createHash('sha256').update(canonical({ requestKey, received, scope, records, delay })).digest('hex');
}
