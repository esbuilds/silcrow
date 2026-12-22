import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathText, coverageLines, keywordCql, localDate, logPageTitle, isLogPageTitle, serviceDeskError, gateTitle } from '../src/ledger/copy.js';
import { readFileSync, readdirSync } from 'node:fs';

test('README claims: no avoided wording, and the stated test count is the number of tests under test/', () => {
  const root = new URL('../', import.meta.url);
  const avoided = ['clerks already use JSM for records requests', 'FedRAMP authorized for state government',
    'complete search', 'prevents', '16 of 16', 'never later than the AG', String.fromCharCode(8212)];
  const testDir = new URL('test/', root);
  const count = readdirSync(testDir).filter(f => f.endsWith('.test.js'))
    .reduce((n, f) => n + (readFileSync(new URL(f, testDir), 'utf8').match(/^\s*test\(/gm) || []).length, 0);
  for (const file of ['README.md', 'docs/devpost.md']) {
    const text = readFileSync(new URL(file, root), 'utf8');
    for (const phrase of avoided)
      assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `${file} contains "${phrase}"`);
    const stated = [...text.matchAll(/\b(\d+) tests\b/g)].map(m => Number(m[1]));
    assert.ok(stated.length > 0, `${file} states no test count`);
    for (const n of stated) assert.equal(n, count, `${file} says ${n} tests, test/ has ${count}`);
  }
});

test('a 404 from the service desk lookup says the work item has no request type; other statuses keep their text', () => {
  const m = serviceDeskError('REC-28', 404);
  assert.match(m, /^REC-28 has no request type, so Silcrow can't find its service desk\./);
  assert.match(m, /Set one in its Request type field, then send again\. Nothing was sent\.$/);
  assert.equal(serviceDeskError('REC-28', 500), 'Could not find the service desk for REC-28 (500). Nothing was sent.');
  assert.doesNotMatch(m, /!|—/);
});

test('pathText reads as custodian, relation, work item, linked from, page', () => {
  assert.equal(pathText({ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }, 'Q3 cutover notes'),
    'Alana Grant, assigned, PWIT-3, linked from, Q3 cutover notes');
  assert.equal(pathText({ custodian: 'Ryan Lee', relation: 'reported', workItemKey: 'PWIT-10', via: 'remote_link' }, 'Audit'),
    'Ryan Lee, reported, PWIT-10, links to, Audit');
});

test('coverage always says what was not searched and that empty is not proof', () => {
  const lines = coverageLines({ workItems: 34, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] });
  assert.ok(lines.some(l => l.startsWith('Searched as you.')));
  assert.ok(lines.some(l => l.includes('Email: not searched, because no mail archive is connected. Shared drives and paper: not searched, because Silcrow can\'t reach them.')));
  assert.equal(lines.at(-1), 'An empty result is not proof that no records exist.');
  assert.ok(!lines.some(l => /cannot open|could not be resolved|failed/.test(l)));
});

test('coverage names keys for unreadable records, never titles', () => {
  const lines = coverageLines({ workItems: 3, unreadable: [{ workItemKey: 'PWIT-5', count: 1 }, { workItemKey: 'PWIT-8', count: 2 }], unresolvedLinks: 2, outOfWindow: 0, notSearched: [] });
  assert.ok(lines.includes('3 linked records you cannot open, linked from PWIT-5, PWIT-8.'));
  assert.ok(lines.includes('2 links could not be resolved to a Confluence page.'));
});

test('coverage reports failed queries as missing results', () => {
  const lines = coverageLines({ workItems: 0, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [{ query: 'reportedToLinkingPages', custodian: 'Ryan Lee', errors: ['GRAPH_DOWN'] }] });
  assert.ok(lines.includes('Not searched: pages linked from work items Ryan Lee reported (the query failed; press Search the graph to try again).'));
  assert.ok(!lines.some(l => l.includes('GRAPH_DOWN')), 'raw error text stays on the search record');
});

test('a refused query reads as one plain sentence, never as zero results or a GraphQL error', () => {
  const raw = ['User is not permitted to query this organization', "The field at path '/graphStore/cypherQueryV2' was declared as a non null type"];
  const lines = coverageLines({ workItems: 9, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [{ query: 'atlassianUserReportedJiraWorkItems', custodian: 'Jordan', errors: raw }, { query: 'pageByAri', custodian: 'linked pages', errors: raw }] });
  assert.ok(lines.includes('Not searched: work items Jordan reported (the Teamwork Graph refused this query; press Search the graph to try again).'));
  assert.ok(lines.includes('Not searched: linked pages (the Teamwork Graph refused this query; press Search the graph to try again).'));
  assert.ok(!lines.some(l => /graphStore|not permitted/.test(l)));
});

test('keywordCql escapes quotes and backslashes in the phrase', () => {
  assert.equal(keywordCql('permit portal outage'), 'text ~ "permit portal outage" AND type = page');
  assert.equal(keywordCql('a "b" \\ c'), 'text ~ "a \\"b\\" \\\\ c" AND type = page');
});

test('localDate uses the agency time zone, not UTC', () => {
  assert.equal(localDate('2026-04-07T02:30:00Z', 'America/New_York'), '2026-04-06'); // 10:30 pm Apr 6 in Louisville
  assert.equal(localDate('2026-04-07T05:30:00Z', 'America/New_York'), '2026-04-07');
});

import { pathLines } from '../src/ledger/copy.js';
test('pathLines collapses relations per custodian and work item, and drops a remote link that duplicates a content link', () => {
  const P = (custodian, relation, workItemKey, via) => ({ custodian, relation, workItemKey, via });
  assert.deepEqual(pathLines([
    P('Alana Grant', 'reported', 'PWIT-3', 'content_link'), P('Alana Grant', 'assigned', 'PWIT-1', 'content_link'),
    P('Mitch Davis', 'assigned', 'PWIT-3', 'content_link'), P('Alana Grant', 'assigned', 'PWIT-1', 'remote_link'),
    P('Alana Grant', 'reported', 'PWIT-3', 'remote_link'), P('Mitch Davis', 'assigned', 'PWIT-3', 'remote_link'),
  ], 'Health check change record'), [
    'Alana Grant (reported), PWIT-3, linked from, Health check change record',
    'Alana Grant (assigned), PWIT-1, linked from, Health check change record',
    'Mitch Davis (assigned), PWIT-3, linked from, Health check change record',
  ]);
  assert.deepEqual(pathLines([P('Alana Grant', 'assigned', 'PWIT-18', 'remote_link'), P('Alana Grant', 'reported', 'PWIT-18', 'remote_link')], 'Card 4471 notes'),
    ['Alana Grant (assigned, reported), PWIT-18, links to, Card 4471 notes']);
  // The graph returns relations in any order; the line does not (a fresh test site drift, Dec 8).
  assert.deepEqual(pathLines([P('Alana Grant', 'reported', 'PWIT-18', 'remote_link'), P('Alana Grant', 'assigned', 'PWIT-18', 'remote_link')], 'Card 4471 notes'),
    ['Alana Grant (assigned, reported), PWIT-18, links to, Card 4471 notes']);
});

test('the app\'s own log page titles are recognized exactly, and nothing else is', () => {
  const t = logPageTitle('REC-2', '2026-11-14T18:37:51.123Z');
  assert.equal(t, 'Search record REC-2, 2026-11-14 13:37:51', 'site time (America/New_York), not UTC');
  assert.ok(isLogPageTitle(t));
  assert.ok(isLogPageTitle('Search record REC-12, 2026-01-02 03:04:05'));
  for (const other of ['Search record retention schedule', 'Search records policy', 'Q3 cutover notes',
    'Search record REC-2, 2026-11-14 18:37:51 (copy)', 'Re: Search record REC-2, 2026-11-14 18:37:51', ''])
    assert.equal(isLogPageTitle(other), false, other);
});

test('overlapLine splits records by which search found them', async () => {
  const { overlapLine, overlapCounts } = await import('../src/ledger/copy.js');
  const rec = (paths, keyword) => ({ candidate: { paths: Array(paths).fill({}) }, keyword });
  const recs = [rec(1, false), rec(2, false), rec(1, true), rec(0, true)];
  assert.equal(overlapLine(recs), 'Found only by the graph: 2. Only by the keyword search: 1. By both: 1.');
  assert.deepEqual(overlapCounts(recs), { graph: 2, keyword: 1, both: 1, files: 0 });
});

import { recordOrder } from '../src/ledger/copy.js';
test('records keep their place while the clerk decides: the order is computed once per record set', () => {
  const rec = (title, relevance = null) => ({ candidate: { title }, relevance });
  const records = { a: rec('Alpha'), b: rec('Bravo'), c: rec('Charlie', { responsive: false, reason: 'x' }) };
  assert.deepEqual(recordOrder(records, ['b']), ['b', 'a', 'c']); // undecided first, request words next, then title
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /useMemo\(\(\) => \(v\?\.ledger \? recordOrder\(v\.ledger\.records, v\.order\) : \[\]\), \[recordSet\]\)/);
  assert.match(panel, /const recordSet = v\?\.ledger \? \[v\.ledger\.runs\.length, \.\.\.Object\.keys\(v\.ledger\.records\)\.sort\(\)\]\.join/);
  assert.ok(!/Object\.entries\(v\.ledger\.records\)\.sort/.test(panel), 'no sort on every render');
});

test('the panel asks twice before marking the rest, says why Withhold and Search the graph are off, and refreshes the issue after a send', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /Press again to mark \$\{n\} record/);
  assert.match(panel, /if \(!armed\) return setArmed\(true\)/);
  assert.equal((panel.match(/To withhold, pick an exemption and say how it applies\./g) || []).length, 2);
  assert.match(panel, /Add at least one custodian and save the scope to search the graph\./);
  assert.match(panel, /call\('respond', \{ attest: \{ \.\.\.attest, graphFailed: v\.graphFailed \|\| 0 \} \}\)\.then\(refreshIssue\)/);
  assert.match(panel, /view\.refresh\(\)/);
});

import { graphLimitLines, daysBefore, LINK_TTL_DAYS } from '../src/ledger/copy.js';
import { emptyFamilies } from '../src/retrieval/run.js';

test('link expiry: a range that starts before today minus 730 days gets one plain line, a range inside it gets none', () => {
  assert.equal(LINK_TTL_DAYS, 730);
  assert.equal(daysBefore('2026-11-26', 730), '2024-11-26');
  assert.equal(daysBefore('2026-03-01', 1), '2026-02-28');
  const old = graphLimitLines({ from: '2023-11-26', to: '2024-06-30', on: '2026-11-26', empty: [] });
  assert.deepEqual(old, ["Links between Confluence pages and work items expire from the Teamwork Graph after 730 days. This request's range starts 2023-11-26, before 2024-11-26, so a page linked to a work item before 2024-11-26 may no longer be found through that link. It was found only if the keyword search found it or a remote link on the work item points to it."]);
  assert.deepEqual(graphLimitLines({ from: '2024-11-26', to: '2026-06-30', on: '2026-11-26', empty: [] }), [], 'the cutoff day itself is inside the TTL');
  assert.deepEqual(graphLimitLines({ from: '2026-09-01', to: '2026-11-01', on: '2026-11-26', empty: [] }), [], 'no noise for an ordinary request');
});

test('index lag: one line only when the range reaches the last two days', () => {
  const lag = l => l.some(x => x.includes('may not have reached the graph yet'));
  assert.equal(lag(graphLimitLines({ from: '2026-09-01', to: '2026-11-24', on: '2026-11-26', empty: [] })), true);
  assert.equal(lag(graphLimitLines({ from: '2026-09-01', to: '2027-02-28', on: '2026-11-26', empty: [] })), true, 'a range that runs past today');
  assert.equal(lag(graphLimitLines({ from: '2026-09-01', to: '2026-11-23', on: '2026-11-26', empty: [] })), false);
});

test('silent empty: a family with no rows for every custodian is treated as not searched, never as proof', () => {
  const q = (opName, rows, errors = []) => ({ opName, rows, errors });
  const ran = [q('atlassianUserAssignedJiraWorkItems', 3), q('atlassianUserReportedJiraWorkItems', 0), q('assignedToLinkingPages', 0), q('reportedToLinkingPages', 0),
    q('assignedToRemoteLinks', 2), q('reportedToRemoteLinks', 0), q('pageByAri', 0)];
  assert.deepEqual(emptyFamilies(ran), ['linkedPages']);
  assert.deepEqual(emptyFamilies(ran.map(x => ({ ...x, rows: 0 }))), ['workItems'], 'no work items: the other families are empty because of it');
  assert.deepEqual(emptyFamilies([q('assignedToLinkingPages', 0, ['GRAPH_DOWN']), q('reportedToLinkingPages', 0)]), [], 'a failed query is reported as not searched instead');
  const lines = graphLimitLines({ from: '2026-09-01', to: '2026-11-01', on: '2026-11-26', empty: ['linkedPages', 'made up'] });
  assert.deepEqual(lines, ["The graph returned nothing for Confluence pages linked from the custodians' work items. If the app's Teamwork Graph access was switched off for this site, that looks the same as no records, so treat this path as not searched."]);
  assert.deepEqual(graphLimitLines(undefined), [], 'older runs carry no limits');
  assert.deepEqual(graphLimitLines({ from: '<b>', to: '2026-11-01', on: '2026-11-26', empty: [] }), [], 'a browser-sent range must be dates');
});

test('runSearch records the range, the search day and the empty families, and the coverage box prints them', async () => {
  const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }], from: '2023-11-26', to: '2027-02-28', keywordPhrase: 'signal' };
  const empty = async (op, query, v) => ({ data: { [v.queryKey ? 'customQuery' : query.match(/responsive_(\w+)\(/)[1]]: { edges: [], pageInfo: { hasNextPage: false } } }, ms: 1 });
  const { runSearch } = await import('../src/retrieval/run.js');
  const r = await runSearch(scope, { tgFn: empty, now: () => Date.parse('2026-11-26T15:00:00Z'), cloudId: 'c1', budgetMs: Infinity, concurrency: 5, exclude: [] });
  assert.deepEqual(r.run.coverage.limits, { from: '2023-11-26', to: '2027-02-28', on: '2026-11-26', empty: ['workItems'] });
  const lines = coverageLines(r.run.coverage);
  assert.ok(lines.some(l => l.startsWith('Links between Confluence pages and work items expire')));
  assert.ok(lines.some(l => l.startsWith('The graph returned nothing for work items assigned to or reported by the custodians.')));
  assert.equal(lines.at(-1), 'An empty result is not proof that no records exist.');
});

import { searchedLine } from '../src/ledger/copy.js';
test('work items searched: records requests in the service project are named, not counted as custodian work (Dec 10)', () => {
  assert.equal(searchedLine(34, { listed: 2, rest: 6, requests: 26, project: 'REC' }),
    "34 work items searched: 8 are the custodians' work, and 26 are records requests in REC, left out below.");
  assert.equal(searchedLine(2, { requests: 1, project: 'REC' }), "2 work items searched: 1 is the custodians' work, and 1 is a records request in REC, left out below.");
  assert.equal(searchedLine(8, { listed: 2, rest: 6 }), '8 work items searched.'); // no requests: unchanged
  assert.equal(searchedLine(8), '8 work items searched.'); // older runs
  assert.equal(searchedLine(3, { requests: 3, project: 'REC' }), '3 work items searched.'); // all requests: the left-out line says it
});

test('a sealed record refused by both searches shows the refusal once; two different errors both show', async () => {
  const { joinErrors } = await import('../src/ledger/copy.js');
  const { SEALED_LINE } = await import('../src/ledger/state.js');
  assert.equal(joinErrors(SEALED_LINE, SEALED_LINE), SEALED_LINE);
  assert.equal(joinErrors('Graph failed.', 'Keyword failed.'), 'Graph failed. Keyword failed.');
  assert.equal(joinErrors('', null), '');
});

test('the gate never says Ready to respond while Send waits for the search declaration (review F19, keyboard finding 3)', () => {
  // V19E: the title is the next Send state (src/ledger/snapshot.js nextOf), in the cookbook's words.
  assert.equal(gateTitle({ state: 'records', line: '3 records still need decisions' }, false), '3 records still need decisions');
  assert.equal(gateTitle({ state: 'records', line: '3 records still need decisions' }, true), '3 records still need decisions');
  assert.equal(gateTitle({ state: 'declaration', line: 'Confirm the search declaration' }, false), 'Confirm the search declaration');
  assert.equal(gateTitle({ state: 'declaration', line: 'Confirm the search declaration' }, true), 'Ready to send');
  assert.equal(gateTitle(undefined, true), 'Search required');
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.ok(panel.includes("appearance={v.snapshot?.next?.state === 'stopped' ? 'warning' : v.check.ok && attest.confirmed ? 'success' : 'information'} title={gateTitle(v.snapshot?.next, attest.confirmed)}"), 'green and Ready only with Send on');
  assert.ok(panel.includes('isDisabled={!v.check.ok || !!busy || !attest.confirmed}'), 'Send waits for the same two things');
});
