// The records list in two groups (card G1b, 2026-12-02): records that share at least one word with the request
// text plus the keyword phrase, and the rest. A record shares a word when its keyword hit is set, its page title
// has a term from the request, or the summary of a work item on one of its graph paths has one. Same terms() and
// word test as rank.js, so the groups agree with the order. Pure: no Forge, no KV. Nothing is hidden or decided here;
// the caller keeps each group in the order it already has.

import { terms } from './rank.js';

const sharesAny = (q, text) => terms(text).some(t => q.has(t));

// records: [{ title, keyword, paths: [{ workItemSummary }] }] in any extra shape the caller needs; the objects come back
// unchanged in the two arrays. Returns { shares, rest }.
export function splitByWords(requestText, keywordPhrase, records) {
  const q = new Set(terms(`${requestText || ''} ${keywordPhrase || ''}`));
  const shares = [], rest = [];
  for (const r of records) {
    const hit = !!r.keyword || sharesAny(q, r.title) || (r.paths || []).some(p => sharesAny(q, p.workItemSummary));
    (hit ? shares : rest).push(r);
  }
  return { shares, rest };
}
