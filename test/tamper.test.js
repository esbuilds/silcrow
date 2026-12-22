import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageLines, changedLines, restoreLogPage } from '../src/ledger/tamper.js';
import { checkRecord, sha256 } from '../src/ledger/verify.js';

const HASH = 'a'.repeat(64);
const PAGE = `<h2>Search record for REC-1</h2><p>Received 2026-12-12. Decision due 2026-12-21 under KRS 61.880(1).</p>`
  + `<table><tbody><tr><th>Record</th><th>Relevance</th></tr><tr><td>Corridor retiming field notes</td><td>Responsive: Field notes &amp; timing</td></tr></tbody></table>`
  + `<p>Search record hash (scope, records and decisions): ${HASH}</p>`;
const EDITED = PAGE.replace('2026-12-21', '2026-12-28');

test('pageLines: one line per paragraph and table row, tags gone, entities read', () => {
  assert.deepEqual(pageLines(PAGE), [
    'Search record for REC-1', 'Received 2026-12-12. Decision due 2026-12-21 under KRS 61.880(1).',
    'Record Relevance', 'Corridor retiming field notes Responsive: Field notes & timing',
    `Search record hash (scope, records and decisions): ${HASH}`,
  ]);
});

test('no change: no changed lines', () => {
  assert.deepEqual(changedLines(PAGE, PAGE), { changed: [], more: 0 });
});

test('one changed line: the due date as written next to the due date now', () => {
  assert.deepEqual(changedLines(PAGE, EDITED), { changed: [{
    was: 'Received 2026-12-12. Decision due 2026-12-21 under KRS 61.880(1).',
    now: 'Received 2026-12-12. Decision due 2026-12-28 under KRS 61.880(1).',
  }], more: 0 });
});

// Confluence's editor rewrites the whole page on any save: cells get p tags, attributes and a colgroup, and typographic
// characters become entities. Only what a person changed may show (REC-71, Dec 17).
const editorSaved = html => html.replace(/<(t[hd])>([\s\S]*?)<\/\1>/g, (_, t, x) => `<${t}><p local-id="a1">${x.replace(/<br\/>/g, '</p><p local-id="b2">')}</p></${t}>`)
  .replace(/<table><tbody>/g, '<table data-table-width="760" data-layout="default" ac:local-id="c3"><colgroup><col style="width: 340.0px;" /><col /></colgroup><tbody>')
  .replace(/’/g, '&rsquo;').replace(/“/g, '&ldquo;').replace(/”/g, '&rdquo;').replace(/–/g, '&ndash;').replace(/é/g, '&eacute;').replace(/§/g, '&sect;');
const ROWS = PAGE.replace('</tr></tbody>', '</tr><tr><td>Café sign – “5th” & Main’s §4</td><td>Cassi Owens (assigned), PWIT-11<br/>Cassi Owens (reported), PWIT-12</td></tr></tbody>').replace('” & Main', '” &amp; Main');

test('a table row is one line however the editor wrapped its cells, so untouched rows never show as changed', () => {
  assert.deepEqual(changedLines(ROWS, editorSaved(ROWS)), { changed: [], more: 0 });
  const edited = editorSaved(ROWS).replace('Decision due 2026-12-21', 'Decision due 2026-12-28');
  assert.deepEqual(changedLines(ROWS, edited).changed.map(c => c.now), ['Received 2026-12-12. Decision due 2026-12-28 under KRS 61.880(1).']);
  const cell = editorSaved(ROWS).replace('Field notes &amp; timing', 'Nothing here');
  assert.deepEqual(changedLines(ROWS, cell), { changed: [{ was: 'Corridor retiming field notes Responsive: Field notes & timing', now: 'Corridor retiming field notes Responsive: Nothing here' }], more: 0 });
});

// The searches table prints each query's parameters, which carry account ids (REC-71, on camera).
// A log page as the app wrote it, and the same page after a person changed the due date in Confluence's editor
// (test/fixtures, saved Dec 17 from a fictional request; the account id in them is made up).
test('a real editor save: one changed line, the one the person changed, though every cell was rewritten', () => {
  const read = f => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'), wrote = read('log-as-written.html'), saved = read('log-editor-saved.html');
  assert.equal((saved.match(/<t[dh][^>]*><p/g) || []).length, 209);
  assert.deepEqual(changedLines(wrote, saved), { changed: [{ was: 'Received 2026-12-17. Decision due 2026-12-28 under KRS 61.880(1).', now: 'Received 2026-12-17. Decision due 2027-01-04 under KRS 61.880(1).' }], more: 0 });
});

test('the changed lines name a person, or leave the id out, and still show that an id was changed', () => {
  const A = '712020:5fb4febc-facf-4d60-9a76-a1c699aa0001', B = '5fb4febcfacfd60076a1c699', row = (id, rows) => `<p>assignedToLinkingPages {"userId":"ari:cloud:identity::user/${id}"} ${rows}</p><p>${HASH}</p>`;
  const names = { [A]: 'Cassi Owens' };
  assert.deepEqual(changedLines(row(A, 17), row(A, 18), 10, names).changed, [{ was: 'assignedToLinkingPages {"userId":"Cassi Owens"} 17', now: 'assignedToLinkingPages {"userId":"Cassi Owens"} 18' }]);
  assert.deepEqual(changedLines(row(B, 17), row(B, 18), 10, names).changed, [{ was: 'assignedToLinkingPages {"userId":"(account)"} 17', now: 'assignedToLinkingPages {"userId":"(account)"} 18' }]);
  assert.deepEqual(changedLines(row(B, 17), row(B.replace('5', '6'), 17)).changed, [{ was: 'assignedToLinkingPages {"userId":"(account)"} 17', now: 'assignedToLinkingPages {"userId":"(account)"} 17 (a different account)' }]);
  assert.equal(changedLines(`<p>${HASH}</p>`, `<p>${'b'.repeat(64)}</p>`).changed[0].was, HASH, 'a hash is not an account id');
  // Through the check, with the names the stored record already holds.
  const l = { ...ledgerFor(), scope: { custodians: [{ name: 'Cassi Owens', accountId: A }] } };
  const line = checkRecord(l, { page: { body: row(A, 18), version: 2, editor: null, original: row(A, 17) }, attachments: [] }).lines[1];
  assert.doesNotMatch(JSON.stringify(line), /712020/);
  assert.match(line.diff.changed[0].now, /Cassi Owens/);
});

test('many changed lines: ten shown, the rest counted; added and removed lines pair with null', () => {
  const para = n => Array.from({ length: n }, (_, i) => `<p>Line ${i}</p>`).join('');
  const was = `<p>Keep</p>${para(14)}<p>Gone</p>`, now = `<p>Keep</p>${para(14).replace(/Line/g, 'Row')}<p>New one</p><p>New two</p>`;
  const d = changedLines(was, now);
  assert.equal(d.changed.length, 10);
  assert.equal(d.more, 6);
  assert.deepEqual(d.changed[0], { was: 'Line 0', now: 'Row 0' });
  const all = changedLines(was, now, 100).changed;
  assert.deepEqual(all.at(-1), { was: null, now: 'New two' });
  assert.deepEqual(changedLines('<p>a</p><p>b</p>', '<p>a</p>').changed, [{ was: 'b', now: null }]);
});

test('a long row is cut to the stretch around the change', () => {
  const long = w => `<p>${'x'.repeat(300)} ${w} ${'y'.repeat(300)}</p>`;
  const [c] = changedLines(long('Release'), long('Withhold')).changed;
  assert.ok(c.was.length <= 166 && c.now.length <= 166, `${c.was.length}`);
  assert.ok(c.was.startsWith('...') && c.was.includes('Release'));
  assert.ok(c.now.includes('Withhold'));
});

// checkRecord with the page at version 2 and the written version read for the diff.
const sent = { at: '2026-12-12T15:00:00Z', logPageId: '900', logPageVersion: 1, logPageSha256: sha256(PAGE), ledgerHash: HASH, files: [] };
const ledgerOf = () => ({ responded: sent });

test('an edited page at version 2: does not match, lists the changed line, offers restore', () => {
  const line = checkLine({ body: EDITED, version: 2, editor: 'Cassi Owens', original: PAGE });
  assert.equal(line.ok, false);
  assert.equal(line.text, 'The log page was edited after the response was sent (version 2). The app wrote version 1. Last edited by Cassi Owens.');
  assert.equal(line.restore, true);
  assert.equal(line.diff.wrote, 1);
  assert.equal(line.diff.changed[0].now, 'Received 2026-12-12. Decision due 2026-12-28 under KRS 61.880(1).');
});

test('version 1 unreadable: the line still fails, with no diff and no restore', () => {
  const line = checkLine({ body: EDITED, version: 2, editor: null, original: null });
  assert.equal(line.ok, false);
  assert.equal(line.diff, undefined);
  assert.equal(line.restore, undefined);
});

test('restored as version 3: reads exactly as written, so it matches', () => {
  const line = checkLine({ body: PAGE, version: 3, editor: 'Dana Clerk', original: PAGE });
  assert.equal(line.ok, true);
  assert.equal(line.text, 'The log page is at version 3 and reads exactly as the app wrote it in version 1, with the same hash.');
});

function checkLine(page) {
  return checkRecord(ledgerFor(), { page, attachments: [] }).lines[1];
}
function ledgerFor() {
  // ledgerHash of this minimal ledger won't equal HASH, so line one fails; these tests read line two only.
  return { ...ledgerOf(), records: {}, scope: { custodians: [] }, runs: [] };
}

// restoreLogPage with fake Confluence reads and write.
const pageAt = (version, body) => ({ ok: true, status: 200, json: { id: '900', title: 'Production log REC-1', version: { number: version }, body: { storage: { value: body } } } });
const fakeIo = ({ now = pageAt(2, EDITED), was = pageAt(1, PAGE), put = b => ({ ok: true, status: 200, json: { version: { number: b.version.number } } }) } = {}) => {
  const writes = [];
  return { writes, read: async v => (v == null ? now : was), write: async b => { writes.push(b); return put(b); } };
};

test('restore success: publishes version 1 as version 3 and says the edit stays in history', async () => {
  const io = fakeIo();
  const r = await restoreLogPage(sent, io);
  assert.deepEqual(r, { restored: 3, text: 'Restored as version 3; the edited version stays in the page history.' });
  assert.equal(io.writes.length, 1);
  assert.equal(io.writes[0].body.value, PAGE);
  assert.equal(io.writes[0].version.number, 3);
  assert.equal(io.writes[0].title, 'Production log REC-1');
  assert.equal(io.writes[0].status, 'current');
});

test('restore failure: a refused write changes nothing and says why', async () => {
  const io = fakeIo({ put: () => ({ ok: false, status: 403, json: {} }) });
  const r = await restoreLogPage(sent, io);
  assert.equal(r.error, 'The page was not restored (403); you may not have permission to edit it. Nothing was changed.');
  assert.equal(r.restored, undefined);
});

test('restore refuses without writing when a read fails, version 1 lacks the hash, or nothing changed', async () => {
  for (const [io, want] of [
    [fakeIo({ was: { ok: false, status: 404, json: {} } }), /could not be read \(404\)/],
    [fakeIo({ was: pageAt(1, '<p>someone else</p>') }), /doesn't read as the app wrote it/],
    [fakeIo({ now: pageAt(3, PAGE) }), /already reads as the app wrote it in version 1/],
  ]) {
    const r = await restoreLogPage(sent, io);
    assert.match(r.error || r.text, want);
    assert.equal(io.writes.length, 0);
  }
});

test('the restore resolver lives apart from verifyRecord, which stays read-only', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('restoreLogPage'");
  assert.notEqual(start, -1);
  assert.ok(src.slice(start, src.indexOf('resolver.define(', start + 1)).includes("'PUT'"));
});
