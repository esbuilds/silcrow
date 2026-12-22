import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidates, hydrationTargets, pageIdFromUrl } from '../src/retrieval/candidates.js';

const CLOUD = 'e9863180-41a3-4032-9c6d-f1cfd64173af';
const ari = id => `ari:cloud:confluence:${CLOUD}:page/${id}`;
const page = (id, title, lastUpdatedAt = '2026-11-13T22:38:20Z') =>
  ({ __typename: 'ConfluencePage', id: ari(id), pageId: id, title, webUrl: `https://x.atlassian.net/wiki/spaces/PWIT/pages/${id}`, lastUpdatedAt });
const item = key => ({ __typename: 'JiraWorkItem', id: `ari:item/${key}`, key, summary: key });
const url = id => `https://x.atlassian.net/wiki/spaces/PWIT/pages/${id}/Some+Title`;
const WINDOW = { from: '2026-09-01', to: '2027-02-28' };
const empty = { workItems: [], contentRows: [], remoteRows: [], hydrated: new Map() };

test('same page via two paths gives one candidate with both paths', () => {
  const p = page('4390913', 'Health check change record');
  const { candidates } = buildCandidates({
    ...empty,
    contentRows: [
      { custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-1'), p },
      { custodian: 'Mitch Davis', relation: 'assigned', i: item('ISR-3'), p },
    ],
  }, WINDOW);
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].paths, [
    { custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'ISR-1', workItemSummary: 'ISR-1', via: 'content_link' },
    { custodian: 'Mitch Davis', relation: 'assigned', workItemKey: 'ISR-3', workItemSummary: 'ISR-3', via: 'content_link' },
  ]);
});

test('smart link plus remote links to the same page adds a remote path without a second candidate', () => {
  const p = page('4390913', 'Q3 cutover notes');
  const remoteRows = [
    { custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-3'), r: { id: 'r1', title: 'mentioned in', webUrl: url('4390913') } },
    { custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-3'), r: { id: 'r2', title: 'Q3 cutover notes', webUrl: url('4390913') } },
  ];
  const { candidates } = buildCandidates({ ...empty, contentRows: [{ custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-3'), p }], remoteRows }, WINDOW);
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].paths.map(x => x.via), ['content_link', 'remote_link']);
});

test('hydrationTargets dedupes and skips pages already known', () => {
  const remoteRows = ['111', '111', '222', '333'].map((id, k) => ({ custodian: 'A', relation: 'assigned', i: item(`ISR-${k}`), r: { webUrl: url(id) } }));
  assert.deepEqual(hydrationTargets(remoteRows, new Set(['333'])), ['111', '222']);
});

test('remote-only page hydrates into a candidate with a remote_link path', () => {
  const remoteRows = [{ custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-7'), r: { webUrl: url('4521985') } }];
  const hydrated = new Map([['4521985', page('4521985', 'Gateway DNS change record')]]);
  const { candidates } = buildCandidates({ ...empty, remoteRows, hydrated }, WINDOW);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].title, 'Gateway DNS change record');
  assert.deepEqual(candidates[0].paths, [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'ISR-7', workItemSummary: 'ISR-7', via: 'remote_link' }]);
});

test('unhydrated page is counted, never named', () => {
  const secret = 'Vendor penalty memo';
  const remoteRows = [
    { custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-5'), r: { title: secret, webUrl: url('4456449') } },
    { custodian: 'Alana Grant', relation: 'assigned', i: item('ISR-5'), r: { title: secret, webUrl: url('4456449') } },
  ];
  const hydrated = new Map([['4456449', null]]);
  const out = buildCandidates({ ...empty, remoteRows, hydrated }, WINDOW);
  assert.equal(out.candidates.length, 0);
  assert.deepEqual(out.coverage.unreadable, [{ workItemKey: 'ISR-5', count: 1 }]);
  assert.ok(!JSON.stringify(out).includes(secret));
  // The page id goes only to the blind-spot meter, which checks as the app whether the page still exists.
  assert.deepEqual(out.coverage.blindSpot, [{ pageId: '4456449', spaceKey: 'PWIT', custodians: ['Alana Grant'] }]);
  const { blindSpot, ...rest } = out.coverage;
  assert.ok(!JSON.stringify({ ...out, coverage: rest }).includes('4456449'));
});

test('tiny link and non-Confluence URL count as unresolved', () => {
  const remoteRows = ['https://x.atlassian.net/wiki/x/AbCd', 'https://example.com/doc']
    .map(webUrl => ({ custodian: 'A', relation: 'assigned', i: item('ISR-9'), r: { title: 'secret title', webUrl } }));
  const out = buildCandidates({ ...empty, remoteRows }, WINDOW);
  assert.equal(out.coverage.unresolvedLinks, 2);
  assert.equal(out.candidates.length, 0);
  assert.ok(!JSON.stringify(out).includes('secret title'));
});

test('pageIdFromUrl handles path and query forms', () => {
  assert.equal(pageIdFromUrl('https://x.atlassian.net/wiki/spaces/PWIT/pages/4390913/Q3+cutover+notes'), '4390913');
  assert.equal(pageIdFromUrl('https://x.atlassian.net/wiki/pages/viewpage.action?pageId=4390913'), '4390913');
  assert.equal(pageIdFromUrl('https://x.atlassian.net/wiki/x/AbCd'), null);
  assert.equal(pageIdFromUrl(undefined), null);
});

test('window filter uses lastUpdatedAt inclusive and counts what it drops', () => {
  const rows = [
    ['1', '2026-09-01T00:00:01Z'], ['2', '2027-02-28T23:59:00Z'], ['3', '2026-08-31T23:59:59Z'], ['4', '2027-03-01T00:00:00Z'],
  ].map(([id, t], k) => ({ custodian: 'A', relation: 'assigned', i: item(`ISR-${k}`), p: page(id, `t${id}`, t) }));
  const out = buildCandidates({ ...empty, contentRows: rows }, WINDOW);
  assert.deepEqual(out.candidates.map(c => c.pageId), ['1', '2']);
  assert.equal(out.coverage.outOfWindow, 2);
});

test('coverage counts distinct work items searched', () => {
  const workItems = [
    { custodian: 'A', relation: 'assigned', i: item('ISR-1') },
    { custodian: 'A', relation: 'reported', i: item('ISR-1') },
    { custodian: 'B', relation: 'assigned', i: item('ISR-2') },
  ];
  assert.equal(buildCandidates({ ...empty, workItems }, WINDOW).coverage.workItems, 2);
});

// JUDGE-RUN-1060 FAIL 2: after REC-22 was sent, its search record page (linked from the custodian's work item) came back
// as a record on the rerun and on the next request. A page is the app's own only when its title is a search record
// title AND the named request's sent ledger stored that page id.
test("the app's own search record pages are left out, confirmed by the sent ledger, and counted", async () => {
  const { dropOwnPages, logPageIdsIn } = await import('../src/retrieval/candidates.js');
  const { coverageLines, logPageTitle } = await import('../src/ledger/copy.js');
  const c = (id, title) => ({ pageAri: ari(id), pageId: id, title, paths: [] });
  const own = c('9001', logPageTitle('REC-22', '2026-12-07T17:43:37.000Z'));
  const lookAlike = c('9002', 'Search record REC-21, 2026-12-01 10:00:00'); // REC-21's ledger stored another page
  const unsent = c('9003', 'Search record REC-30, 2026-12-02 10:00:00'); // no sent ledger at all
  const real = c('4390913', 'Health check change record');
  const ledgers = { 'REC-22': { responded: { logPageId: '9001' } }, 'REC-21': { responded: { logPageId: '8000' } }, 'REC-30': { responded: null } };
  const reads = [];
  const ids = await logPageIdsIn([own, lookAlike, unsent, real, own], k => { reads.push(k); return ledgers[k] ?? null; });
  assert.deepEqual([...ids], ['9001']);
  assert.deepEqual(reads.sort(), ['REC-21', 'REC-22', 'REC-30']); // once per request, never for a page with another title
  const r = dropOwnPages([own, lookAlike, unsent, real], ids);
  assert.deepEqual(r.kept.map(x => x.pageId), ['9002', '9003', '4390913']);
  assert.equal(r.own, 1);
  // Nothing to look up when no title has the shape.
  assert.deepEqual([...(await logPageIdsIn([real], () => { throw new Error('read'); }))], []);
  const lines = cov => coverageLines({ workItems: 3, unreadable: [], notSearched: [], ...cov });
  assert.ok(lines({ ownPages: 1 }).includes('1 page Silcrow wrote itself is not a record: the search record of a sent response.'));
  assert.ok(lines({ ownPages: 2 }).includes('2 pages Silcrow wrote itself are not records: the search record of a sent response.'));
  assert.ok(!lines({}).some(l => /wrote itself/.test(l)));
});

test('search, the browser search and rerun all drop the own pages before anything is saved or compared', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const fn = name => src.slice(src.indexOf(name), src.indexOf('\n}', src.indexOf(name)));
  const finish = fn('async function finishSearch('), rerun = fn("resolver.define('rerun'");
  assert.ok(finish.indexOf('dropOwnPages(') > 0 && finish.indexOf('dropOwnPages(') < finish.indexOf('workItemRecords('));
  assert.match(finish, /r\.candidates = own\.kept/);
  assert.match(rerun, /rerunFindings\(ledger, own\.kept\)/);
  assert.equal((src.match(/rerunFindings\(/g) || []).length, 1);
});

test("a stopped send's own pages never come back as records: noted on sending, kept when cleared, outside the hash", async () => {
  const { dropOwnPages, logPageIdsIn } = await import('../src/retrieval/candidates.js');
  const { logPageTitle } = await import('../src/ledger/copy.js');
  const { declarationTitle } = await import('../src/ledger/declaration.js');
  const { newLedger, clearSending, keepUnsentPages, ledgerHash } = await import('../src/ledger/state.js');
  const c = (id, title) => ({ pageAri: ari(id), pageId: id, title, paths: [] });
  const base = newLedger({ requestKey: 'REC-52', received: '2026-12-15', scope: { custodians: [], from: '2026-09-01', to: '2026-12-15', keywordPhrase: 'x' } });
  const stuck = { ...base, sending: { at: '2026-12-16T04:03:49Z', by: 'u', pageIds: ['9101', '9102'] } };
  const cleared = clearSending(stuck);
  assert.deepEqual(cleared.unsentPages, ['9101', '9102']);
  assert.equal(cleared.sending, undefined);
  assert.equal(ledgerHash(cleared), ledgerHash(base));
  const orphanLog = c('9101', logPageTitle('REC-52', '2026-12-16T04:03:50Z')), orphanDecl = c('9102', declarationTitle('REC-52', '2026-12-16T04:03:51Z'));
  const real = c('4390913', 'Main Street signal timing plan');
  for (const l of [stuck, cleared]) {
    const ids = await logPageIdsIn([orphanLog, orphanDecl, real], () => l);
    assert.deepEqual(dropOwnPages([orphanLog, orphanDecl, real], ids).kept.map(x => x.pageId), ['4390913']);
  }
  // The resend's linked pair and the cleared pair are all left out once the resend has gone.
  const sent = { ...cleared, responded: { logPageId: '9201', declaration: { pageId: '9202' } } };
  const resend = [c('9201', logPageTitle('REC-52', '2026-12-16T04:08:30Z')), c('9202', declarationTitle('REC-52', '2026-12-16T04:08:31Z'))];
  assert.deepEqual([...(await logPageIdsIn([orphanLog, orphanDecl, ...resend, real], () => sent))].sort(), ['9101', '9102', '9201', '9202']);
  // A send that wrote nothing changes nothing.
  assert.equal(keepUnsentPages(base, []), base);
  assert.equal('unsentPages' in clearSending({ ...base, sending: { at: '2026-12-16T04:03:49Z', by: 'u' } }), false);
});

test('respond notes each page id on sending as it is made, and a stop keeps them', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('respond'");
  const body = src.slice(start, src.indexOf('resolver.define(', start + 1));
  const at = s => { const i = body.indexOf(s); assert.notEqual(i, -1, s); return i; };
  assert.ok(at('made.push(String(page.json.id))') < at('noteMade(),') && at('noteMade(),') < at('made.push(String(declaration.pageId))'));
  assert.ok(at('made.push(String(declaration.pageId))') < at("declaration ? noteMade() : null"));
  assert.match(body, /const stop = async error => \{ const kept = \{ \.\.\.keepUnsentPages\(ledger, made\), rev: marked \};/); // V19E: the stop keeps the marker's rev
  assert.match(body, /sending: \{ \.\.\.sending, pageIds: \[\.\.\.made\], \.\.\.out \}/); // out: the letter and files, once posted
});
