import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { renderLetter } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { checkRecord, readCheck, sha256 } from '../src/ledger/verify.js';
import { CHECK_SHOWS } from '../src/ledger/copy.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({
  pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }],
});
const run = { at: '2026-11-14T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const OPTS = { agency: 'City of Ashford, Kentucky, Public Works IT (fictional)', today: '2026-11-20' };

function decided() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-11-16', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'u4' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' } });
  l = mergeRun(l, run, [cand('1', 'Corridor retiming field notes'), cand('2', 'Complaint reply draft, 5th and Main')]);
  l = setRelevance(l, ari('1'), true, 'Field notes on the corridor');
  l = setDisclosure(l, ari('1'), true);
  l = setRelevance(l, ari('2'), true, 'Draft reply to a complaint');
  l = setDisclosure(l, ari('2'), false, '61.878(1)(i)', 'A preliminary draft not adopted as final action.');
  return { ...l, collectionTasks: [] };
}

const FILE = { pageAri: ari('1'), name: 'REC-1 - Corridor retiming field notes.html', sha256: sha256('<html>file as uploaded</html>') };

// What respond stores, and what the check reads back, for one untouched send.
function sent() {
  const l = decided();
  const body = renderLogPage(l, { ...OPTS, files: [FILE] });
  const ledger = { ...l, responded: { at: '2026-11-20T15:00:00Z', logPageId: '900', logPageVersion: 1, logPageSha256: sha256(body), ledgerHash: ledgerHash(l), files: [FILE] } };
  return { ledger, page: { body, version: 1, editor: 'Dana Clerk' }, attachments: [FILE.name, 'unrelated.png'] };
}

test('an untouched record passes all three lines', () => {
  const { ledger, page, attachments } = sent();
  const r = checkRecord(ledger, { page, attachments });
  assert.equal(r.ok, true);
  assert.equal(r.lines.length, 3);
  assert.ok(r.lines.every(x => x.ok), JSON.stringify(r.lines));
});

test('one changed character in the page body fails line two', () => {
  const { ledger, page, attachments } = sent();
  const i = page.body.indexOf('Field notes on the corridor');
  const body = page.body.slice(0, i) + 'f' + page.body.slice(i + 1);
  const r = checkRecord(ledger, { page: { ...page, body }, attachments });
  assert.equal(r.ok, false);
  assert.deepEqual(r.lines.map(x => x.ok), [true, false, true]);
  assert.match(r.lines[1].text, /no longer matches/);
});

test('page version 2 fails line two and names the editor', () => {
  const { ledger, page, attachments } = sent();
  const body = page.body.replace('Field notes on the corridor', 'Notes');
  const r = checkRecord(ledger, { page: { ...page, body, version: 2, editor: 'Ryan Lee' }, attachments });
  assert.deepEqual(r.lines.map(x => x.ok), [true, false, true]);
  assert.match(r.lines[1].text, /The log page was edited after the response was sent \(version 2\)/);
  assert.match(r.lines[1].text, /Ryan Lee/);
});

// REC-71, Dec 17: a viewer who couldn't open the request was told the record "no longer matches". Unread isn't changed.
test('one released file and several each read as a sentence', () => {
  const { ledger, page, attachments } = sent(), files = n => ({ ...ledger, responded: { ...ledger.responded, files: Array.from({ length: n }, () => FILE) } });
  assert.equal(checkRecord(files(1), { page, attachments }).lines[2].text, 'The released file is still on the request.');
  assert.equal(checkRecord(files(2), { page, attachments }).lines[2].text, 'All 2 released files are still on the request.');
});

test("what couldn't be read is neither a match nor a difference, and a real difference still wins", () => {
  const { ledger, page, attachments } = sent(), states = r => [r.state, r.ok, ...r.lines.map(x => x.state)];
  const noPage = checkRecord(ledger, { page: null, attachments });
  assert.deepEqual(states(noPage), ['unread', null, 'matches', 'unread', 'matches']);
  assert.equal(noPage.lines[1].text, "The log page could not be read, so it wasn't checked. It may have been deleted, moved or restricted.");
  const noFiles = checkRecord(ledger, { page, attachments: null });
  assert.deepEqual(states(noFiles), ['unread', null, 'matches', 'matches', 'unread']);
  assert.equal(noFiles.lines[2].text, "The files on the request could not be read, so they weren't checked. You may not have access to the request.");
  assert.deepEqual(states(checkRecord(ledger, { page: { ...page, body: page.body.replace('Field notes', 'Notes') }, attachments: null })), ['differs', false, 'matches', 'differs', 'unread']);
  assert.deepEqual(states(checkRecord(ledger, { page, attachments })), ['matches', true, 'matches', 'matches', 'matches']);
  // Moved on, and neither the written version nor its hash is there to compare: that is unread too.
  const bare = { ...ledger, responded: { ...ledger.responded, logPageSha256: undefined } };
  assert.equal(checkRecord(bare, { page: { ...page, version: 3, original: null }, attachments }).lines[1].state, 'unread');
});

test('readCheck: a refused read, or an answer without the field, is unread and never "missing"', async () => {
  const { ledger, page } = sent();
  const get = over => async (product, method, path) => {
    const p = String(path?.value ?? path);
    if (p.includes('attachment')) return over.issue;
    if (p.includes('/pages/')) return over.page ?? { ok: true, json: { version: { number: 1 }, body: { storage: { value: page.body } } } };
    return { ok: false };
  };
  for (const issue of [{ ok: false, status: 404 }, { ok: true, json: { fields: {} } }]) assert.deepEqual((await readCheck('REC-1', ledger, get({ issue }))).lines.map(l => l.state), ['matches', 'matches', 'unread']);
  const files = { ok: true, json: { fields: { attachment: [{ filename: FILE.name }] } } };
  assert.equal((await readCheck('REC-1', ledger, get({ issue: files }))).state, 'matches');
  assert.equal((await readCheck('REC-1', ledger, get({ issue: files, page: { ok: true, json: { version: { number: 1 } } } }))).lines[1].state, 'unread');
  assert.equal((await readCheck('REC-1', ledger, get({ issue: { ok: true, json: { fields: { attachment: [] } } } }))).lines[2].state, 'differs', 'read, and the file is gone');
});

test('red only for a difference: the banner title, its color and the panel label for each outcome', () => {
  assert.deepEqual(['matches', 'differs', 'unread'].map(s => [CHECK_SHOWS[s].banner, CHECK_SHOWS[s].lozenge, CHECK_SHOWS[s].label]),
    [['success', 'success', 'Matches'], ['error', 'removed', 'Does not match'], ['information', 'default', "Couldn't be checked"]]);
  assert.equal(CHECK_SHOWS.differs.title('REC-1'), 'This record no longer matches what was sent on REC-1');
  assert.equal(CHECK_SHOWS.unread.title('REC-1'), "Part of this record couldn't be checked against what was sent on REC-1");
  for (const f of ['banner', 'panel']) assert.match(readFileSync(new URL(`../src/frontend/${f}.jsx`, import.meta.url), 'utf8'), /CHECK_SHOWS\[/, f);
});

test('a changed decision in the stored ledger fails line one', () => {
  const { ledger, page, attachments } = sent();
  const changed = { ...setDisclosure({ ...ledger, responded: undefined }, ari('2'), true), responded: ledger.responded }; // an edit made outside the app
  const r = checkRecord(changed, { page, attachments });
  assert.deepEqual(r.lines.map(x => x.ok), [false, true, true]);
  assert.match(r.lines[0].text, /changed after the response was sent/);
});

test('a removed file fails line three and is named; a response with no files skips line three', () => {
  const { ledger, page } = sent();
  const r = checkRecord(ledger, { page, attachments: ['unrelated.png'] });
  assert.deepEqual(r.lines.map(x => x.ok), [true, true, false]);
  assert.match(r.lines[2].text, /Corridor retiming field notes/);
  const none = { ...ledger, responded: { ...ledger.responded, files: [] } };
  const r2 = checkRecord(none, { page, attachments: null });
  assert.equal(r2.lines[2].ok, true);
  assert.match(r2.lines[2].text, /No files/);
});

test('a response sent before the check existed says so and passes nothing', () => {
  const { ledger, page, attachments } = sent();
  const old = { ...ledger, responded: { at: ledger.responded.at, logPageUrl: 'x' } };
  const r = checkRecord(old, { page, attachments });
  assert.equal(r.state, 'unread');
  assert.equal(r.lines.length, 1);
  assert.match(r.lines[0].text, /before/);
});

test('the letter gives each released file a SHA-256 prefix; without hashes it is unchanged', () => {
  const l = decided();
  const plain = renderLetter(l, OPTS);
  const withHashes = renderLetter(l, { ...OPTS, files: [FILE] });
  assert.ok(!plain.includes('SHA-256'));
  assert.ok(withHashes.includes(`(attached as "${FILE.name}", SHA-256 ${FILE.sha256.slice(0, 16)})`));
  assert.ok(!withHashes.includes(FILE.sha256.slice(0, 17)), 'the letter carries the prefix only');
  assert.equal(withHashes.split('\n').filter(x => !plain.includes(x)).length, 2, 'one changed record line and one explaining sentence');
});

test('the log page carries each file\'s full SHA-256; without hashes it is unchanged', () => {
  const l = decided();
  assert.ok(!renderLogPage(l, OPTS).includes('SHA-256'));
  assert.ok(renderLogPage(l, { ...OPTS, files: [FILE] }).includes(`File sent: ${FILE.name}, SHA-256 ${FILE.sha256}`));
});

test('sha256 hashes the UTF-8 bytes', () => {
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256('é'), sha256(Buffer.from('é', 'utf8')));
});

// verifyRecord in src/index.js imports Forge, so it cannot run here. It must only read.
test('verifyRecord reads only: no writes, no saved ledger', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('verifyRecord'");
  assert.notEqual(start, -1, 'verifyRecord resolver missing');
  const body = src.slice(start, src.indexOf('resolver.define(', start + 1));
  for (const w of ["'POST'", "'PUT'", "'DELETE'", 'kv.set', 'kv.delete', 'save(']) assert.ok(!body.includes(w), `verifyRecord contains ${w}`);
});
