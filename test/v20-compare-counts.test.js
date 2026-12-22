// Compare searches (src/ledger/compare.js): which search found each page and what the clerk did with it. The sample runs
// the real graph search over the seeded corpus, so 1, 1 and 10 come from the corpus and not from this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runSearch } from '../src/retrieval/run.js';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure } from '../src/ledger/state.js';
import { answerKey, keyTitles } from '../src/ledger/answerkey.js';
import { keywordCql } from '../src/ledger/copy.js';
import { SAMPLE } from '../src/seed/sample.js';
import { QUERY_KEYS } from '../src/graph/keys.js';
import { compareSearches } from '../src/ledger/compare.js';
import { corpusGraph, CLOUD } from './corpusgraph.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const corpus = json('../src/seed/corpus.json'), labels = json('../eval/labels.json');
const AT = '2026-12-17T15:00:00.000Z';
const numbers = c => c.rows.map(r => [r.label, r.pages, r.released, r.withheld, r.notResponsive, r.open]);

// A small ledger, searched by hand. graph and kw are page ids; run and keywordRun take overrides.
const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal timing' };
const ari = n => `ari:cloud:confluence:c1:page/${n}`;
const path = { custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'FX-1', via: 'content_link' };
const page = n => ({ pageAri: ari(n), pageId: String(n), title: `Page ${n}`, webUrl: `https://x/${n}`, lastUpdatedAt: '2026-11-14T12:00:00Z', paths: [path] });
const runOf = (graph, over = {}) => ({ at: AT, by: 'clerk', found: graph.map(ari), queries: [{ opName: 'assignedToLinkingPages', params: { userId: 'ari:cloud:identity::user/a1' }, custodian: 'Cassi Owens', errors: [] }],
  coverage: { limits: { from: scope.from, to: scope.to }, partial: [] }, ...over });
const keyword = (l, kw, over = {}) => ({ ...mergeKeywordHits(l, kw.map(n => { const { paths, ...h } = page(n); return h; })), keywordRun: { cql: keywordCql(scope.keywordPhrase), at: AT, hits: kw.length, by: 'clerk', ...over } });
const ledger = ({ graph = [1, 2], kw = [2, 3], run, kwRun, extra = [] } = {}) =>
  keyword(mergeRun(newLedger({ requestKey: 'FX-9', received: '2026-12-01', scope }), runOf(graph, run), [...graph.map(page), ...extra]), kw, kwRun);

async function sample() {
  const g = corpusGraph(corpus);
  const s = { custodians: [{ name: SAMPLE.custodian, accountId: SAMPLE.custodian.replace(/ /g, '_') }], from: SAMPLE.from, to: SAMPLE.to, keywordPhrase: SAMPLE.keywordPhrase };
  // The sample has no older records system connected, so that one query answers no rows.
  const none = { data: { customQuery: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } } } };
  const tgFn = async (op, q, v) => (v.queryKey === QUERY_KEYS.connectorDocuments ? none : g.fn(op, q, v));
  const r = await runSearch(s, { tgFn, cloudId: CLOUD, now: () => Date.parse(AT), budgetMs: 1e9, concurrency: 5 });
  assert.equal(r.done, true);
  let l = mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-12-01', scope: s }), { ...r.run, by: 'clerk', found: r.candidates.map(c => c.pageAri) }, r.candidates);
  const hits = ['P401', 'P405'].map(ref => { const n = 1001 + corpus.pages.findIndex(p => p.ref === ref);
    return { pageAri: ari(n), pageId: String(n), title: corpus.pages[n - 1001].title, webUrl: `https://x/${n}`, lastUpdatedAt: '2026-11-14T12:00:00Z' }; });
  l = { ...mergeKeywordHits(l, hits), keywordRun: { cql: keywordCql(s.keywordPhrase), at: AT, hits: 2, by: 'clerk' } };
  const { keyed } = answerKey({ records: l.records, titles: keyTitles(labels, corpus), ran: { graph: true, keyword: true } });
  return { l, keyed, byTitle: t => Object.keys(l.records).find(a => l.records[a].candidate.title === t) };
}

test('the seeded sample before decisions: 1, 1 and 10 pages, and 1, 1 and 2 of them on the key', async () => {
  const { l, keyed } = await sample();
  const c = compareSearches(l, { keyed });
  assert.deepEqual(numbers(c), [['Only keywords', 1, 0, 0, 0, 1], ['Both', 1, 0, 0, 0, 1], ['Only Teamwork Graph', 10, 0, 0, 0, 10]]);
  assert.deepEqual(c.rows.map(r => r.key), [1, 1, 2]);
  assert.deepEqual(c.rows[0].list.map(p => p.title), ['Main Street signal timing study']);
  assert.deepEqual(c.rows[1].list.map(p => p.title), ['Main Street signal timing plan']);
  assert.deepEqual(c.rows.flatMap(r => r.list.map(p => p.ari)).sort(), Object.keys(l.records).sort(), 'every page in the panel is in exactly one row');
  assert.deepEqual(c.notes, []);
});

test('the seeded sample after decisions: the graph-only row is 1 released, 1 withheld, 8 not responsive', async () => {
  const { l: start, keyed, byTitle } = await sample();
  let l = start;
  for (const a of Object.keys(l.records)) l = setRelevance(l, a, keyed.includes(a), 'reason');
  for (const t of ['Main Street signal timing study', 'Main Street signal timing plan', 'Corridor retiming field notes']) l = setDisclosure(l, byTitle(t), true);
  l = setDisclosure(l, byTitle('Complaint reply draft, 5th and Main'), false, '61.878(1)(i)', 'A draft that was never adopted.');
  assert.deepEqual(numbers(compareSearches(l, { keyed })), [['Only keywords', 1, 1, 0, 0, 0], ['Both', 1, 1, 0, 0, 0], ['Only Teamwork Graph', 10, 1, 1, 8, 0]]);
});

test('a page marked responsive with no release or withhold decision is still to decide', () => {
  const l = setRelevance(ledger(), ari(1), true, 'reason');
  assert.deepEqual(numbers(compareSearches(l))[2], ['Only Teamwork Graph', 1, 0, 0, 0, 1]);
});

test('no key column without a key, or when two listed pages share a keyed title', () => {
  assert.ok(compareSearches(ledger()).rows.every(r => !('key' in r)));
  const l = ledger();
  l.records[ari(1)].candidate.title = l.records[ari(2)].candidate.title;
  const c = compareSearches(l, { keyed: [ari(1), ari(2)] });
  assert.ok(c.rows.every(r => !('key' in r)));
  assert.equal(c.rows.reduce((n, r) => n + r.pages, 0), 3, 'pages with the same title are counted by id');
});

test('work items, files, whiteboards and email are never counted, and alone they make no table', () => {
  const extra = [{ ...page(20), workItem: { key: 'FX-1' } }, { ...page(21), paths: [], file: { taskKey: 'FX-2' } }, { ...page(22), form: 'whiteboard' }, { ...page(23), form: 'message' }];
  assert.deepEqual(compareSearches(ledger({ extra })).rows.map(r => r.pages), [1, 1, 1]);
  assert.equal(compareSearches(ledger({ graph: [], kw: [], extra })), null);
});

test('a page reached by several paths is one page, and searches with no overlap leave Both at 0', () => {
  const l = ledger({ graph: [1], kw: [3] });
  l.records[ari(1)].candidate.paths.push({ ...path, relation: 'reported' });
  assert.deepEqual(compareSearches(l).rows.map(r => r.pages), [1, 0, 1]);
});

test('a page the last graph search no longer reached counts as a keyword find only, whatever paths it kept', () => {
  let l = ledger({ graph: [1, 2], kw: [2, 3] });
  l = mergeRun(l, runOf([1]), [page(1)]);
  assert.ok(l.records[ari(2)].candidate.paths.length && l.records[ari(2)].stillFound, 'the old path is still on the record');
  assert.deepEqual(compareSearches(l).rows.map(r => r.pages), [2, 0, 1]);
});

test('a listed page neither search finds now is left out, and a note says so', () => {
  const c = compareSearches(mergeRun(ledger({ graph: [1, 4], kw: [3] }), runOf([1]), [page(1)]));
  assert.deepEqual(c.rows.map(r => r.pages), [1, 0, 1]);
  assert.deepEqual(c.notes, ["1 page on the list isn't counted, because neither search finds it now."]);
});

test('notes say when the searches ran on different days and when a keyword page falls outside the dates', () => {
  const l = ledger({ kwRun: { at: '2026-12-10T15:00:00.000Z' } });
  l.records[ari(3)].candidate.lastUpdatedAt = '2026-01-05T12:00:00Z';
  assert.deepEqual(compareSearches(l).notes, [
    '1 page only keywords found was last changed outside the scope\'s dates. The graph search leaves those out and the keyword search doesn\'t.',
    'The searches ran on different days (graph 2026-12-17, keywords 2026-12-10), so a page added or changed in between can show under only one of them.',
  ]);
});

const reason = (l, o) => { const c = compareSearches(l, o); assert.ok(!c.rows, 'no numbers beside a reason'); return c.reason; };

test('no numbers until both searches have finished', () => {
  const none = newLedger({ requestKey: 'FX-9', received: '2026-12-01', scope });
  assert.equal(compareSearches(none), null);
  assert.equal(reason(mergeRun(none, runOf([1]), [page(1)])), "No comparison yet. The keyword search hasn't finished on this request.");
  assert.equal(reason(keyword(none, [3])), "No comparison yet. The Teamwork Graph search hasn't finished on this request.");
});

test('no numbers when a search was incomplete', () => {
  const bad = { queries: [...runOf([]).queries, { opName: 'pageByAri', errors: ['x'] }] };
  assert.equal(reason(ledger({ run: bad })), 'No comparison. 1 graph query failed, so the graph side is incomplete. Run both searches again.');
  assert.equal(reason(ledger({ run: { coverage: { ...runOf([]).coverage, partial: [{}, {}] } } })), 'No comparison. 2 graph queries failed, so the graph side is incomplete. Run both searches again.');
  assert.match(reason(ledger({ kwRun: { more: true } })), /^No comparison\. The phrase matches more pages than one keyword search reads/);
  assert.match(reason(ledger({ kwRun: { hits: 100 } })), /^No comparison\. The phrase matches more pages/);
  assert.equal(reason(ledger(), { index: 'none' }), "No comparison yet. Confluence hasn't indexed the new pages, so the keyword side is incomplete.");
  assert.match(reason(ledger(), { index: 'some' }), /^No comparison yet\. Confluence has indexed only some of the new pages, so the keyword side is incomplete/);
  assert.match(reason(ledger(), { index: 'unchecked' }), /^No comparison\. .*couldn't check/);
  assert.match(reason(ledger(), { index: 'old' }), /^No comparison\. An earlier version of Silcrow/);
});

test('no numbers when the scope a search used has changed since, and the reason names that search', () => {
  const change = s => ({ ...ledger(), scope: { ...scope, ...s } });
  const line = who => `No comparison. The scope changed after ${who} ran. Run both searches again.`;
  assert.equal(reason(change({ keywordPhrase: 'other words' })), line('the keyword search'));
  assert.equal(reason(change({ from: '2026-08-01' })), line('the graph search'));
  assert.equal(reason(change({ custodians: [...scope.custodians, { name: 'B', accountId: 'b2' }] })), line('the graph search'));
  assert.equal(reason(change({ custodians: [{ name: 'B', accountId: 'b2' }] })), line('the graph search'));
  assert.equal(reason(change({ to: '2027-03-01', keywordPhrase: 'other words' })), line('both searches'));
});

test('no numbers when different people searched, or when an old request kept too little to compare', () => {
  assert.match(reason(ledger({ kwRun: { by: 'someone-else' } })), /^No comparison\. Two people ran these searches/);
  const old = /^No comparison\. An earlier version of Silcrow ran these searches/;
  assert.match(reason(ledger({ run: { by: undefined } })), old);
  assert.match(reason(ledger({ run: { coverage: {} } })), old);
  const one = ledger({ run: { found: undefined } });
  assert.deepEqual(compareSearches(one).rows.map(r => r.pages), [1, 1, 1], 'one saved run needs no list: every path came from it');
  assert.match(reason(mergeRun(one, runOf([1], { found: undefined }), [page(1)])), old);
});

test('on a sent request the reason never tells the clerk to search again', () => {
  const l = { ...ledger(), scope: { ...scope, from: '2026-08-01' }, responded: { at: AT } };
  assert.equal(reason(l), 'No comparison. The scope changed after the graph search ran.');
});
