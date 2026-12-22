import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, canRespond, ledgerHash } from '../src/ledger/state.js';
import { leadsOf, openLeads, leadReasons, setDisposition, clearDisposition, markOpenLeadsOutOfScope } from '../src/ledger/leads.js';

const cand = id => ({ pageAri: `ari:cloud:confluence:c:page/${id}`, pageId: id, title: `Page ${id}`, paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3' }] });
const run = { at: '2026-11-14T15:00:00Z', ms: 1, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0 } };
const person = (accountId, name, keys) => ({ accountId, name, hits: 1, workItems: keys.map(key => ({ key, relations: ['assigned'] })) });

function ledger() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-11-10', scope: { custodians: [{ name: 'Alana Grant', accountId: 'a' }], from: '2026-09-01', to: '2026-11-10', keywordPhrase: 'signal timing' } });
  l = mergeRun(l, run, [cand('1')]);
  l.suggestions = { traced: 1, hits: 1, people: [person('a', 'Alana Grant', ['PWIT-3']), person('c', 'Cassi Owens', ['PWIT-11']), person('d', 'Dev Rao', ['TRAF-4'])], unlinked: [], untraced: [] };
  return l;
}
const blind = [{ spaceKey: 'HR', count: 2 }];

test('leads: people the graph connects who are not in scope, and spaces the clerk can\'t open', () => {
  const ls = leadsOf(ledger(), blind);
  assert.deepEqual(ls.map(l => l.id), ['person:c', 'person:d', 'space:HR']);
  assert.ok(ls.every(l => l.disposition === null && l.label && l.via));
  // The custodian in scope is not a lead, and a project reaches the list only through its person (Dev Rao via TRAF-4).
  assert.equal(leadsOf(ledger(), blind).some(l => l.id === 'person:a' || l.kind === 'project'), false);
  // Adding a person to the scope ends that lead.
  const l = ledger(); l.scope.custodians.push({ name: 'Cassi Owens', accountId: 'c' });
  assert.equal(leadsOf(l).some(x => x.id === 'person:c'), false);
});

test('unresolved leads keep the request open: the gate refuses until each has a disposition', () => {
  let l = ledger();
  // Every record decided, so canRespond alone would pass; the leads still refuse.
  l.records[cand('1').pageAri].relevance = { responsive: false, reason: 'unrelated' };
  assert.equal(canRespond(l).ok, true);
  const gate = l2 => [...canRespond(l2).reasons, ...leadReasons(l2, blind)];
  assert.deepEqual(gate(l), ['3 leads from the graph have no disposition (Cassi Owens, Dev Rao, Space HR): mark each searched, out of scope, inaccessible or unavailable.']);
  l = setDisposition(l, 'person:c', 'searched', 'Asked her directly; she holds nothing further.', 'clerk', 't1');
  l = setDisposition(l, 'person:d', 'unavailable', '', 'clerk', 't1');
  assert.deepEqual(gate(l), ['1 lead from the graph has no disposition (Space HR): mark it searched, out of scope, inaccessible or unavailable.']);
  l = setDisposition(l, 'space:HR', 'inaccessible', 'HR space restricted to HR staff.', 'clerk', 't1');
  assert.deepEqual(gate(l), []);
  assert.deepEqual(l.leadDispositions['person:d'], { kind: 'unavailable', by: 'clerk', at: 't1' });
});

test('dispositions stay outside the search record hash', () => {
  const l = ledger(), h = ledgerHash(l);
  assert.equal(ledgerHash(markOpenLeadsOutOfScope(l, blind, 'Not named in the request.', 'clerk')), h);
});

test('out of scope needs a reason; a sealed record refuses; clearing reopens the lead; agents get no setter', async () => {
  const l = ledger();
  assert.throws(() => setDisposition(l, 'person:c', 'out-of-scope', '  ', 'clerk'), /reason/);
  assert.throws(() => setDisposition(l, 'person:c', 'ignored', '', 'clerk'), /Pick/);
  assert.throws(() => setDisposition({ ...l, responded: { at: 'x' } }, 'person:c', 'searched', '', 'clerk'), /sealed/);
  const done = setDisposition(l, 'person:c', 'searched', '', 'clerk');
  assert.equal(openLeads(clearDisposition(done, 'person:c')).some(x => x.id === 'person:c'), true);
  const markAll = markOpenLeadsOutOfScope(l, blind, 'Not named in the request.', 'clerk');
  assert.equal(openLeads(markAll, blind).length, 0);
  assert.throws(() => markOpenLeadsOutOfScope(markAll, blind, 'x', 'clerk'), /already/);
  const rovo = (await import('node:fs')).readFileSync(new URL('../src/rovo.js', import.meta.url), 'utf8');
  assert.doesNotMatch(rovo, /setDisposition|markOpenLeads/);
});

test('a ledger with no suggestions and no blind spot has no leads, so the judge path is unchanged', () => {
  const l = ledger(); delete l.suggestions;
  assert.deepEqual(leadReasons(l, null), []);
});

test('a person on a work item listed as a record is a lead: REC-1\'s PWIT-12 is assigned to the custodian and reported by someone else', () => {
  let l = ledger(); delete l.suggestions;
  const wi = { pageAri: 'ari:cloud:jira:c:issue/12', title: 'PWIT-12, Citizen complaint: long red at 5th and Main', paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-12' }],
    workItem: { key: 'PWIT-12', comments: 3, attachments: 0, people: [{ accountId: 'a', name: 'Alana Grant', role: 'assignee' }, { accountId: 'j', name: 'Jennifer Evans', role: 'reporter' }] } };
  l = mergeRun(l, run, [cand('1'), wi]);
  assert.deepEqual(leadsOf(l).map(({ id, label, via }) => ({ id, label, via })),
    [{ id: 'person:j', label: 'Jennifer Evans', via: 'reporter of PWIT-12, a work item among the records' }]);
  // Named by both routes, the same person is one lead with both reasons.
  l.suggestions = { people: [{ accountId: 'j', name: 'Jennifer Evans', hits: 1, workItems: [{ key: 'PWIT-12' }] }] };
  assert.equal(leadsOf(l).length, 1);
  assert.equal(leadsOf(l)[0].via, 'connected to 1 keyword hit through PWIT-12; reporter of PWIT-12, a work item among the records');
});

test('a null person on a work item record is skipped, so the gate refuses rather than throws', () => {
  const l = ledger();
  const ari = Object.keys(l.records)[0];
  l.records[ari].candidate.workItem = { key: 'PWIT-12', people: [null, { accountId: 'j', name: 'Jennifer Evans', role: 'reporter' }] };
  const ls = leadsOf(l, []);
  assert.ok(ls.some(x => x.id === 'person:j' && /reporter of PWIT-12/.test(x.via)));
  assert.equal(canRespond(l).ok, false);
});
