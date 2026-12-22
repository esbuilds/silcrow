import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confluenceLink, unreachedLinks, cleanUnreached, countBySpace, MAX_UNREACHED } from '../src/retrieval/blindspot.js';
import { blindSpotLine, blindSpotRecordLine, blindSpotNote } from '../src/ledger/copy.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { newLedger, ledgerHash } from '../src/ledger/state.js';

const SITE = 'https://x.atlassian.net/wiki';
const link = (id, space = 'HR', custodian = 'Cassi Owens') => ({ url: `${SITE}/spaces/${space}/pages/${id}`, custodian });
const counts = (links, reached = []) => countBySpace(unreachedLinks(links, new Set(reached)));

test('none missing: every linked page was reached', () => {
  assert.deepEqual(counts([link('1'), link('2')], ['1', '2']), []);
});

test('two missing in one space', () => {
  assert.deepEqual(counts([link('1'), link('2'), link('3')], ['3']), [{ spaceKey: 'HR', count: 2, custodians: ['Cassi Owens'] }]);
});

test('one missing in each of two spaces, two links to one page count once', () => {
  assert.deepEqual(counts([link('1', 'HR'), link('2', 'FIN', 'Sam Okafor'), link('2', 'FIN')]), [
    { spaceKey: 'FIN', count: 1, custodians: ['Sam Okafor', 'Cassi Owens'] },
    { spaceKey: 'HR', count: 1, custodians: ['Cassi Owens'] },
  ]);
});

test('a non-Confluence remote link is ignored', () => {
  const links = [{ url: 'https://example.com/pages/123/Doc', custodian: 'Cassi Owens' }, { url: `${SITE}/x/AbCd` }, { url: 'not a url' }, link('9')];
  assert.deepEqual(counts(links), [{ spaceKey: 'HR', count: 1, custodians: ['Cassi Owens'] }]);
});

test('a title-slug URL gives the space key and page id, never the slug', () => {
  const out = unreachedLinks([{ url: `${SITE}/spaces/HR/pages/4456449/Vendor+penalty+memo`, custodian: 'Cassi Owens' }, { url: `${SITE}/display/HR/Vendor+penalty+memo` }], new Set());
  assert.deepEqual(out, [{ pageId: '4456449', spaceKey: 'HR', custodians: ['Cassi Owens'] }]);
  assert.ok(!/Vendor|penalty|memo|http/.test(JSON.stringify(out)));
  assert.deepEqual(confluenceLink(`${SITE}/pages/viewpage.action?pageId=77`), { pageId: '77', spaceKey: null });
});

test('a missing space key comes from the read as the app; a link it could not read (404) still counts, space unknown', () => {
  const unreached = unreachedLinks([link('1'), { url: `${SITE}/pages/viewpage.action?pageId=4`, custodian: 'Cassi Owens' }, { url: `${SITE}/pages/viewpage.action?pageId=5`, custodian: 'Cassi Owens' }], new Set());
  assert.deepEqual(countBySpace(unreached, { 4: 'HR' }), [
    { spaceKey: 'HR', count: 2, custodians: ['Cassi Owens'] },
    { spaceKey: null, count: 1, custodians: ['Cassi Owens'] },
  ]);
});

test('a page the app read as 404 (restricted to one user, as on the development site) is still counted', () => {
  // On the development site the app's own read of page 10289154, restricted to one user, gave 404, the same as a deleted page.
  const unreached = unreachedLinks([link('10289154', 'PWIT2')], new Set());
  assert.deepEqual(countBySpace(unreached, {}), [{ spaceKey: 'PWIT2', count: 1, custodians: ['Cassi Owens'] }]);
});

test('a list sent from the browser is cleaned: shapes checked, names kept only if in scope, capped', () => {
  const dirty = [{ pageId: '5', spaceKey: '<b>', custodians: ['Cassi Owens', 'Mallory'] }, { pageId: 'x' }, null, ...Array.from({ length: 80 }, (_, i) => ({ pageId: String(100 + i) }))];
  const out = cleanUnreached(dirty, ['Cassi Owens']);
  assert.deepEqual(out[0], { pageId: '5', spaceKey: null, custodians: ['Cassi Owens'] });
  assert.equal(out.length, MAX_UNREACHED);
  assert.deepEqual(cleanUnreached(undefined, []), []);
});

test('on-screen lines: count and space only', () => {
  assert.equal(blindSpotLine({ spaceKey: 'HR', count: 3, custodians: ['Cassi Owens'] }),
    "This search could not open 3 pages linked from Cassi Owens's work items, in space HR. They may be restricted or deleted.");
  assert.equal(blindSpotLine({ spaceKey: 'PWIT2', count: 1, custodians: ['Cassi Owens'] }),
    "This search could not open 1 page linked from Cassi Owens's work items, in space PWIT2. It may be restricted or deleted.");
  assert.equal(blindSpotLine({ spaceKey: null, count: 1, custodians: [] }),
    "This search could not open 1 page linked from the custodians' work items, in a space the link does not name. It may be restricted or deleted.");
  assert.equal(blindSpotRecordLine([{ spaceKey: 'HR', count: 3 }]), "Linked but not opened by the clerk's search: 3 pages in space HR (restricted or deleted).");
  const note = blindSpotNote('REC-8', [{ spaceKey: 'HR', count: 3, custodians: ['Cassi Owens'] }]);
  assert.match(note, /Space HR: 3 pages linked from Cassi Owens's work items\./);
  assert.match(note, /Nothing has been sent to the requester\./);
  assert.match(note, /check whether these pages still exist/);
  for (const s of [note, blindSpotLine({ spaceKey: 'HR', count: 2, custodians: ['A', 'B'] })]) assert.ok(!/[—!]/.test(s));
});

test('the search record page carries the line, and the ledger hash does not change', () => {
  const l = { ...newLedger({ requestKey: 'REC-8', received: '2026-12-01', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'a' }], from: '2026-01-01', to: '2026-12-01', keywordPhrase: 'x' } }), collectionTasks: [] };
  const before = ledgerHash(l);
  const html = renderLogPage(l, { agency: 'Fictional', today: '2026-12-02', blindSpot: [{ spaceKey: 'HR', count: 3 }] });
  assert.match(html, /Linked but not opened by the clerk's search: 3 pages in space HR \(restricted or deleted\)\./);
  assert.ok(!renderLogPage(l, { agency: 'Fictional', today: '2026-12-02' }).includes('Linked but not opened'));
  assert.equal(ledgerHash(l), before);
});
