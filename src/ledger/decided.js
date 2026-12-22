// Decided before (card S2): a page released or withheld in an earlier request shows that decision on the next
// request that finds it, and the clerk can agree with it. Pure: no Forge, no KV. index.js writes the index on send
// and reads it for the panel. The panel imports this file, so it must not import state.js (node:crypto): the write
// is in carry.js.
//
// The index (KV decided:index): { [pageId]: { requestKey, sentAt, version, outcome, exemptionId?, explanation? } },
// the latest sent decision for each Confluence page. outcome is 'released', 'redacted' or 'withheld'.
// Only responsive decisions go in. "Not responsive" answered another request's question, so it says nothing here.
// Only Confluence pages go in: attached files, whiteboards, databases and emails have no page version to compare.
// Redaction phrases never leave the ledger, so a redacted release is named but can't be agreed with.
// Kept simple: one KV value holds the whole index (about 150 bytes a page, 240 KiB a value, so roughly 1,500 pages).
// Split it by page id if an agency ever gets near that.
import { chosenVersion } from './versions.js';

export const DECIDED_KEY = 'decided:index';
export const AGREE_EARLIER = 'Agree with the earlier decision';
export const SHOW_EARLIER = 'Show the earlier decision';

const isPage = c => !!c?.pageId && !c.file && !c.form;
const day = iso => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));

// The entries one sent ledger adds. versions: pageAri -> facts from the pageVersions resolver (versionAtReceipt).
// A released page takes the version of the file that was sent (responded.files). A withheld page takes the newest
// version the panel read before the send. A page with no version in either place is left out.
export function decidedEntries(ledger, versions = null) {
  const sentAt = ledger?.responded?.at;
  if (!sentAt) return {};
  const sent = Object.fromEntries((ledger.responded.files || []).map(f => [f.pageAri, f.version]));
  const out = {};
  for (const [ari, r] of Object.entries(ledger.records || {})) {
    const c = r.candidate, d = r.disclosure;
    if (!isPage(c) || r.relevance?.responsive !== true || !d || d.byHand) continue;
    if (d.titlePhrases?.length) continue; // the phrase stays here, so a later request couldn't know to leave the title out
    const version = d.release ? sent[ari] : versions?.[ari]?.latest?.number;
    if (!Number.isInteger(version)) continue;
    const base = { requestKey: ledger.requestKey, sentAt, version };
    out[c.pageId] = !d.release ? { ...base, outcome: 'withheld', exemptionId: d.exemptionId, explanation: d.explanation }
      : d.redactions?.length ? { ...base, outcome: 'redacted' } : { ...base, outcome: 'released' };
  }
  return out;
}

// The later send wins for a page.
export function mergeIndex(index, entries) {
  const out = { ...(index || {}) };
  for (const [pageId, e] of Object.entries(entries || {})) if (!out[pageId] || String(out[pageId].sentAt) <= String(e.sentAt)) out[pageId] = e;
  return out;
}

// The index entries for one ledger's pages, by pageAri, leaving out the request's own.
export function earlierFor(ledger, index) {
  const out = {};
  if (!ledger || !index) return out;
  for (const [ari, r] of Object.entries(ledger.records || {})) {
    const e = isPage(r.candidate) ? index[r.candidate.pageId] : null;
    if (e && e.requestKey !== ledger.requestKey) out[ari] = e;
  }
  return out;
}

// Each earlier decision with what the page looks like now. versions: pageAri -> { latest: { number, createdAt } }
// (the facts the panel already loads); null while they load, and then nothing is said yet.
// state 'same': the version this request would send is the one decided, and the newest version is no later than
// the earlier send. 'changed': anything else. 'unread': the version list had no entry for the page.
// now: the version this request would send (the one the clerk chose, or the newest).
export function decidedFacts(ledger, earlier, versions) {
  const out = {};
  if (!ledger || !earlier || !versions) return out;
  for (const [ari, e] of Object.entries(earlier)) {
    if (!ledger.records?.[ari]) continue;
    const latest = versions[ari]?.latest;
    if (!Number.isInteger(latest?.number)) { out[ari] = { ...e, state: 'unread', now: null }; continue; }
    const chosen = chosenVersion(ledger, ari);
    const now = chosen ?? latest.number;
    const editedSince = chosen == null && !(Date.parse(latest.createdAt) <= Date.parse(e.sentAt));
    out[ari] = { ...e, state: now === e.version && !editedSince ? 'same' : 'changed', now };
  }
  return out;
}

const WHAT = { released: 'released', redacted: 'released with redactions', withheld: 'withheld' };

// The line on a record's row.
export function decidedLine(f) {
  if (!f) return null;
  if (f.state === 'unread') return `Decided before in ${f.requestKey}, but the page's version couldn't be read. Decide it again.`;
  if (f.state !== 'same') return Number.isInteger(f.now) && f.now !== f.version
    ? `Decided before, but the page has changed since (version ${f.version} to ${f.now}). Decide it again.`
    : 'Decided before, but the page has changed since. Decide it again.';
  const line = `Decided before: ${WHAT[f.outcome]} in ${f.requestKey}, same version of the page.`;
  return f.outcome === 'redacted' ? `${line} The redactions aren't carried over. Decide it again.` : line;
}

// Above the records: "3 of 12 records were released or withheld in REC-1, answered Dec 4, 2026."
export function decidedSummary(facts, total) {
  const all = Object.values(facts || {});
  if (!all.length) return null;
  const by = new Map();
  for (const f of all) if (!by.has(f.requestKey) || by.get(f.requestKey) < f.sentAt) by.set(f.requestKey, f.sentAt);
  const head = `${all.length} of ${total} ${total === 1 ? 'record' : 'records'} ${all.length === 1 ? 'was' : 'were'} released or withheld in`;
  const named = [...by].map(([key, at]) => `${key}, answered ${day(at)}`);
  const tail = 'Each one still needs your decision on this request.';
  return named.length === 1 ? `${head} ${named[0]}. ${tail}` : `${head} earlier requests: ${named.join('; ')}. ${tail}`;
}

// A decision the clerk carried over says so, on the row and in the search record.
export const carriedLine = decision => (decision?.carried ? `Carried from ${decision.carried.from}` : null);

// What agreeing would write, or why it can't be agreed with. opened: the clerk has the earlier withholding open.
export function carryPlan(ledger, fact, pageAri, { opened = false } = {}) {
  const rec = ledger.records?.[pageAri];
  if (!rec) return { error: 'Unknown record.' };
  if (rec.relevance) return { error: 'This record already has a decision. An earlier decision never replaces it.' };
  if (!fact) return { error: 'This record has no earlier decision.' };
  if (fact.state !== 'same') return { error: decidedLine(fact) };
  if (fact.outcome === 'redacted') return { error: "The earlier release had redactions, and they aren't carried over. Decide it by hand." };
  if (fact.outcome === 'withheld' && !opened) return { error: 'Open the earlier withholding before you agree with it.' };
  const reason = `${fact.outcome === 'withheld' ? 'Withheld' : 'Released'} in ${fact.requestKey}, answered ${day(fact.sentAt)}. Same version of the page (version ${fact.version}).`;
  return {
    relevance: { responsive: true, reason },
    disclosure: fact.outcome === 'withheld' ? { release: false, exemptionId: fact.exemptionId, explanation: fact.explanation } : { release: true },
    carried: { from: fact.requestKey, sentAt: fact.sentAt, version: fact.version },
  };
}
