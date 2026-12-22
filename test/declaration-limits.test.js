import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, ledgerHash } from '../src/ledger/state.js';
import { declarationFacts, renderDeclaration, limitationLines } from '../src/ledger/declaration.js';
import { paginate, CUSTOM_QUERY } from '../src/graph/client.js';
import { WORK_ITEM_CAP } from '../src/retrieval/workitems.js';

const KY = { name: 'Kentucky', law: 'Kentucky Open Records Act, KRS 61.870 to 61.884', clock: { citation: 'KRS 61.880(1)' } };
const cand = id => ({ pageAri: `ari:cloud:confluence:c:page/${id}`, pageId: id, title: `Page ${id}`, paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'ISR-3' }] });
const ledgerWith = run => mergeRun(newLedger({ requestKey: 'CLSD-2', received: '2026-11-10',
  scope: { custodians: [{ name: 'Alana Grant', accountId: 'a' }], from: '2026-09-01', to: '2026-11-10', keywordPhrase: 'permit portal outage' } }), run, [cand('1')]);
const page = (l, people = {}) => renderDeclaration(declarationFacts(l, { jurisdiction: KY, due: '2026-11-17', sentOn: '2026-11-14', people }), { agency: 'City of Ashford' });
// Any claim of completeness, while "incomplete" is allowed.
const CLAIMS_COMPLETE = /(?<!in)complete/i;

test('F14: page 1 returns 25 rows and page 2 fails, so the declaration says the search is incomplete and never complete', async () => {
  const answers = [
    { data: { customQuery: { edges: Array.from({ length: 25 }, () => ({ node: { columns: [] } })), pageInfo: { hasNextPage: true, endCursor: 'c1' } } } },
    { errors: [{ message: 'Internal server error', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] },
  ];
  let calls = 0;
  const r = await paginate(async () => answers[calls++], 'custom:assignedToLinkingPages', CUSTOM_QUERY, {}, 'customQuery');
  assert.equal(calls, 2);
  assert.equal(r.rows.length, 25);
  assert.deepEqual(r.errors, ['INTERNAL_SERVER_ERROR']);
  // The run stores the query as src/retrieval/run.js does.
  const q = { opName: 'assignedToLinkingPages', params: {}, custodian: 'Alana Grant', rows: r.rows.length, pages: r.pages.length, errors: r.errors };
  const l = ledgerWith({ at: '2026-11-14T15:00:00Z', ms: 900, queries: [q],
    coverage: { workItems: 1, unreadable: [], notSearched: [{ query: q.opName, custodian: 'Alana Grant', errors: r.errors }], partial: [] } });
  const html = page(l);
  assert.doesNotMatch(html, CLAIMS_COMPLETE);
  assert.ok(!html.includes('Every graph query answered without an error'));
  assert.match(html, /<h3>Limitations on this search<\/h3>/);
  assert.match(html, /1 graph query failed or returned only part of its results \(listed above\), so this search is incomplete\./);
  assert.match(html, /1 page \(25 rows\) came back before the next page failed, so its results stop there\./);
});

test('F13: limitations name the work-item cap and filter, the date field, and the account each search ran as', () => {
  const l = ledgerWith({ at: '2026-11-14T15:00:00Z', ms: 900, by: 'acc-1', via: 'browser',
    queries: [{ opName: 'assignedToLinkingPages', params: {}, custodian: 'Alana Grant', rows: 2, pages: 1, errors: [] }],
    coverage: { workItems: 3, unreadable: [], notSearched: [], partial: [], workItemRecords: { listed: 2, rest: 5, unreadable: 0, outOfWindow: 0 } } });
  l.keywordRun = { at: '2026-11-14T15:01:00Z', cql: 'text ~ "permit portal outage"', hits: 0, by: 'acc-1' };
  const lines = limitationLines(l, { 'acc-1': 'Dana Ruiz' });
  assert.equal(lines[0], 'Every graph query answered without an error. That is not proof that every record was found: the limits below still apply.');
  assert.ok(lines.some(s => s.includes(`at most ${WORK_ITEM_CAP} a search. 2 work items were listed and 5 other work items of the custodians were not.`)));
  assert.ok(lines.some(s => s.includes("last-updated date (the Teamwork Graph's lastUpdatedAt) falls from 2026-09-01 to 2026-11-10")));
  assert.ok(lines.includes("Account: the graph search ran as Dana Ruiz, from that person's browser, because the Teamwork Graph refused the app's server, and the keyword search as Dana Ruiz. Each search sees only what that account can open."));
  assert.doesNotMatch(lines.join(' '), CLAIMS_COMPLETE);
});

test('F13: the 40-page stop reads as a stop, not a failure; a run with no account keeps "the clerk"', () => {
  const l = ledgerWith({ at: '2026-11-14T15:00:00Z', ms: 900,
    queries: [{ opName: 'assignedToLinkingPages', params: {}, custodian: 'Alana Grant', rows: 1000, pages: 40, errors: ['maxPages reached'] }],
    coverage: { workItems: 1, unreadable: [], notSearched: [], partial: [] } });
  const lines = limitationLines(l);
  assert.ok(lines.some(s => /stopped at Silcrow's limit of 40 pages \(1000 rows\), so later results were not read\.$/.test(s)));
  assert.ok(lines.at(-1).startsWith('Account: the graph search ran as the clerk.'));
  assert.ok(!lines.some(s => s.startsWith('Work items as records')), 'an older run without workItemRecords skips the line');
});

test('F13: limitations sit outside the search record hash, and a ledger with no graph run says so', () => {
  const l = newLedger({ requestKey: 'CLSD-3', received: '2026-11-10', scope: { custodians: [], from: '2026-09-01', to: '2026-11-10', keywordPhrase: 'x' } });
  const h = ledgerHash(l);
  assert.deepEqual(limitationLines(l), ["No graph search ran, so the custodians' work items and the pages linked from them were not searched."]);
  assert.equal(ledgerHash(l), h);
});
