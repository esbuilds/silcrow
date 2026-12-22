// "Confident not responsive": the not-responsive drafts safe enough to accept together. Pure: no Forge, no KV.
// A record is in the bucket only when the model said not responsive, the draft is one the app checked and kept,
// no word of the record (title, keyword hit, path work item summaries) is shared with the request, and no path's
// work item summary shares a word with the request. Withholdings and responsive drafts are never in it, and a hand
// decision always wins. The button stays hidden until the eval (Task 9) shows the rule safe.
import { acceptPlan, acceptDraft, sharesWordsOf } from './store.js';
import { splitByWords } from '../retrieval/split.js';

export const BULK_ACCEPT = false;

export function confidentNotResponsive({ draft, sharesWords, paths, requestText }) {
  if (!draft || draft.responsive !== false) return false;
  if (sharesWords !== false) return false;
  // Kept even though the full split covers it: the rule holds if a caller passes a title-only sharesWords.
  return splitByWords(requestText, '', [{ title: '', keyword: false, paths: paths || [] }]).shares.length === 0;
}

// Undecided records with a current, unstale, kept draft that is confident not responsive.
export function confidentBucket(ledger, drafts) {
  return Object.keys(ledger.records || {}).filter(ari => {
    const rec = ledger.records[ari];
    if (rec.relevance || acceptPlan(ledger, drafts, ari).error) return false;
    return confidentNotResponsive({ draft: drafts.byAri[ari].draft, sharesWords: sharesWordsOf(ledger, rec), paths: rec.candidate.paths, requestText: ledger.requestText });
  });
}

// Accepts the bucket, or the part of it named in aris (the ones that passed the re-read). Each goes through
// acceptDraft, so each carries drafted = { model, at }. Anything outside the bucket is left alone.
export function acceptConfident(ledger, drafts, aris = null) {
  const inBucket = new Set(confidentBucket(ledger, drafts));
  return (aris ?? [...inBucket]).filter(a => inBucket.has(a)).reduce((l, a) => acceptDraft(l, drafts, a), ledger);
}
