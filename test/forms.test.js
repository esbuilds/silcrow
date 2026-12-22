import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runSearch, browserRunError } from '../src/retrieval/run.js';
import { formRecords, FORM_QUERIES, formCandidates, formLink } from '../src/retrieval/forms.js';
import { QUERY_KEYS } from '../src/graph/keys.js';
import { notSearchedLine, coverageLines, recordPathLines, FORM_NO_ATTACH, FORM_NO_LINK, FORM_BY_HAND } from '../src/ledger/copy.js';
import { newLedger, mergeRun, setRelevance, setDisclosure, canRespond } from '../src/ledger/state.js';
import { releasedRecords, attachmentNames, sendCapError, renderLetter } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { pathSvg } from '../src/frontend/pathsvg.js';
import { corpusGraph, CLOUD } from './corpusgraph.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const WINDOW = { from: '2026-09-01', to: '2027-02-28' };
const wb = (id, at = '2026-11-20T10:00:00Z') => ({ __typename: 'ConfluenceWhiteboard', id: `ari:cloud:confluence:${CLOUD}:whiteboard/${id}`, whiteboardId: id, title: `Board ${id}`, lastUpdatedAt: at });
const db = (id, at = '2026-11-20T10:00:00Z') => ({ __typename: 'ConfluenceDatabase', id: `ari:cloud:confluence:${CLOUD}:database/activation/abc/${id}`, databaseId: id, title: `Log ${id}`, lastUpdatedAt: at });

test('forms: created and contributed merge into one record per whiteboard or database, paths de-duplicated', () => {
  const rows = [
    { custodian: 'Cassi Owens', relation: 'created', n: wb('1') },
    { custodian: 'Cassi Owens', relation: 'contributed', n: wb('1') },
    { custodian: 'Cassi Owens', relation: 'contributed', n: wb('1') },
    { custodian: 'Ryan Lee', relation: 'contributed', n: wb('1') },
    { custodian: 'Ryan Lee', relation: 'created', n: db('7') },
    { custodian: 'Ryan Lee', relation: 'created', n: { __typename: 'CypherQueryResultNode', id: 'x', data: null } },
  ];
  const { records, outOfWindow } = formRecords(rows, WINDOW);
  assert.equal(outOfWindow, 0);
  assert.deepEqual(records.map(r => [r.kind, r.contentId, r.title]), [['whiteboard', '1', 'Board 1'], ['database', '7', 'Log 7']]);
  assert.deepEqual(records[0].paths, [{ custodian: 'Cassi Owens', relation: 'created' }, { custodian: 'Cassi Owens', relation: 'contributed' }, { custodian: 'Ryan Lee', relation: 'contributed' }]);
});

test('forms: kept when lastUpdatedAt falls in the scope dates, the same test as pages; the rest are counted', () => {
  const rows = ['2026-08-31T23:00:00Z', '2026-09-01T00:00:00Z', '2027-02-28T23:59:00Z', '2027-03-01T00:00:00Z', null]
    .map((at, i) => ({ custodian: 'A', relation: 'created', n: wb(String(i), at) }));
  const { records, outOfWindow } = formRecords(rows, WINDOW);
  assert.deepEqual(records.map(r => r.contentId), ['1', '2']);
  assert.equal(outOfWindow, 3);
});

test('benchmark: with the whiteboard and database queries answering nothing, every labeled and held-out run finds exactly the recorded graph pages', async () => {
  const corpus = load('../src/seed/corpus.json');
  const recorded = [...load('../eval/results/2026-11-14-labels.json').requests, ...load('../eval/results/2026-11-14-heldout.json').requests];
  for (const label of [...load('../eval/labels.json'), ...load('../eval/heldout.json')]) {
    const g = corpusGraph(corpus);
    const scope = { ...label.scope, custodians: label.scope.custodians.map(name => ({ name, accountId: g.acct(name).split('/').pop() })) };
    const r = await runSearch(scope, { tgFn: g.fn, now: Date.now, cloudId: CLOUD, budgetMs: 60000, concurrency: 5 });
    assert.ok(r.done);
    const rec = recorded.find(x => x.requestId === label.id);
    assert.deepEqual(r.candidates.map(c => g.refOf(c.pageId)).sort(), [...rec.graph].sort(), label.id);
    assert.equal(r.run.coverage.workItems, rec.workItems, label.id);
    assert.deepEqual(r.run.forms, { records: [], outOfWindow: 0 });
    assert.deepEqual(r.run.coverage.notSearched, []);
    assert.equal(g.calls.filter(n => n in FORM_QUERIES).length, 4 * label.scope.custodians.length);
  }
});

test('forms found by the search stay out of the records to decide, and the browser check accepts them', async () => {
  const g = corpusGraph({ workItems: [], pages: [] });
  const fn = async (op, q, v) => (v.queryKey === QUERY_KEYS.userCreatedWhiteboards
    ? { data: { customQuery: { edges: [{ node: { columns: [{ key: 'w', value: { __typename: 'CypherQueryResultNode', id: 'x', data: wb('10321921') } }] } }], pageInfo: { hasNextPage: false } } } }
    : g.fn(op, q, v));
  const r = await runSearch({ custodians: [{ name: 'Jordan', accountId: 'e1' }], ...WINDOW }, { tgFn: fn, now: Date.now, cloudId: CLOUD, budgetMs: 60000, concurrency: 5 });
  assert.deepEqual(r.candidates, []);
  assert.deepEqual(r.run.forms.records.map(x => [x.kind, x.contentId, x.paths]), [['whiteboard', '10321921', [{ custodian: 'Jordan', relation: 'created' }]]]);
  assert.equal(browserRunError(JSON.parse(JSON.stringify(r))), null);
  const bad = JSON.parse(JSON.stringify(r)); bad.run.forms.records[0].ari = 'ari:cloud:confluence:c1:page/1';
  assert.match(browserRunError(bad), /whiteboard or database in the wrong shape/);
});

test('a failed whiteboard or database query reads in the clerk\'s words', () => {
  assert.equal(notSearchedLine({ query: 'userContributedDatabases', custodian: 'Cassi Owens', errors: ['GRAPH_DOWN'] }),
    'Not searched: databases Cassi Owens contributed to (the query failed; press Search the graph to try again).');
});

// A request with one page and one whiteboard, both marked responsive.
const PAGE = { pageAri: `ari:cloud:confluence:${CLOUD}:page/5`, pageId: '5', title: 'Snow route memo', webUrl: 'https://x/wiki/spaces/S/pages/5', lastUpdatedAt: '2026-11-20T10:00:00Z', paths: [{ custodian: 'Jordan', relation: 'assigned', workItemKey: 'PW-1', workItemSummary: 'Snow routes', via: 'content_link' }] };
const [BOARD] = formCandidates({ records: formRecords([{ custodian: 'Jordan', relation: 'created', n: wb('10321921') }, { custodian: 'Jordan', relation: 'contributed', n: wb('10321921') }], WINDOW).records });
function decided() {
  let l = newLedger({ requestKey: 'REC-9', received: '2026-12-01', scope: { custodians: [{ name: 'Jordan', accountId: 'e1' }], ...WINDOW } });
  l = mergeRun(l, { at: '2026-12-03T00:00:00Z', queries: [], coverage: { workItems: 1, unreadable: [], notSearched: [], forms: { kept: 1, outOfWindow: 0 } } }, [PAGE, BOARD]);
  for (const a of [PAGE.pageAri, BOARD.pageAri]) l = setRelevance(l, a, true, 'About snow routes');
  return setDisclosure(l, PAGE.pageAri, true);
}

test('forms: a whiteboard becomes a record with no page id or link, and its path line names the custodian and kind', () => {
  assert.deepEqual({ ...BOARD, paths: BOARD.paths.length }, { pageAri: `ari:cloud:confluence:${CLOUD}:whiteboard/10321921`, form: 'whiteboard', contentId: '10321921', title: 'Board 10321921', webUrl: null, lastUpdatedAt: '2026-11-20T10:00:00Z', paths: 2 });
  assert.deepEqual(recordPathLines(BOARD), ['Jordan (created, contributed), whiteboard']);
  assert.equal(formCandidates({ records: [{ ...formRecords([{ custodian: 'A', relation: 'created', n: { ...db('3'), title: null } }], WINDOW).records[0] }] })[0].title, 'Untitled database');
});

test('forms: never released as a file; provided by hand or withheld, with an exemption', () => {
  const l = decided();
  assert.throws(() => setDisclosure(l, BOARD.pageAri, true), /can't be attached\. Provide it by hand or withhold it\./);
  assert.throws(() => setDisclosure(l, BOARD.pageAri, true, '61.878(1)(a)', 'x', ['Elm'], true), /can't be redacted here/);
  assert.throws(() => setDisclosure(l, PAGE.pageAri, true, null, null, [], true), /Only a whiteboard, database or email is provided by hand/);
  assert.equal(canRespond(l).ok, false);
  assert.deepEqual(setDisclosure(l, BOARD.pageAri, true, null, null, [], true).records[BOARD.pageAri].disclosure, { release: true, byHand: true });
  assert.deepEqual(setDisclosure(l, BOARD.pageAri, false, '61.878(1)(a)', 'Personal details on the board').records[BOARD.pageAri].disclosure.release, false);
  assert.ok(canRespond(setDisclosure(l, BOARD.pageAri, true, null, null, [], true)).ok);
});

test('forms: the send path attaches only the page; the letter and search record list the whiteboard with its decision', () => {
  const l = setDisclosure(decided(), BOARD.pageAri, true, null, null, [], true);
  assert.deepEqual(releasedRecords(l).map(r => r.candidate.pageAri), [PAGE.pageAri]);
  assert.deepEqual(Object.keys(attachmentNames(l)), [PAGE.pageAri]);
  assert.equal(sendCapError(l), null);
  const letter = renderLetter(l, { agency: 'Fictional', today: '2026-12-03' });
  assert.match(letter, /Released records \(2\):/);
  assert.match(letter, /- Board 10321921 \(a Confluence whiteboard, which can't be attached as a file, so it is provided separately\)/);
  assert.match(letter, /Copies of the released records are attached/);
  const onlyBoard = setDisclosure(setRelevance(l, PAGE.pageAri, false, 'Not about this'), BOARD.pageAri, true, null, null, [], true);
  assert.doesNotMatch(renderLetter(onlyBoard, { agency: 'Fictional', today: '2026-12-03' }), /attached to this request as files/);
  assert.match(renderLetter(onlyBoard, { agency: 'Fictional', today: '2026-12-03' }), /We are releasing 1 record, provided separately\./);
  const html = renderLogPage(l, { agency: 'Fictional', today: '2026-12-03' });
  assert.match(html, /Board 10321921/);
  assert.match(html, /Provided by hand, not attached \(a Confluence whiteboard\)/);
  assert.match(html, /Jordan \(created, contributed\), whiteboard/);
  assert.doesNotMatch(html, /href="null"/);
  const withheld = setDisclosure(decided(), BOARD.pageAri, false, '61.878(1)(a)', 'Personal details on the board');
  assert.match(renderLetter(withheld, { agency: 'Fictional', today: '2026-12-03' }), /Withheld records \(1\):\n- Board 10321921\. Withheld under/);
});

test('forms: the search record says whiteboards and databases were searched, quotes KRS 61.870(2), and gives the lag', () => {
  const lines = coverageLines({ workItems: 1, unreadable: [], notSearched: [], forms: { kept: 1, outOfWindow: 2 } });
  assert.ok(lines.includes('Also searched: whiteboards and databases the custodians created or contributed to. KRS 61.870(2) makes a record public "regardless of physical form or characteristics." A whiteboard or database reaches the graph about 11 minutes after it is made, so one made in the last 15 minutes may not be found yet.'));
  assert.ok(lines.includes('2 whiteboards or databases left out because they were last updated outside the date range.'));
  assert.ok(!coverageLines({ workItems: 1, unreadable: [], notSearched: [] }).some(x => /whiteboard/.test(x)));
  for (const s of [FORM_NO_ATTACH, FORM_NO_LINK, FORM_BY_HAND, ...lines]) assert.doesNotMatch(s, /[—!]/);
});

test('forms: the link comes from Confluence\'s REST answer, https on its own base only', () => {
  const ok = { title: 'Snow route planning board (test)', _links: { webui: '/spaces/PWIT2/whiteboard/10321921', base: 'https://example-agency.atlassian.net/wiki' } };
  assert.deepEqual(formLink(ok), { title: 'Snow route planning board (test)', webUrl: 'https://example-agency.atlassian.net/wiki/spaces/PWIT2/whiteboard/10321921' });
  assert.equal(formLink({ ...ok, _links: { ...ok._links, base: 'http://evil.example/wiki' } }), null);
  assert.equal(formLink({ ...ok, _links: { ...ok._links, webui: 'javascript:alert(1)' } }), null);
  assert.equal(formLink({}), null);
  assert.equal(formLink({ ...ok, title: '' }).title, null);
});

test('forms: the path picture draws a whiteboard from its custodian through its kind', () => {
  const svg = pathSvg([{ candidate: BOARD, keyword: false, relevance: null, disclosure: null }], ['Jordan']);
  assert.match(svg, /whiteboard/);
  assert.doesNotMatch(svg, /undefined/);
});
