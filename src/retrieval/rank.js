// Orders the clerk's records so the ones that share words with the request come first. Pure, and
// order only: no score reaches the clerk, nothing is hidden, grouped away or decided.
//
// score = 3*kw + title + wi + sib, frozen before testing (eval/results/2026-11-14-rewrite-test.md)
//   kw    1 if the record is a hit of the clerk's keyword search
//   title request terms in the page title
//   wi    most request terms in the summary of any work item on the record's graph paths
//   sib   1 if another record on one of the same work items has kw or title >= 2
// Ties: more custodians, then more paths, then the order the records came in.
// Kept simple: plain word overlap with a crude stemmer. When the requester's words and the agency's
// words don't meet, every record scores 0 and the order falls back to custodians and paths.

const STOP = new Set(('a an and any all are as at be by city citys done for from how i in including is it its kept krs long made of on or ' +
  'our please provide record records request requested since staff that the their this to under use was what which with about to date ' +
  'september october november december 2026 2027 fall winter').split(/\s+/));
const stem = w => w.replace(/(ing|ings|ed|es|s)$/, '').replace(/(.)\1$/, '$1');

export const terms = s => [...new Set((s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
  .filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem))];
const overlap = (a, b) => { const B = new Set(b); return a.filter(x => B.has(x)).length; };

// Plain text of a Jira description (ADF), or the string itself.
export const adfText = n => typeof n === 'string' ? n
  : n?.text || (n?.content || []).map(adfText).filter(Boolean).join(' ');

// records: [{ id, title, keyword, paths: [{ custodian, workItemKey, workItemSummary }] }]
// Returns [{ id, score }] in display order.
export function rankRecords(requestText, records) {
  const q = terms(requestText);
  const f = records.map((r, i) => ({
    r, i,
    kw: r.keyword ? 1 : 0,
    title: overlap(q, terms(r.title)),
    wi: Math.max(0, ...r.paths.map(p => overlap(q, terms(p.workItemSummary)))),
    custodians: new Set(r.paths.map(p => p.custodian)).size,
    wis: new Set(r.paths.filter(p => p.via !== 'person').map(p => p.workItemKey)), // a person path has no work item (./personpages.js)
  }));
  for (const x of f) {
    x.sib = f.some(o => o !== x && (o.kw || o.title >= 2) && [...o.wis].some(k => x.wis.has(k))) ? 1 : 0;
    x.score = 3 * x.kw + x.title + x.wi + x.sib;
  }
  f.sort((a, b) => b.score - a.score || b.custodians - a.custodians || b.r.paths.length - a.r.paths.length || a.i - b.i);
  return f.map(x => ({ id: x.r.id, score: x.score }));
}

export const rankOrder = (requestText, records) => rankRecords(requestText, records).map(x => x.id);
