// Pages reached from a person, not a work item (WAVE-1217 item 5): created, contributed to, or mentioned in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runSearch, browserRunError, emptyFamilies } from '../src/retrieval/run.js';
import { PERSON_QUERIES, personRows, personCandidates } from '../src/retrieval/personpages.js';
import { QUERY_KEYS } from '../src/graph/keys.js';
import { coverageLines, graphLimitLines, notSearchedLine, pathLines, recordPathLines, recordsHeading, overlapCounts } from '../src/ledger/copy.js';
import { rankRecords } from '../src/retrieval/rank.js';
import { buildDraftMessages } from '../src/drafts/prompt.js';
import { KY_EXEMPTIONS } from '../src/ledger/exemptions.js';
import { pathSvg, pathAlt } from '../src/frontend/pathsvg.js';
import { newLedger, mergeRun, mergeKeywordHits } from '../src/ledger/state.js';
import { limitationLines } from '../src/ledger/declaration.js';
import { SAMPLE } from '../src/seed/sample.js';
import { corpusGraph, CLOUD } from './corpusgraph.js';

const corpus = JSON.parse(readFileSync(new URL('../src/seed/corpus.json', import.meta.url)));
const NAMES = Object.keys(PERSON_QUERIES);
const ari = id => `ari:cloud:confluence:${CLOUD}:page/${id}`;
const node = (id, title, over = {}) => ({ __typename: 'ConfluencePage', id: ari(id), pageId: String(id), title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-14T12:00:00Z', status: 'CURRENT', ...over });
const hidden = id => ({ __typename: 'CypherQueryResultNode', id: ari(id), data: null });
const WINDOW = { from: '2026-09-01', to: '2027-02-28' }, TEXT = 'Records about traffic signal timing on Main Street';
const rows = (nodes, relation = 'created', custodian = 'Cassi Owens') => personRows(nodes, { custodian, relation, text: TEXT });
const cands = (parts, known = new Set()) => personCandidates(parts, known, WINDOW);

test('a page is listed when its title shares two words with the request; one word or none is counted', () => {
  const r = cands([rows([node(1, 'Signal timing plan'), node(2, 'Signal cabinet keys'), node(3, 'Lunch menu')]), rows([node(1, 'Signal timing plan'), node(3, 'Lunch menu')], 'mentioned')]);
  assert.deepEqual(r.candidates.map(c => [c.pageId, c.paths]), [['1', [{ custodian: 'Cassi Owens', relation: 'created', via: 'person' }, { custodian: 'Cassi Owens', relation: 'mentioned', via: 'person' }]]]);
  assert.deepEqual([r.listed, r.rest, r.outOfWindow, r.hidden, r.notCurrent], [1, 2, 0, 0, 0], 'each page once, however many queries return it');
});

test('a page a work item already reaches is neither listed again nor counted', () => {
  const r = cands([rows([node(1, 'Signal timing plan'), node(2, 'Lunch menu'), hidden(3)])], new Set(['1', '2', '3']));
  assert.deepEqual([r.candidates.length, r.rest, r.hidden], [0, 0, 0]);
});

test('a matching page outside the dates is counted for its date; an archived one is listed and says so', () => {
  const r = cands([rows([node(1, 'Main Street signal log', { lastUpdatedAt: '2025-05-08T00:00:00Z' }), node(2, 'Signal timing archive', { status: 'ARCHIVED' })])]);
  assert.deepEqual([r.outOfWindow, r.rest, r.candidates.length], [1, 0, 1]);
  assert.deepEqual(recordPathLines(r.candidates[0]), ['Cassi Owens (created), no work item links this page', 'Archived in Confluence']);
});

test("a page the clerk can't open, one that isn't current or archived, and Silcrow's own pages are never listed", () => {
  const r = cands([rows([hidden(5), node(6, 'Signal timing draft', { status: 'TRASHED' }), node(7, 'Search record REC-1, 2026-12-01 10:00:00')])]);
  assert.deepEqual([r.candidates.length, r.hidden, r.notCurrent, r.rest], [0, 1, 1, 0]);
});

// Through the whole search, on the seeded corpus.
const WHO = { custodians: [{ name: 'Cassi Owens', accountId: 'Cassi_Owens' }], from: SAMPLE.from, to: SAMPLE.to, keywordPhrase: SAMPLE.keywordPhrase };
async function search(person, { scope = { ...WHO, personPages: SAMPLE.text }, fail = [], budgetMs = 1e9, now = () => 0 } = {}) {
  const g = corpusGraph(corpus, {}, person);
  const order = [];
  const tgFn = async (op, q, v) => {
    const name = op.split(':')[1]; order.push(name);
    if (fail.includes(name)) return { data: null, errors: [{ message: 'x', extensions: { code: 'GRAPH_DOWN' } }] };
    return g.fn(op, q, v);
  };
  const d = { tgFn, now, cloudId: CLOUD, budgetMs, concurrency: 5 };
  let r = await runSearch(scope, d), calls = 1;
  while (!r.done) { r = await runSearch({ ...scope, personPages: undefined }, d, JSON.parse(JSON.stringify(r.resume))); calls++; }
  return { r, order, calls, refOf: g.refOf };
}
const every = { userCreatedPages: corpus.pages.map(p => p.ref) };

test('the sample request: nobody named Cassi Owens wrote a seeded page, so the records and their paths are what they were', async () => {
  const before = await search({}, { scope: WHO }), after = await search({ userMentionedPages: [node(900, 'PIR - Billing Outage Postmortem', { lastUpdatedAt: '2021-08-08T00:00:00Z' })] });
  assert.equal(before.r.candidates.length, 11);
  assert.deepEqual(after.r.candidates, before.r.candidates);
  assert.deepEqual(after.r.run.coverage.personPages, { listed: 0, rest: 1, hidden: 0, notCurrent: 0, built: 0 });
  assert.equal(after.r.run.coverage.outOfWindow, before.r.run.coverage.outOfWindow);
  assert.ok(!before.order.some(n => NAMES.includes(n)), 'the benchmark and older callers never ask');
  assert.equal('personPages' in before.r.run.coverage, false);
});

test('when the custodian wrote every seeded page, the graph adds only the study and one other page that shares two words', async () => {
  const { r, refOf } = await search(every);
  let l = mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-12-01', scope: WHO }), r.run, r.candidates);
  l = mergeKeywordHits(l, ['P401', 'P405'].map(ref => { const i = corpus.pages.findIndex(p => p.ref === ref); return { pageAri: ari(1001 + i), pageId: String(1001 + i), title: corpus.pages[i].title }; }));
  const recs = Object.values(l.records);
  assert.equal(recordsHeading(recs), 'Records: 13 (graph 13, keyword 2)');
  const added = r.candidates.filter(c => c.paths.every(p => p.via === 'person')).map(c => refOf(c.pageId)).sort();
  assert.deepEqual(added, ['P201', 'P405'], 'P201 is not seeded on a one-person site, so there it is 12');
  assert.equal(overlapCounts(recs).both, 2);
});

test("pages the demo's Build made are no one's work: never listed on a person's path, counted once, through a resume too", async () => {
  const ids = corpus.pages.map((p, i) => String(1001 + i)), scope = { ...WHO, personPages: SAMPLE.text, buildPages: ids };
  const person = { userCreatedPages: [...every.userCreatedPages, node(900, 'Main Street signal timing memo')], userContributedPages: every.userCreatedPages };
  const before = await search({}, { scope: WHO }), { r } = await search(person, { scope });
  assert.deepEqual(r.candidates.filter(c => c.pageId !== '900'), before.r.candidates, 'the seeded records and their paths are what they were');
  assert.deepEqual(r.candidates.find(c => c.pageId === '900').paths, [{ custodian: 'Cassi Owens', relation: 'created', via: 'person' }], 'a page someone wrote is still listed');
  const linked = new Set(before.r.candidates.map(c => c.pageId)), n = r.run.coverage.personPages.built;
  assert.ok(n > 0 && n <= ids.length - linked.size, 'each page once, and none a work item already reaches');
  let t = 0;
  const slow = await search(person, { scope, budgetMs: 3000, now: () => (t += 1000) });
  assert.ok(slow.calls > 1);
  assert.equal(slow.r.run.coverage.personPages.built, n);
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.equal(src.match(/buildPages: await buildPages\(\)/g)?.length, 2, 'the search and the rerun both pass them');
});

test('the new calls start only after every other call, survive a resume, and a failure is reported as not searched', async () => {
  const ok = await search(every), first = ok.order.findIndex(n => NAMES.includes(n));
  assert.ok(ok.order.slice(first).every(n => NAMES.includes(n)));
  assert.equal(ok.order.filter(n => NAMES.includes(n)).length, 3, 'one call per query and custodian for a short list');
  let t = 0;
  const slow = await search(every, { budgetMs: 3000, now: () => (t += 1000) });
  assert.ok(slow.calls > 1);
  assert.deepEqual(slow.r.candidates.map(c => c.pageId).sort(), ok.r.candidates.map(c => c.pageId).sort(), 'the request text is kept in the resume state');
  const bad = await search(every, { fail: ['userMentionedPages'] });
  assert.deepEqual(bad.r.run.coverage.notSearched, [{ query: 'userMentionedPages', custodian: 'Cassi Owens', errors: ['GRAPH_DOWN'] }]);
  assert.equal(bad.r.candidates.length, ok.r.candidates.length);
  const none = await search(every, { fail: NAMES });
  assert.equal('personPages' in none.r.run.coverage, false, 'no count when none of the three answered');
  assert.equal(notSearchedLine({ query: 'userMentionedPages', custodian: 'Cassi Owens', errors: [] }), 'Not searched: pages that mention Cassi Owens (the query failed; press Search the graph to try again).');
  assert.match(notSearchedLine({ query: 'userCreatedPages', custodian: 'Cassi Owens', errors: [] }), /pages Cassi Owens created/);
  assert.match(notSearchedLine({ query: 'userContributedPages', custodian: 'Cassi Owens', errors: [] }), /pages Cassi Owens contributed to/);
});

test('an empty answer is never a checked zero', async () => {
  const { r } = await search({});
  assert.ok(r.run.coverage.limits.empty.includes('personPages'));
  assert.ok(graphLimitLines({ from: '2026-09-01', to: '2026-11-01', on: '2026-11-26', empty: ['personPages'] })[0].startsWith('The graph returned nothing for pages the custodians created, contributed to or are mentioned in.'));
  const q = (opName, rows) => ({ opName, rows, errors: [] });
  assert.deepEqual(emptyFamilies([q('atlassianUserAssignedJiraWorkItems', 0), q('assignedToLinkingPages', 0), ...NAMES.map(n => q(n, 0))]), ['workItems', 'personPages'], 'these do not start from work items, so they are named on their own');
});

test('the coverage box says what was followed and what was not listed, in the singular and the plural', () => {
  const line = personPages => coverageLines({ workItems: 1, unreadable: [], notSearched: [], personPages }).filter(l => /mentioned in|not current or archived/.test(l));
  const z = { listed: 0, rest: 0, hidden: 0, notCurrent: 0 }, LEAD = 'Pages the custodians created, contributed to or are mentioned in, where no work item links the page: ';
  assert.deepEqual(line({ ...z, rest: 15 }), [LEAD + '0 listed. 15 others are not listed, because their titles share fewer than two words with the request.']);
  assert.deepEqual(line({ ...z, listed: 1, rest: 1 }), [LEAD + '1 listed. 1 other is not listed, because its title shares fewer than two words with the request.']);
  assert.deepEqual(line({ ...z, listed: 2, hidden: 1, notCurrent: 1 }), [LEAD + '2 listed. 1 more you cannot open. 1 more is not current or archived in Confluence, so it is not listed.']);
  assert.deepEqual(line({ ...z, built: 17 }), [LEAD + "0 listed. 17 others were made by Silcrow's demo Build, not written by a custodian, so they are not listed."]);
  assert.deepEqual(line({ ...z, built: 1 }), [LEAD + "0 listed. 1 other was made by Silcrow's demo Build, not written by a custodian, so it is not listed."]);
  assert.deepEqual(line(z), [LEAD + '0 listed.']);
  assert.deepEqual(line(undefined), []);
});

test('a browser-run search is checked for the new fields', async () => {
  const { r } = await search(every), p = { candidates: r.candidates, graphItems: r.graphItems, run: r.run };
  assert.equal(browserRunError(p), null);
  for (const bad of [{ listed: -1 }, { rest: 'x' }, { hidden: null }, { built: 1.5 }]) assert.match(browserRunError({ ...p, run: { ...r.run, coverage: { ...r.run.coverage, personPages: { ...r.run.coverage.personPages, ...bad } } } }), /coverage statement/);
  assert.match(browserRunError({ ...p, candidates: [{ ...r.candidates[0], archived: 'yes' }] }), /record/);
});

const PERSON = { custodian: 'Cassi Owens', relation: 'mentioned', via: 'person' }, ITEM = { custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', workItemSummary: 'Retime signals', via: 'content_link' };
test('path lines, drafts, order and picture: a person path never invents a work item, and work item output is unchanged', () => {
  assert.deepEqual(pathLines([PERSON, { ...PERSON, relation: 'created' }], 'T'), ['Cassi Owens (created, mentioned), no work item links this page']);
  assert.deepEqual(pathLines([ITEM], 'T'), ['Cassi Owens (assigned), PWIT-11, linked from, T']);
  const user = paths => buildDraftMessages({ requestText: 'r', record: { title: 'T', text: 'x', kind: 'page' }, paths, sharesWords: true, exemptions: KY_EXEMPTIONS })[1].content;
  assert.ok(user([PERSON, { ...PERSON, relation: 'created' }]).includes('<<<PATHS\nFound through Cassi Owens, who created it and is mentioned in it. No work item links it.\nPATHS>>>'));
  assert.ok(user([ITEM]).includes("<<<PATHS\nFound through Cassi Owens's work item PWIT-11 'Retime signals' (assigned)\nPATHS>>>"));
  const recs = [{ id: 'a', title: 'Signal timing', keyword: true, paths: [PERSON] }, { id: 'b', title: 'Lunch', paths: [PERSON] }];
  assert.equal(rankRecords('signal timing', recs).find(x => x.id === 'b').score, 0, 'two person paths are not two pages on one work item');
  const rec = paths => ({ candidate: { title: 'Signal timing', paths } });
  assert.doesNotMatch(pathSvg([rec([PERSON])], ['Cassi Owens']), /undefined/);
  assert.equal(pathAlt([rec([PERSON])]), "The request's path: 1 record reached from the custodians, 0 found only by the keyword search.");
});

test('the search declaration names the rule when these queries ran', () => {
  const l = personPages => ({ scope: WHO, runs: [{ queries: [], coverage: { ...(personPages && { personPages }) } }] });
  const has = x => limitationLines(l(x)).some(s => s.startsWith('Pages reached only through a person: '));
  assert.equal(has({ listed: 1, rest: 2, hidden: 0, notCurrent: 0 }), true);
  assert.equal(has(null), false);
});

test('a sent request reruns with the queries it was sealed with, and only those', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8'), rerun = src.slice(src.indexOf("resolver.define('rerun'"), src.indexOf('// Records docket'));
  assert.match(rerun, /personPages: sealed\.queryKeys\?\.userCreatedPages \? ledger\.requestText \|\| '' : undefined/);
  assert.doesNotMatch(rerun, /runSearch\(sealed\.scope/);
  const bench = src.slice(src.indexOf("resolver.define('benchmark'"), src.indexOf('// ---------- Drafts eval'));
  assert.doesNotMatch(bench, /personPages/, 'the published benchmark never asks');
});

test('seventeen persisted queries, each with a registered key, and the docs say so', () => {
  const keys = Object.values(QUERY_KEYS), read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.equal(keys.length, 17);
  assert.equal(new Set(keys).size, 17);
  for (const k of keys) assert.match(k, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  for (const f of ['README.md', 'docs/devpost.md', 'docs/architecture.md']) assert.doesNotMatch(read(f), /fourteen persisted|fifteen persisted|sixteen (graph |teamwork graph )?quer/i, f);
  for (const n of Object.keys(QUERY_KEYS)) assert.ok(read('cypher/queries.md').includes(n), n);
});
