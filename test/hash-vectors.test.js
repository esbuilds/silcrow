// docs/hash-vectors.json against the app's own hashing (src/ledger/verify.js, src/ledger/state.js) and against the
// pure block of docs/verify.html, run here as it runs in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { sha256 } from '../src/ledger/verify.js';
import { ledgerHash, newLedger, mergeRun, setRelevance, setDisclosure } from '../src/ledger/state.js';
import { renderLetter, fileFingerprints } from '../src/ledger/letter.js';

const doc = p => readFileSync(new URL(`../docs/${p}`, import.meta.url), 'utf8');
const V = JSON.parse(doc('hash-vectors.json'));
const page = doc('verify.html');
const core = {};
vm.runInNewContext(page.match(/<script id="core">([\s\S]*?)<\/script>/)[1] + ';this.parseLetter=parseLetter;this.compare=compare;', core);

test('file vectors: SHA-256 of the UTF-8 bytes, and the letter shows the first 16', () => {
  for (const v of V.files) {
    assert.equal(sha256(v.utf8), v.sha256, v.about);
    assert.equal(createHash('sha256').update(Buffer.from(v.utf8, 'utf8')).digest('hex'), v.sha256, v.about);
    assert.equal(v.letterShows, v.sha256.slice(0, 16));
  }
  assert.equal(V.files[0].sha256, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); // SHA-256 of nothing, a published constant
});

test('search record vectors: ledgerHash, and SHA-256 of the written-out canonical text', () => {
  for (const v of V.searchRecord) {
    assert.equal(ledgerHash(v.ledger), v.sha256, v.about);
    assert.equal(sha256(v.canonical), v.sha256, v.about);
  }
  assert.equal(V.searchRecord[1].sha256, V.searchRecord[0].sha256, 'fields outside the five change nothing');
  assert.equal(V.searchRecord[2].sha256, V.searchRecord[0].sha256, 'input key order changes nothing');
  assert.notEqual(V.searchRecord[3].sha256, V.searchRecord[0].sha256, 'one character changes the hash');
});

test("letter vectors: the page's own parser and comparison", () => {
  for (const v of V.letters) {
    const parsed = JSON.parse(JSON.stringify(core.parseLetter(v.text)));
    assert.deepEqual(parsed, v.parsed, v.about);
    assert.deepEqual(JSON.parse(JSON.stringify(core.compare(parsed.files, v.compare.got))), v.compare.rows, v.about);
  }
});

test("the page reads a letter the app's own renderLetter wrote", () => {
  const ari = id => `ari:cloud:confluence:c:page/${id}`;
  const cand = (id, title) => ({ pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
    paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }] });
  let l = newLedger({ requestKey: 'REC-1', received: '2026-11-16', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'u4' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'x' } });
  l = mergeRun(l, { at: '2026-11-14T15:00:00.000Z', ms: 1, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } },
    [cand('1', 'Corridor retiming field notes (October)'), cand('2', 'Complaint log')]);
  for (const id of ['1', '2']) { l = setRelevance(l, ari(id), true, 'on point'); l = setDisclosure(l, ari(id), true); }
  const built = [{ pageAri: ari('1'), name: 'REC-1 - Corridor retiming field notes (October).html', content: '<p>one</p>' }, { pageAri: ari('2'), name: 'REC-1 - Complaint log.html', content: '<p>two</p>' }];
  const text = renderLetter({ ...l, collectionTasks: [] }, { agency: 'Ashford (fictional)', today: '2026-11-20', files: fileFingerprints(built) });
  const parsed = JSON.parse(JSON.stringify(core.parseLetter(text)));
  assert.deepEqual(parsed.files.map(f => f.name), built.map(f => f.name));
  assert.deepEqual(parsed.files.map(f => f.prefix), built.map(f => sha256(f.content).slice(0, 16)));
  assert.equal(parsed.searchRecord, ledgerHash(l));
  const rows = JSON.parse(JSON.stringify(core.compare(parsed.files, [{ name: built[0].name, sha256: sha256('<p>one</p>') }, { name: built[1].name, sha256: sha256('<p>tw0</p>') }])));
  assert.deepEqual(rows.map(r => r.result), ['match', 'DOES NOT MATCH']);
});

test('the verifier page makes no network calls: a CSP blocks them, and no URL is fetched', () => {
  assert.match(page, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(page, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|<link |src="http|<img /);
});
