// While Confluence indexes the pages Build made, Silcrow reads the missing ones itself and matches the phrase in code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchesWords, checkAndRead, indexState, indexLine, indexRecordLine, directLine } from '../src/ledger/searchindex.js';
import { newLedger, mergeKeywordHits, ledgerHash } from '../src/ledger/state.js';
import { renderLogPage } from '../src/ledger/logpage.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));

test('the word rule gives the pages Confluence search gave, on all eight labeled requests', () => {
  const pages = json('../src/seed/corpus.json').pages;
  let n = 0;
  for (const [labels, results] of [['labels', '2026-11-14-labels'], ['heldout', '2026-11-14-heldout']]) {
    const raw = json(`../eval/${labels}.json`), byId = new Map((raw.requests || raw).map(l => [l.id, l]));
    for (const r of json(`../eval/results/${results}.json`).requests) {
      // The recorded lists also hold Silcrow's own search record page, which the app leaves out of every search.
      const recorded = r.keyword.filter(k => !k.startsWith('other:Search record ')).sort(), phrase = byId.get(r.requestId).keywordPhrase;
      assert.deepEqual(pages.filter(p => matchesWords(phrase, p.title, p.body)).map(p => p.ref).sort(), recorded, phrase);
      n++;
    }
  }
  assert.equal(n, 8);
});

test('whole words in any order and case; an empty phrase matches nothing', () => {
  assert.ok(matchesWords('Elm Street drainage', 'Tree notice', 'Crews on ELM street stay clear of the drainage ditch.'));
  assert.ok(!matchesWords('signal', 'Signals', 'signaling'));
  assert.ok(!matchesWords(' ', 'a', 'b'));
});

test('missing pages are read in one call; the count then stands, and says how it was made', async () => {
  const ids = ['11', '12', '13', '14'], search = found => async () => ({ ok: true, json: { results: found.map(id => ({ content: { id } })) } });
  const page = (id, status = 'current') => ({ id, status, title: 'T', body: { storage: { value: '<p>x</p>' } } });
  const one = async () => ({ ok: true, status: 200, json: { status: 'current' } });
  let asked = [];
  // 14 is gone or closed to this user: Confluence leaves it out of the answer, so it isn't waited for.
  const r = await checkAndRead(ids, search(['11']), one, async m => { asked.push(m); return { ok: true, json: { results: [page('12'), page('13')] } }; });
  assert.deepEqual([r.index, r.pages.length, asked], [{ of: 3, found: 1, read: 2 }, 2, [['12', '13', '14']]]);
  const index = { ...r.index, direct: 1 };
  assert.equal(indexState({ built: true, keywordRun: { hits: 0, index } }), null);
  assert.match(directLine(index), /^Confluence's search listed 1 of the 3 pages Build made, so Silcrow read the other 2 directly, as the clerk, and looked for every word of the phrase\. 1 matched\./);
  assert.match(indexRecordLine(index), /read the other 2 directly/);
  // Archived pages don't count. A read that fails, or doesn't cover everything, leaves today's warning in place.
  assert.equal((await checkAndRead(ids, search([]), one, async () => ({ ok: true, json: { results: [page('12', 'archived')] } }))).pages.length, 0);
  for (const bad of [async () => { throw new Error('x'); }, async () => ({ ok: false }), async () => ({ ok: true, json: { results: [page('12')], _links: { next: '/n' } } })]) {
    const b = await checkAndRead(ids, search(['11']), one, bad);
    assert.deepEqual([b.index, b.pages], [{ of: 4, found: 1 }, []]);
    assert.match(indexLine(indexState({ built: true, keywordRun: { hits: 0, index: b.index } }), b.index), /count may be too low/);
    assert.equal(directLine(b.index), null);
  }
  // Everything indexed: nothing is read.
  asked = [];
  assert.deepEqual((await checkAndRead(ids, search(ids), one, async m => { asked.push(m); })).index, { of: 4, found: 4 });
  assert.deepEqual(asked, []);
});

test('a page read directly is marked on the search record, and the mark goes when Confluence lists it', () => {
  const l = newLedger({ requestKey: 'REC-1', received: '2026-12-17', scope: { custodians: [], from: '2026-09-01', to: '2026-12-31', keywordPhrase: 'x' } });
  const h = { pageAri: 'ari:cloud:confluence:c:page/1', pageId: '1', title: 'One' };
  const direct = mergeKeywordHits(l, [{ ...h, direct: true }]), normal = mergeKeywordHits(l, [h]);
  assert.equal(direct.records[h.pageAri].direct, true);
  assert.equal(direct.records[h.pageAri].candidate.direct, undefined);
  assert.match(renderLogPage(direct, { agency: 'A', today: '2026-12-17' }), /<td>keyword, read directly<\/td>/);
  assert.equal(ledgerHash(mergeKeywordHits(direct, [h])), ledgerHash(normal));
});
