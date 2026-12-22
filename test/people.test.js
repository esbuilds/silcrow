import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suggestPeople, accountIds, accountIdOf, PEOPLE_QUERIES, suggestionNote, SUGGESTION_NOTE } from '../src/retrieval/people.js';
import { scopeError } from '../src/ledger/state.js';
import { modelPeople } from '../eval/people/model.mjs';
import { renderLogPage } from '../src/ledger/logpage.js';
import { newLedger } from '../src/ledger/state.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const recorded = [...load('../eval/results/2026-11-14-labels.json').requests, ...load('../eval/results/2026-11-14-heldout.json').requests];

// Graph result nodes as customQuery returns them: a column per RETURN variable, each a node with id and data.
const user = acc => ({ id: `ari:cloud:identity::user/${acc}`, data: { __typename: 'AtlassianUser' } });
const item = (key, n) => ({ id: `ari:cloud:jira:c:issue/${n}`, data: { __typename: 'JiraWorkItem', key, summary: `Summary ${key}` } });
const hidden = n => ({ id: `ari:cloud:jira:c:issue/${n}`, data: null });
const row = (i, u) => ({ columns: [{ key: 'i', value: i }, { key: 'u', value: u }] });
const page = (id, title) => ({ pageAri: `ari:cloud:confluence:c:page/${id}`, title });
const traced = (p, relation, nodes, errors = []) => ({ page: p, relation, nodes, errors });
const NAMES = { 'acc-cassi': 'Cassi Owens', 'acc-ryan': 'Ryan Lee' };
const SCOPE = { custodians: [], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };

test('recovers 8 of 10 labeled custodians and 3 of 3 held-out from the recorded keyword hits, suggesting nobody else', () => {
  const m = modelPeople(corpus, load('../eval/labels.json'), recorded);
  assert.deepEqual({ found: m.found, of: m.of, extra: m.extra }, { found: 8, of: 10, extra: 0 });
  const h = modelPeople(corpus, load('../eval/heldout.json'), recorded);
  assert.deepEqual({ found: h.found, of: h.of, extra: h.extra }, { found: 3, of: 3, extra: 0 });
  // The two the model misses: R2's Alana Grant and R5's Jennifer Evans are on no work item a keyword hit links.
  assert.deepEqual(m.rows.filter(r => r.missed.length).map(r => `${r.id}:${r.missed}`), ['R2:Alana Grant', 'R5:Jennifer Evans']);
  // R4 is the sample request: its keyword hits lead to Cassi Owens through W11.
  assert.deepEqual(m.rows.find(r => r.id === 'R4').people, [{ name: 'Cassi Owens', workItems: ['W11'] }]);
});

test('a person is named with the work item that connects them, counted per keyword hit', () => {
  const plan = page('401', 'Main Street signal timing plan');
  const notes = page('402', 'Corridor notes');
  const r = suggestPeople([
    traced(plan, 'assigned', [row(item('PWIT-11', 11), user('acc-cassi'))]),
    traced(plan, 'reported', [row(item('PWIT-11', 11), user('acc-cassi'))]),
    traced(notes, 'assigned', [row(item('PWIT-12', 12), user('acc-cassi')), row(item('PWIT-21', 21), user('acc-ryan'))]),
    traced(notes, 'reported', []),
  ], NAMES, SCOPE);
  assert.deepEqual(r.people.map(p => [p.name, p.hits, p.workItems.map(w => `${w.key} ${w.relations.join('+')}`)]), [
    ['Cassi Owens', 2, ['PWIT-11 assigned+reported', 'PWIT-12 assigned']],
    ['Ryan Lee', 1, ['PWIT-21 assigned']],
  ]);
  assert.deepEqual(r.people[0].pages, ['Main Street signal timing plan', 'Corridor notes']);
  assert.equal(r.people[0].inScope, false);
  assert.deepEqual(r.unlinked, []);
});

test('a page with no linking work item yields no person', () => {
  const study = page('405', 'Main Street signal timing study');
  const r = suggestPeople([traced(study, 'assigned', []), traced(study, 'reported', [])], NAMES, SCOPE);
  assert.deepEqual(r.people, []);
  assert.deepEqual(r.unlinked, ['Main Street signal timing study']);
});

test('an unreadable work item is counted and its assignee is not named', () => {
  const p = page('9', 'Budget memo');
  const t = [traced(p, 'assigned', [row(hidden(77), user('acc-ryan')), row(item('PWIT-11', 11), user('acc-cassi'))]), traced(p, 'reported', [row(hidden(77), user('acc-ryan'))])];
  const r = suggestPeople(t, NAMES, SCOPE);
  assert.deepEqual(r.people.map(x => x.name), ['Cassi Owens']);
  assert.equal(r.unreadable, 1, 'one work item, counted once across both queries');
  assert.ok(!accountIds(t).includes('acc-ryan'), 'nobody is looked up through a work item the clerk cannot read');
  assert.ok(!JSON.stringify(r).includes('acc-ryan'));
});

test('a failed query is said, not dropped; a person with no readable name is counted, not shown', () => {
  const p = page('9', 'Budget memo');
  const r = suggestPeople([
    traced(p, 'assigned', [], ['INTERNAL_SERVER_ERROR']),
    traced(p, 'reported', [row(item('PWIT-5', 5), user('acc-bot'))]),
  ], NAMES, SCOPE);
  assert.deepEqual(r.untraced, ['Budget memo']);
  assert.deepEqual(r.unlinked, [], 'a page with a failed query is not called unlinked');
  assert.deepEqual(r.people, []);
  assert.equal(r.unnamed, 1);
});

test('people already in the scope are marked, not offered again', () => {
  const p = page('401', 'Main Street signal timing plan');
  const r = suggestPeople([traced(p, 'assigned', [row(item('PWIT-11', 11), user('acc-cassi'))])], NAMES,
    { ...SCOPE, custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }] });
  assert.equal(r.people[0].inScope, true);
});

test('accountIdOf reads the account id from a user ARI and nothing else', () => {
  assert.equal(accountIdOf('ari:cloud:identity::user/712020:abc'), '712020:abc');
  assert.equal(accountIdOf('ari:cloud:jira:c:issue/1'), null);
  assert.equal(accountIdOf(undefined), null);
});

test('saveScope with no custodian and no phrase is refused; a phrase alone is accepted', () => {
  assert.match(scopeError('2026-11-16', { custodians: [], from: '2026-09-01', to: '2027-02-28', keywordPhrase: ' ' }), /custodian/);
  assert.equal(scopeError('2026-11-16', SCOPE), null);
  assert.equal(scopeError('2026-11-16', { ...SCOPE, keywordPhrase: '', custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }] }), null);
  assert.match(scopeError('nope', SCOPE), /date/);
  assert.match(scopeError('2026-11-16', { ...SCOPE, from: '2027-03-01' }), /date range/);
  assert.match(scopeError('2026-11-16', undefined), /custodian/);
});

// search and suggestCustodians in src/index.js import Forge, so they cannot run here.
const resolverBody = name => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf(`resolver.define('${name}'`);
  assert.notEqual(start, -1, `${name} resolver missing`);
  return src.slice(start, src.indexOf('resolver.define(', start + 1));
};

test('search still refuses without a custodian; suggestCustodians never searches or changes the scope', () => {
  assert.match(resolverBody('search'), /custodians\?\.length\) return \{ error:/);
  const s = resolverBody('suggestCustodians');
  for (const w of ['runSearch', 'saveScope', 'scope:', "'POST'", "'PUT'"]) assert.ok(!s.includes(w), `suggestCustodians contains ${w}`);
  assert.ok(s.includes('PEOPLE_QUERIES'));
});

test('the log page lists the people queries and who the clerk added from them', () => {
  const l = {
    ...newLedger({ requestKey: 'REC-2', received: '2026-11-16', scope: { ...SCOPE, custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }] } }),
    suggestions: {
      at: '2026-11-16T15:00:00Z', traced: 2, hits: 2,
      queries: [{ opName: PEOPLE_QUERIES.assigned, page: 'Main Street signal timing plan', rows: 1, errors: [] }, { opName: PEOPLE_QUERIES.reported, page: 'Main Street signal timing plan', rows: 1, errors: [] }],
      people: [{ name: 'Cassi Owens', accountId: 'acc-cassi', hits: 1, inScope: false, workItems: [{ key: 'PWIT-11', relations: ['assigned'] }] }],
      unlinked: ['Main Street signal timing study'], untraced: [], unreadable: 0, unnamed: 0,
    },
  };
  const h = renderLogPage(l, { agency: 'A', today: '2026-11-20' });
  for (const s of ['pageToAssignees', 'pageToReporters', 'Cassi Owens', 'PWIT-11', 'Added to the scope by the clerk', 'Main Street signal timing study'])
    assert.ok(h.includes(s), s);
  assert.ok(!renderLogPage({ ...l, suggestions: undefined }, { agency: 'A', today: '2026-11-20' }).includes('pageToAssignees'));
});

test('a keyword-only search saves the request text, so drafts that start after it see the request', () => {
  const k = resolverBody('keywordSearch');
  assert.ok(k.includes('readRequestText(context)'), 'keywordSearch reads the request text');
  assert.match(k, /requestText \}\);\s*\}\);/, 'keywordSearch saves requestText with its hits');
});

test('the People box says nothing is searched only while the saved scope has no custodian', () => {
  assert.equal(SUGGESTION_NOTE, 'A suggestion is not a scope. Nothing is searched until you add a person and save the scope.');
  assert.equal(suggestionNote([]), SUGGESTION_NOTE);
  assert.equal(suggestionNote(undefined), SUGGESTION_NOTE, 'a scope saved before custodians were stored');
  assert.equal(suggestionNote([{ accountId: 'acc-cassi', name: 'Cassi Owens' }]), null, 'a person is in the saved scope, so the graph can be searched');
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.ok(panel.includes('{suggestionNote(saved) && <Text>{suggestionNote(saved)}</Text>}'), 'the panel shows the line through suggestionNote');
  assert.ok(!panel.includes('Nothing is searched until'), 'the panel no longer prints the line on its own');
});
