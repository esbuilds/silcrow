import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { builtPageIds, indexCheckCql, missingPages, indexCheck, indexState, indexLine, indexRecordLine } from '../src/ledger/searchindex.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { newLedger, ledgerHash, mergeRun, mergeKeywordHits } from '../src/ledger/state.js';
import { compareSearches } from '../src/ledger/compare.js';

// Dec 17: a fresh site's search index held none of the demo pages 70 minutes after Build, so no clock can tell a real 0.
// Pages are indexed at different times too, so a count of 1 can be as wrong as a 0.
test('a keyword count is complete only when Confluence search lists every page Build made', async () => {
  const ids = ['11', '12', 13];
  const reply = (...found) => ({ ok: true, json: { results: found.map(id => ({ content: { id } })) } });
  const page = (status = 'current') => ({ ok: true, status: 200, json: { status } });
  const check = (r, read = async () => page()) => indexCheck(ids, async () => r, read);
  const state = (index, { built = true, hits = 0, at = '2026-12-12T18:43:00.000Z' } = {}) => indexState({ built, keywordRun: { cql: 'x', at, hits, ...(index && { index }) } });
  assert.equal(indexCheckCql(ids), 'id in (11, 12, 13) AND type = page');

  // None listed: not indexed, however long ago Build ran and whatever else the phrase found.
  const none = await check(reply());
  assert.deepEqual(none, { of: 3, found: 0 });
  assert.equal(state(none), 'none');
  assert.equal(state(none, { at: '2027-01-30T00:00:00.000Z' }), 'none');
  assert.equal(state(none, { hits: 2 }), 'none');
  // All listed: the count stands. Ids come back as strings or numbers; a page nobody asked about and a repeat don't count.
  for (const hits of [0, 1, 2]) assert.equal(state(await check(reply('11', 12, '13')), { hits }), null);
  assert.deepEqual(missingPages(ids, reply('11', '11', '99')), ['12', '13']);
  // Some listed: the count may be too low, also when the phrase found something.
  const some = await check(reply('11', '99'));
  assert.deepEqual(some, { of: 3, found: 1 });
  for (const hits of [0, 1, 2]) assert.equal(state(some, { hits }), 'some');
  // A page that was deleted, archived or closed to this user will never be listed, so it isn't waited for.
  const gone = { 12: { ok: false, status: 404 }, 13: page('archived') };
  assert.deepEqual(await check(reply('11'), async id => gone[id]), { of: 1, found: 1 });
  assert.equal(state(await check(reply('11'), async id => gone[id]), { hits: 1 }), null);
  assert.deepEqual(await check(reply('11'), async id => (id === '12' ? gone[12] : page())), { of: 2, found: 1 });
  // None listed because none is left to list: nothing is waited for, and the count stands.
  const allGone = await check(reply(), async () => ({ ok: false, status: 404 }));
  assert.deepEqual(allGone, { of: 0, found: 0 });
  for (const hits of [0, 2]) assert.equal(state(allGone, { hits }), null);
  assert.equal(indexRecordLine(allGone), null);
  // One page still there settles it, so a fresh site costs ten reads and not one for each page.
  let reads = 0;
  assert.deepEqual(await indexCheck(Array.from({ length: 66 }, (_, k) => k + 1), async () => reply(), async () => { reads += 1; return page(); }), { of: 66, found: 0 });
  assert.equal(reads, 10);
  // A page whose read fails any other way still counts as missing: the doubt never goes in the graph's favor.
  assert.deepEqual(await check(reply('11'), async id => { if (id === '12') throw new Error('x'); return { ok: false, status: 500 }; }), { of: 3, found: 1 });
  // The check failed, answered something else, or had no pages to ask about: unchecked, whatever the count.
  for (const r of [null, { ok: false, json: { results: [] } }, { ok: true, json: 'sign in' }]) for (const hits of [0, 2]) assert.equal(state(await check(r), { hits }), 'unchecked');
  assert.equal(state(await indexCheck(ids, async () => { throw new Error('x'); }, async () => page())), 'unchecked');
  assert.equal(state(await indexCheck([], async () => reply(), async () => page())), 'unchecked');
  // Stored before this check existed: a 0 is in doubt. A count above 0 is left as it was.
  assert.equal(state(null), 'old');
  assert.equal(state(null, { hits: 2 }), null);

  assert.equal(state(none, { built: false }), null, 'Build never ran here');
  assert.equal(indexState({ built: true, keywordRun: null }), null);

  assert.match(indexLine('none', none), /^Confluence hasn't indexed the new pages yet.*none of the 3 pages.*several hours/);
  assert.match(indexLine('some', some), /1 of the 3 pages/);
  assert.match(indexLine('unchecked', { failed: true }), /couldn't check/);
  assert.equal(indexLine(null, none), null);
  for (const s of ['none', 'some', 'unchecked', 'old']) assert.doesNotMatch(indexLine(s, none), /!|—/);

  // The sent log page says it beside the count. Nothing is added to a search without a check (every older ledger), and the hash doesn't read it.
  const l = { ...newLedger({ requestKey: 'REC-1', received: '2026-12-17', scope: { custodians: [], from: '2026-09-01', to: '2026-12-31', keywordPhrase: 'x' } }), keywordRun: { cql: 'x', at: 'T', hits: 0 } };
  const withIndex = i => ({ ...l, keywordRun: { ...l.keywordRun, index: i } });
  const logLine = x => renderLogPage(x, { agency: 'A', today: '2026-12-17' }).match(/<p>(Keyword search T[^<]*)<\/p>/)[1];
  assert.equal(logLine(l), 'Keyword search T: x, 0 hits.');
  assert.equal(logLine(withIndex({ of: 3, found: 3 })), 'Keyword search T: x, 0 hits.');
  assert.equal(logLine(withIndex(none)), "Keyword search T: x, 0 hits. This count isn't complete: Confluence's search listed none of the 3 demo pages on this site when it ran.");
  assert.equal(logLine(withIndex(some)), "Keyword search T: x, 0 hits. This count may be too low: Confluence's search listed only 1 of the 3 demo pages on this site when it ran.");
  assert.equal(logLine(withIndex({ failed: true })), "Keyword search T: x, 0 hits. This count may be too low: Silcrow couldn't check whether Confluence had indexed the demo pages on this site.");
  for (const i of [none, some, { failed: true }]) assert.equal(ledgerHash(withIndex(i)), ledgerHash(l));

  // Every keyword search asks, as the signed-in user, and asks before it searches: a page indexed in
  // between is then called missing, never taken for a page the keywords didn't match.
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const body = index.slice(index.indexOf("resolver.define('keywordSearch'"));
  const asked = body.indexOf('const { index, pages } = await checkIndex();');
  assert.ok(asked > 0 && asked < body.indexOf('/wiki/rest/api/search?cql='), 'the check comes first, whatever the count');
  assert.match(index, /rest\('confluence', 'GET', route`\/wiki\/rest\/api\/search\?cql=\$\{indexCheckCql\(ids\)\}&limit=100`\)/);
  assert.doesNotMatch(index, /requestCreated/);
  assert.equal(index.match(/answerKey\(\{[^\n]*, index(: [^\n]*)? \}\)/g).length, 2, 'the panel and the setup page both tell the key');
});

// Dec 17, a judge's first run: REC-12, typed, "ransomware". The panel read keyword 0 and Compare showed a full table while
// Confluence had indexed none of Build's pages.
test('a typed request gets the same index check as a sample, and a site where Build never ran gets none', () => {
  const seed = { sampleRequestKey: 'REC-1', map: { pages: { a: { id: '11' }, b: { id: '12' } } } };
  assert.deepEqual(builtPageIds(seed), ['11', '12']);
  for (const s of [null, undefined, {}, { map: {} }, { map: { pages: {} } }]) assert.deepEqual(builtPageIds(s), []);

  // No Build pages: nothing shows now, and a Build that comes later doesn't turn this 0 into an earlier version's search.
  for (const built of [false, true]) assert.equal(indexState({ built, keywordRun: { hits: 0, index: { of: 0, found: 0 } } }), null);
  assert.equal(indexRecordLine({ of: 0, found: 0 }), null);

  // The comparison a typed request gets (no answer key): a reason and no table.
  const scope = { custodians: [{ accountId: 'a1', name: 'Cassi Owens' }], from: '2026-09-01', to: '2026-12-31', keywordPhrase: 'ransomware' };
  const found = { pageAri: 'ari:cloud:confluence:c:page/11', pageId: '11', title: 'After-action report', paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-1', via: 'remote_link' }] };
  const l = mergeKeywordHits(mergeRun(newLedger({ requestKey: 'REC-12', received: '2026-12-17', scope }), { at: '2026-12-17T20:00:00.000Z', queries: [], coverage: {} }, [found]), []);
  const ledger = { ...l, keywordRun: { cql: 'x', at: '2026-12-17T20:00:00.000Z', hits: 0, index: { of: 66, found: 0 } } };
  const state = indexState({ built: builtPageIds(seed).length > 0, keywordRun: ledger.keywordRun });
  assert.deepEqual(compareSearches(ledger, { index: state }), { reason: "No comparison yet. Confluence hasn't indexed the new pages, so the keyword side is incomplete." });

  // index.js doesn't load outside Forge: neither the check nor the view asks whether the request is a sample.
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /const index = indexState\(\{ built: builtPageIds\(seed\)\.length > 0, keywordRun: ledger\.keywordRun \}\);/);
  const at = index.indexOf('async function checkIndex()');
  assert.ok(at > 0);
  assert.doesNotMatch(index.slice(at, index.indexOf('\n}', at)), /isSeededSample/);
});
