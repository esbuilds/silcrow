// V19E contract (V19E/handoff/contracts/panel.json): the server snapshot's Send states, the incomplete-search
// acknowledgment, the counts that keep pages and work items apart, and the stale-write check on every ledger write.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, canRespond, blockers, acknowledgeIncomplete, incompleteAcknowledged, ledgerHash } from '../src/ledger/state.js';
import { nextOf, countsOf, snapshotOf, SEND_STATES } from '../src/ledger/snapshot.js';
import { setDisposition, leadsOf } from '../src/ledger/leads.js';

const path = { custodian: 'Cassi Owens', relation: 'assignee', workItemKey: 'FX-1', workItemSummary: 'Retime signals', via: 'link' };
const page = (n, { graph = true, keyword = false } = {}) => ({ pageAri: `ari:page/${n}`, title: `Page ${n}`, paths: graph ? [path] : [], ...(keyword ? { keyword: true } : {}) });
const wi = (k, people = []) => ({ pageAri: `ari:wi/${k}`, title: `Work item ${k}`, paths: [path], workItem: { key: k, comments: 0, attachments: 0, ...(people.length ? { people } : {}) } });

// The reference fixture: 12 pages (10 graph only, 1 both, 1 keyword only) and 2 work items, one of which names a lead.
function fixture({ failed = 0 } = {}) {
  let l = newLedger({ requestKey: 'FX-100', received: '2026-10-05', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' } });
  const cands = [...Array.from({ length: 11 }, (_, i) => page(i + 1)), page(12, { graph: false }), wi('FX-1', [{ accountId: 'je', name: 'Jennifer Evans', role: 'assignee' }]), wi('FX-2')];
  const queries = Array.from({ length: 4 }, (_, i) => ({ opName: `q${i}`, errors: i < failed ? [{ code: 'PERMISSION_RATE_LIMITED' }] : [] }));
  l = mergeRun(l, { at: '2026-12-16T17:40:00Z', queries, coverage: { workItems: 2, unreadable: [], notSearched: [], partial: [] } }, cands);
  l.records['ari:page/1'].keyword = true; l.records['ari:page/12'].keyword = true; l.keywordRun = { at: '2026-12-16T17:39:00Z', hits: 2 };
  return l;
}
const decideAll = l => {
  const yes = ['ari:page/1', 'ari:page/2', 'ari:page/3', 'ari:page/12', 'ari:wi/FX-1', 'ari:wi/FX-2'];
  for (const a of Object.keys(l.records)) l = setRelevance(l, a, yes.includes(a), 'reason');
  for (const a of yes.slice(0, 5)) l = setDisclosure(l, a, true);
  return setDisclosure(l, 'ari:wi/FX-2', false, '61.878(1)(a)', 'A resident\'s personal details.');
};
const next = l => { const leads = leadsOf(l); const states = [...blockers(l).map(b => b.state), ...(leads.some(x => !x.disposition) ? ['leads'] : [])]; return nextOf(l, { ...canRespond(l), states }, leads); };

test('counts keep pages, work items and the graph/keyword overlap apart', () => {
  const c = countsOf(decideAll(fixture()), leadsOf(fixture()));
  assert.deepEqual([c.pages, c.workItems, c.graph, c.keyword, c.both, c.graphOnly, c.keywordOnly], [12, 2, 11, 2, 1, 10, 1]);
  assert.deepEqual(c.decisions, { total: 14, undecided: 0, responsive: 6, notResponsive: 8, release: 5, redacted: 0, withheld: 1, byHand: 0 });
  assert.deepEqual(c.leads, { total: 1, open: 1 });
});

test('Send states come in the cookbook order, each naming its count', () => {
  assert.equal(next(newLedger({ requestKey: 'FX-1', received: '2026-10-05', scope: {} })).line, 'Search required');
  let l = fixture({ failed: 2 });
  assert.deepEqual([next(l).state, next(l).line, next(l).count], ['review-failed', 'Review failed searches', 2]);
  l = acknowledgeIncomplete(l, 'clerk', '2026-12-16T18:00:00Z');
  assert.deepEqual([next(l).state, next(l).line, next(l).count], ['records', '14 records still need decisions', 14]);
  l = decideAll(l);
  assert.deepEqual([next(l).state, next(l).line, next(l).count], ['leads', '1 lead still needs an outcome', 1]);
  l = setDisposition(l, 'person:je', 'searched', 'Asked her directly.', 'clerk');
  assert.deepEqual([next(l).state, next(l).line], ['declaration', 'Confirm the search declaration']);
  assert.equal(next(l).incompleteAcknowledged, true, 'the acknowledgment stays visible beside every later state');
  // A phrase stop (src/ledger/phrasestop.js) is named once nothing else is left, until it's confirmed or decided again.
  const stop = { phraseStop: { places: [{ key: 'a', name: 'the file for "X"' }], at: 'x' } };
  assert.deepEqual([next({ ...l, ...stop }).state, next({ ...l, ...stop }).line], ['stopped', 'Send stopped']);
  assert.equal(next({ ...fixture(), ...stop }).state, 'records', 'a blocker comes first');
  assert.equal(next({ ...l, ...stop, sending: { at: 'x' } }).state, 'sending');
  assert.equal(next({ ...l, sending: { at: 'x' } }).line, 'Sending');
  assert.equal(next({ ...l, responded: { at: 'x' } }).line, 'Sent');
  assert.deepEqual(SEND_STATES.slice(0, 4).concat(SEND_STATES.slice(5)), ['search-required', 'review-failed', 'records', 'leads', 'stopped', 'declaration', 'ready', 'sending', 'sent']);
});

test('the other state names the actual blocker, never just other', () => {
  const l = { ...decideAll(fixture()), delay: { explanation: '' }, leadDispositions: { 'person:je': { kind: 'searched', at: 'x' } } };
  assert.equal(next(l).state, 'other');
  assert.match(next(l).line, /^A delay needs a detailed explanation/);
});

test('a failed search blocks Send until acknowledged; a new run needs a new acknowledgment; the hash never moves', () => {
  let l = decideAll(fixture({ failed: 1 }));
  assert.match(canRespond(l).reasons[0], /^1 graph query failed on the last search/);
  const before = ledgerHash(l);
  l = acknowledgeIncomplete(l, 'clerk');
  assert.equal(incompleteAcknowledged(l), true);
  assert.equal(ledgerHash(l), before);
  assert.ok(!canRespond(l).reasons.some(r => /graph quer/.test(r)));
  l = mergeRun(l, { at: '2026-12-16T19:00:00Z', queries: [{ opName: 'q', errors: ['x'] }], coverage: { workItems: 2, unreadable: [], notSearched: [], partial: [] } }, Object.values(l.records).map(r => r.candidate));
  assert.equal(incompleteAcknowledged(l), false);
  assert.throws(() => acknowledgeIncomplete(fixture(), 'clerk'), /no failed queries/);
  assert.throws(() => acknowledgeIncomplete({ ...fixture({ failed: 1 }), responded: { at: 'x' } }, 'clerk'), /already sent/);
});

test('the snapshot carries rev, coverage sources and sent, from the server only', () => {
  const l = { ...decideAll(fixture({ failed: 1 })), rev: 7 };
  const s = snapshotOf(l, { issueKey: 'FX-100', check: { ...canRespond(l), states: blockers(l).map(b => b.state) }, leads: leadsOf(l) });
  assert.equal(s.rev, 7);
  assert.equal(s.coverage.sources.find(x => x.id === 'graph').state, 'incomplete');
  assert.equal(s.coverage.sources.find(x => x.id === 'graph').failures[0].code, 'PERMISSION_RATE_LIMITED');
  assert.equal(s.coverage.sources.find(x => x.id === 'mail').state, 'not-searched');
  assert.deepEqual(['archive', 'forms'].map(id => s.coverage.sources.find(x => x.id === id).state), ['not-searched', 'not-searched'], 'no archive or forms coverage on this run: not searched, never zero');
  const withForms = snapshotOf({ ...l, runs: [{ ...l.runs[0], coverage: { ...l.runs[0].coverage, forms: { kept: 2, outOfWindow: 1 }, archive: { rows: 5, kept: 1 } } }] }, { check: { ok: true, reasons: [], states: [] } });
  assert.deepEqual(withForms.coverage.sources.filter(x => ['archive', 'forms'].includes(x.id)).map(x => [x.id, x.state, x.checked, x.matches]), [['archive', 'searched', 5, 1], ['forms', 'searched', 3, 2]]);
  assert.equal(s.records.filter(r => r.kind === 'workItem').length, 2);
  assert.equal(s.sent, null);
});

test('the split review lines live in copy.js with the wording JUDGES item 19 quotes', async () => {
  const { SPLIT } = await import('../src/ledger/copy.js');
  assert.deepEqual(SPLIT, { returnToClassic: 'Return to classic', open: 'Open the split review', retry: 'Try the split review again', fellBack: "The split review didn't load, so this is the classic panel. Nothing was changed.", useSplit: 'Use the split review panel', useClassic: 'Use the classic review panel' });
  const judges = readFileSync(new URL('../JUDGES.md', import.meta.url), 'utf8');
  for (const s of Object.values(SPLIT)) assert.ok(judges.includes(s), s);
});

test('every ledger write and the send refuse a stale rev; save bumps rev; acknowledgeIncomplete is a guarded write', () => {
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.equal(index.match(/if \(stale\(ledger, payload\)\) return \{ \.\.\.\(await view\(context, ledger\)\), error: STALE_LINE \};/g).length, 5, 'withLedger, withLedgerAsync, withLeadLedger, respond and sendDelayNotice');
  // The Send and delay-notice markers move rev on before their outward writes, and their last save builds on that.
  assert.equal((index.match(/const marked = \(ledger\.rev \|\| 0\) \+ 1;/g) || []).length, 2);
  for (const s of ['{ ...ledger, sending, rev: marked }', "sending: { ...sending, pageIds: [...made], ...out }, rev: marked }", '{ ...keepUnsentPages(ledger, made), rev: marked }', 'save(context, { ...next, rev: marked })', "sendingDelay: { at, by: context.accountId }, rev: marked }", 'commentId: reply.json.id }, rev: marked })'])
    assert.ok(index.includes(s), s);
  assert.ok(index.includes('ledger = { ...ledger, rev: (ledger.rev || 0) + 1 };'));
  const authz = readFileSync(new URL('../src/authz.js', import.meta.url), 'utf8');
  assert.ok(authz.includes("'acknowledgeIncomplete'"));
  assert.ok(index.includes("writeRefusal(issueKey, mine).catch(() => 'unchecked')") && index.includes('canResolve: refusal === null'), 'snapshot.actor.canResolve comes from the same server check as the writes, and fails closed');
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.ok(panel.includes('invoke(name, { ...(payload || {}), rev: revRef.current })'), 'the panel sends the rev it last saw');
});
