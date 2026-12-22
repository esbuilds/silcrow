// "Compare searches" (V20, src/frontend/compare.jsx): which search found each page, and what the clerk did with it. Built
// on the server from the stored ledger. Display only: nothing here decides, searches, or changes the gate or the hash.
// Pages only. Work items, files, whiteboards, databases, email and the older records system are never counted.
import { kindOf } from './snapshot.js';
import { graphFailedCount, keywordCql, localDate } from './copy.js';
import { INDEX_NO_COMPARISON } from './searchindex.js';

const ROWS = [['keywordOnly', 'Only keywords'], ['both', 'Both'], ['graphOnly', 'Only Teamwork Graph']];
const outcomeOf = r => (!r.relevance ? 'open' : !r.relevance.responsive ? 'notResponsive' : !r.disclosure ? 'open' : r.disclosure.release ? 'released' : 'withheld');

// Whether the last graph search used the scope's dates and custodians. The phrase only drives the keyword search.
function graphScopeHolds(run, scope) {
  const ids = new Set((run.queries || []).map(q => q.params?.userId).filter(Boolean));
  const now = new Set((scope.custodians || []).map(c => `ari:cloud:identity::user/${c.accountId}`));
  const { from, to } = run.coverage.limits;
  return from === scope.from && to === scope.to && ids.size === now.size && [...now].every(id => ids.has(id));
}

// Why the two searches can't be set side by side, or null. A reason replaces the numbers.
function whyNot(ledger, run, kw, index) {
  const again = ledger.responded || ledger.sending ? '' : ' Run both searches again.';
  if (!run) return "No comparison yet. The Teamwork Graph search hasn't finished on this request.";
  if (!kw) return "No comparison yet. The keyword search hasn't finished on this request.";
  const failed = graphFailedCount(run);
  if (failed) return `No comparison. ${failed} graph ${failed === 1 ? 'query' : 'queries'} failed, so the graph side is incomplete.${again}`;
  if (INDEX_NO_COMPARISON[index]) return INDEX_NO_COMPARISON[index];
  if (kw.more || kw.hits >= 100) return 'No comparison. The phrase matches more pages than one keyword search reads, so the keyword side is incomplete.';
  // A request searched before these were stored: who ran each search, the dates, and what the last of several runs found.
  if (index === 'old' || !run.by || !kw.by || !run.coverage?.limits || (!run.found && ledger.runs.length > 1))
    return `No comparison. An earlier version of Silcrow ran these searches and didn't keep enough to compare them.${again}`;
  const graphOld = !graphScopeHolds(run, ledger.scope), kwOld = kw.cql !== keywordCql(ledger.scope.keywordPhrase || '');
  if (graphOld || kwOld) return `No comparison. The scope changed after ${graphOld && kwOld ? 'both searches' : graphOld ? 'the graph search' : 'the keyword search'} ran.${again}`;
  if (run.by !== kw.by) return `No comparison. Two people ran these searches, and they may not be able to open the same pages.${again}`;
  return null;
}

// keyed: the aris the answer key names (answerKey in ./answerkey.js), only on a seeded sample request. index: why
// the keyword count may be incomplete (indexState in ./searchindex.js). Returns null (no pages listed), { reason }, or { rows, notes }.
export function compareSearches(ledger, { keyed = null, index = null } = {}) {
  const pages = Object.entries(ledger.records).filter(([, r]) => kindOf(r.candidate) === 'page');
  if (!pages.length) return null;
  const run = ledger.runs.at(-1), kw = ledger.keywordRun;
  const reason = whyNot(ledger, run, kw, index);
  if (reason) return { reason };
  // A record keeps its old paths when a later search no longer reaches it, so run.found decides, not the paths.
  const found = run.found && new Set(run.found);
  const rowOf = ([ari, r]) => {
    const g = found ? found.has(ari) : r.candidate.paths.length > 0;
    return g && r.keyword ? 'both' : g ? 'graphOnly' : r.keyword ? 'keywordOnly' : null;
  };
  // The key matches by title, so two listed pages sharing a keyed title would count one answer twice: no key then.
  const key = keyed && new Set(keyed.map(a => ledger.records[a]?.candidate.title)).size === keyed.length ? new Set(keyed) : null;
  const rows = ROWS.map(([id, label]) => {
    const list = pages.filter(p => rowOf(p) === id).map(([ari, r]) => ({ ari, title: r.candidate.title, url: r.candidate.webUrl || null, outcome: outcomeOf(r), ...(key && { key: key.has(ari) }) }))
      .sort((a, b) => a.title.localeCompare(b.title));
    const n = o => list.filter(p => p.outcome === o).length;
    return { id, label, pages: list.length, released: n('released'), withheld: n('withheld'), notResponsive: n('notResponsive'), open: n('open'), ...(key && { key: list.filter(p => p.key).length }), list };
  });
  const gone = pages.length - rows.reduce((n, r) => n + r.pages, 0);
  const day = t => String(t || '').slice(0, 10), { from, to } = ledger.scope;
  const outside = rows[0].list.map(p => day(ledger.records[p.ari].candidate.lastUpdatedAt)).filter(d => d && (d < from || d > to)).length;
  const g = localDate(run.at), k = localDate(kw.at), direct = pages.filter(([, r]) => r.direct).length;
  return { rows, notes: [
    ...(direct ? [`${direct} of the keyword pages ${direct === 1 ? 'was' : 'were'} read directly by Silcrow, because Confluence's search didn't list ${direct === 1 ? 'it' : 'them'} yet.`] : []),
    ...(gone ? [`${gone} ${gone === 1 ? "page on the list isn't" : "pages on the list aren't"} counted, because neither search finds ${gone === 1 ? 'it' : 'them'} now.`] : []),
    ...(outside ? [`${outside} ${outside === 1 ? 'page' : 'pages'} only keywords found ${outside === 1 ? 'was' : 'were'} last changed outside the scope's dates. The graph search leaves those out and the keyword search doesn't.`] : []),
    ...(g !== k ? [`The searches ran on different days (graph ${g}, keywords ${k}), so a page added or changed in between can show under only one of them.`] : []),
  ] };
}
