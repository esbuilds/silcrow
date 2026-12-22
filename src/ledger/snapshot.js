// V19E: the request-level snapshot (contract: V19E/handoff/contracts/panel.json and coverage.json). One object, built
// on the server from the stored ledger, that the panel, a split UI, MCP evidence and the send gate read. Nothing here
// comes from a displayed heading or from the client. Pure: no Forge, no I/O.
import { isWorkItem } from '../retrieval/workitems.js';
import { graphFailedCount, INCOMPLETE_ACK_LINE } from './copy.js';
import { incompleteAcknowledged, ledgerHash } from './state.js';
import { sendCap } from './letter.js';
import { jurisdictionOf } from '../clock/law.js';

// The Send states in order. 'other' is CODE's addition (delay and custodian blockers): its line is the blocker itself.
// 'stopped': nothing is left to do but the last Send stopped on a redacted phrase (phraseStop, ./phrasestop.js). It isn't
// a blocker: Send stays on, since fixing the wording and pressing it again is one way through.
export const SEND_STATES = ['search-required', 'review-failed', 'records', 'leads', 'other', 'stopped', 'declaration', 'ready', 'sending', 'sent'];
const errCode = e => String(e?.code || e?.extensions?.errorType || e?.extensions?.classification || e?.message || e || 'error').slice(0, 80);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const kindOf = c => (isWorkItem(c) ? 'workItem' : c?.file ? 'file' : c?.form ? 'form' : 'page');
const needsDecision = r => !r.relevance || (r.relevance.responsive && !r.disclosure);

// check: gateOf's { ok, reasons, states }. leads: leadsOf's list.
export function nextOf(ledger, check, leads = []) {
  const acknowledged = incompleteAcknowledged(ledger);
  const base = { reasons: check?.reasons || [], incompleteAcknowledged: acknowledged };
  if (ledger.responded) return { ...base, state: 'sent', line: 'Sent', count: null };
  if (ledger.sending) return { ...base, state: 'sending', line: 'Sending', count: null };
  const states = check?.states || [];
  const first = SEND_STATES.find(s => states.includes(s));
  if (!first && ledger.phraseStop) return { ...base, state: 'stopped', line: 'Send stopped', count: null };
  if (!first) return { ...base, state: 'declaration', line: 'Confirm the search declaration', count: null };
  if (first === 'search-required') return { ...base, state: first, line: 'Search required', count: null };
  if (first === 'review-failed') return { ...base, state: first, line: 'Review failed searches', count: graphFailedCount(ledger.runs.at(-1)) };
  if (first === 'records') {
    const n = Object.values(ledger.records).filter(needsDecision).length;
    return { ...base, state: first, line: `${plural(n, 'record still needs a decision', 'records still need decisions')}`, count: n };
  }
  if (first === 'leads') {
    const n = leads.filter(l => !l.disposition).length;
    return { ...base, state: first, line: `${plural(n, 'lead still needs an outcome', 'leads still need an outcome')}`, count: n };
  }
  const line = check.reasons[states.indexOf('other')];
  return { ...base, state: 'other', line, count: null, ...(line === sendCap(ledger) ? { over: true } : {}) };
}

export function countsOf(ledger, leads = []) {
  const recs = Object.values(ledger.records);
  const pages = recs.filter(r => kindOf(r.candidate) === 'page');
  const g = r => (r.candidate.paths || []).length > 0, k = r => !!r.keyword;
  const d = recs.map(r => r.disclosure).filter(Boolean);
  return {
    pages: pages.length, workItems: recs.filter(r => kindOf(r.candidate) === 'workItem').length,
    files: recs.filter(r => kindOf(r.candidate) === 'file').length, forms: recs.filter(r => kindOf(r.candidate) === 'form').length,
    graph: pages.filter(g).length, keyword: pages.filter(k).length, both: pages.filter(r => g(r) && k(r)).length,
    graphOnly: pages.filter(r => g(r) && !k(r)).length, keywordOnly: pages.filter(r => !g(r) && k(r)).length,
    decisions: {
      total: recs.length, undecided: recs.filter(needsDecision).length,
      responsive: recs.filter(r => r.relevance?.responsive).length, notResponsive: recs.filter(r => r.relevance && !r.relevance.responsive).length,
      release: d.filter(x => x.release).length, redacted: d.filter(x => x.release && x.redactions?.length).length,
      withheld: d.filter(x => !x.release).length, byHand: d.filter(x => x.byHand).length,
    },
    leads: { total: leads.length, open: leads.filter(l => !l.disposition).length },
  };
}

// graph, keyword, mail, the older-records archive, whiteboards and databases, and custodians. (Drive stays development-only.)
export function sourcesOf(ledger) {
  const run = ledger.runs.at(-1), failed = graphFailedCount(run), recs = Object.values(ledger.records);
  const tasks = (ledger.collectionTasks || []).filter(t => t.issueKey);
  const failures = (run?.queries || []).filter(q => q.errors?.length).map(q => ({ query: q.opName || null, custodian: q.custodian || null, code: errCode(q.errors.at(-1)) }));
  return [
    { id: 'graph', label: 'Teamwork Graph', state: !run ? 'not-searched' : failed ? 'incomplete' : 'searched', checked: run ? (run.coverage?.workItems ?? null) : null,
      matches: run ? recs.filter(r => (r.candidate.paths || []).length).length : null, failures, reason: failed ? `${failed} of the graph queries failed.` : null, at: run?.at || null,
      scope: `Work items assigned to or reported by the custodians, and pages linked from them${run?.coverage?.personPages ? ', and pages the custodians created, contributed to or are mentioned in' : ''}, in the date range` },
    { id: 'keyword', label: 'Confluence keyword search', state: ledger.keywordRun ? 'searched' : 'not-searched', checked: null,
      matches: ledger.keywordRun ? recs.filter(r => r.keyword).length : null, failures: [], reason: null, at: ledger.keywordRun?.at || null,
      scope: ledger.scope?.keywordPhrase ? `Pages containing "${ledger.scope.keywordPhrase}"` : '' },
    { id: 'mail', label: 'Email', state: run?.coverage?.mail ? 'searched' : 'not-searched', checked: run?.coverage?.mail?.threads ?? null, matches: run?.coverage?.mail?.kept ?? null,
      failures: [], reason: run?.coverage?.mail ? null : 'No connected mail archive was searched.', at: run?.coverage?.mail ? run.at : null, scope: run?.coverage?.mail ? 'The connected mail archive' : '' },
    { id: 'archive', label: 'Older records system (through the graph connector)', state: run?.coverage?.archive ? 'searched' : 'not-searched',
      checked: run?.coverage?.archive?.rows ?? null, matches: run?.coverage?.archive?.kept ?? null, failures: [], reason: run?.coverage?.archive ? null : (run ? 'The connector returned nothing to search on the last graph search.' : 'The graph search has not run.'),
      at: run?.coverage?.archive ? run.at : null, scope: run?.coverage?.archive ? "Documents the connector loaded, matched on the requester's words; listed apart, not decided or attached" : '' },
    { id: 'forms', label: 'Whiteboards and databases', state: run?.coverage?.forms ? 'searched' : 'not-searched',
      checked: run?.coverage?.forms ? run.coverage.forms.kept + run.coverage.forms.outOfWindow : null, matches: run?.coverage?.forms?.kept ?? null, failures: [],
      reason: run?.coverage?.forms ? null : (run ? 'Their graph queries did not run on the last search.' : 'The graph search has not run.'),
      at: run?.coverage?.forms ? run.at : null, scope: run?.coverage?.forms ? 'Whiteboards and databases the custodians created or contributed to, in the date range' : '' },
    { id: 'custodians', label: 'Email, shared drives and paper files', state: !tasks.length ? 'not-searched' : tasks.every(t => t.closed || t.status === 'answered') ? 'searched' : 'in-progress',
      checked: tasks.length || null, matches: null, failures: [], reason: tasks.length ? null : 'Custodians were not asked.', at: null, scope: tasks.length ? "The custodians' own reports" : '' },
  ];
}

// lines: the coverage box's existing text. actor: { accountId, canResolve }. owner: assignee accountId or null.
export function snapshotOf(ledger, { issueKey, check, leads = [], due = null, lines = [], actor = null, owner = null } = {}) {
  const sources = sourcesOf(ledger), next = nextOf(ledger, check, leads);
  return {
    schemaVersion: 1, requestKey: issueKey || ledger.requestKey, rev: ledger.rev || 0, owner, actor,
    receipt: { received: ledger.received, receivedAfterHours: !!ledger.receivedAfterHours, jurisdiction: jurisdictionOf(ledger).id, due },
    next, ackLine: next.incompleteAcknowledged ? INCOMPLETE_ACK_LINE : null,
    counts: countsOf(ledger, leads),
    coverage: { lines, graphFailed: graphFailedCount(ledger.runs.at(-1)), incomplete: sources.some(s => s.state === 'incomplete'), sources },
    records: Object.entries(ledger.records).map(([id, r]) => ({ id, kind: kindOf(r.candidate), title: r.candidate.title,
      found: { graph: (r.candidate.paths || []).length > 0, keyword: !!r.keyword }, relevance: r.relevance || null, disclosure: r.disclosure || null,
      decidedBy: ledger.decidedBy?.[id] || null, decidedAt: ledger.decidedAt?.[id] || null })),
    leads,
    sent: ledger.responded ? { at: ledger.responded.at, hash: ledgerHash(ledger), declarationPageId: ledger.responded.declaration?.pageId || null } : null,
  };
}
