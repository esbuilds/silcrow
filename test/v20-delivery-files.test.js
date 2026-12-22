// What the requester downloads and reads after a send, through the real respond in src/index.js (./sendharness.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene, press, SEND, PHONE, WITHHELD, UNRELATED, WORK_ITEM, ari, doc } from './sendharness.js';
import { sha256 } from '../src/ledger/verify.js';
import { containsPhrase, htmlToText } from '../src/ledger/redact.js';

const ledgerOf = w => w.store['ledger:REC-1'];
const jiraTime = ms => new Date(ms).toISOString().replace('Z', '+0000'); // how Jira writes a time
const soon = () => Date.now() + 1000;

test('an ordinary send goes through in one press, and each file the requester downloads hashes to the stored SHA-256 and to the start printed in the letter', async () => {
  const w = scene(), r = await press('respond', SEND);
  assert.equal(r.error, undefined);
  assert.deepEqual(w.out, ['upload', 'log page', 'declaration', 'letter', 'files', 'resolve']);
  const files = ledgerOf(w).responded.files, letter = w.comments[0].text;
  assert.deepEqual(files.map(f => f.pageAri), [ari('1'), ari('2'), WORK_ITEM], 'a page released whole, a redacted page and a work item');
  assert.deepEqual(w.attachments.map(a => a.name), files.map(f => f.name));
  for (const [n, f] of files.entries()) {
    assert.equal(sha256(w.attachments[n].bytes), f.sha256, f.name);
    assert.ok(letter.includes(`"${f.name}"`) && letter.includes(`SHA-256 ${f.sha256.slice(0, 16)}`), f.name);
  }
  assert.match(w.attachments[0].bytes.toString('utf8'), /Café side 🚦/, 'the bytes are the page, accents and all');
  assert.match(w.attachments[2].bytes.toString('utf8'), /Done on site\./);
});

test('the redacted number and the withheld page are in no file, file name, comment, log page, declaration or public row', async () => {
  const w = scene();
  await press('respond', SEND);
  const seen = {
    ...Object.fromEntries(w.attachments.map(a => [a.name, `${a.name}\n${a.bytes.toString('utf8')}`])),
    comments: w.comments.map(c => c.text).join('\n'),
    ...Object.fromEntries(Object.values(w.pages).filter(p => p.made).map(p => [p.made, `${p.title}\n${p.versions[0].body}`])),
    'public rows': JSON.stringify(w.store['publiclog:rows']), 'public exhibit': JSON.stringify(w.store['publiclog:exhibit']),
  };
  assert.equal(Object.keys(seen).length, 8, 'three files, the comments, two pages, the row and the exhibit');
  for (const [where, text] of Object.entries(seen)) {
    assert.ok(text && text !== 'undefined', `${where} was written`);
    for (const t of [text, htmlToText(text)]) {
      for (const secret of [PHONE, WITHHELD, UNRELATED]) assert.ok(!containsPhrase(t, secret), `${where}: ${secret}`);
      assert.ok(!t.replace(/\D/g, '').includes('5025550147'), `${where}: the digits, from the link behind the number`);
    }
  }
  assert.match(seen['REC-1 - Complaint from a resident.html'], /Call me at \[Redacted, KRS 61\.878\(1\)\(a\)\] after five/);
});

const CHANGED = title => `${title} is no longer the version you decided on. Reload the request, read the record and decide it again, then send. Nothing was sent.`;
const UNKNOWN = title => `Silcrow couldn't tell whether ${title} changed after it was decided, so nothing was sent. Reload the request, read the record and decide it again, then send.`;
const stops = async (w, title, says = CHANGED) => {
  const r = await press('respond', SEND);
  assert.equal(r.error ?? 'it was sent', says(title));
  assert.deepEqual([w.out, w.comments, w.attachments], [[], [], []], 'nothing left the app, not even an upload');
  assert.equal(ledgerOf(w).sending, undefined, 'and no unfinished send is left behind');
};

test('a page edited after it was decided stops the send; deciding again sends the text the clerk has now read', async () => {
  for (const id of ['1', '2']) {
    const w = scene();
    w.pages[id].versions.push({ number: 2, createdAt: new Date(soon()).toISOString(), body: `${w.pages[id].versions[0].body}<p>Her home number is 555-9999.</p>` });
    await stops(w, w.pages[id].title);
  }
  const w = scene();
  w.pages[1].versions.push({ number: 2, createdAt: new Date().toISOString(), body: '<p>Phase 2 runs 45 seconds.</p>' });
  await new Promise(r => setTimeout(r, 5));
  const again = await press('decide', { pageAri: ari('1'), disclosure: { release: true }, rev: 4 });
  assert.equal((await press('respond', { ...SEND, rev: again.ledger.rev })).error, undefined);
  assert.match(w.attachments[0].bytes.toString('utf8'), /45 seconds/);
});

test('a page pinned to the version current at receipt is sent as it was then, whatever was edited since', async () => {
  const w = scene();
  ledgerOf(w).versionChoice = { [ari('1')]: { which: 'receipt', version: 1 } };
  w.pages[1].versions.push({ number: 2, createdAt: new Date(soon()).toISOString(), body: '<p>Her home number is 555-9999.</p>' });
  assert.equal((await press('respond', SEND)).error, undefined);
  assert.match(w.attachments[0].bytes.toString('utf8'), /Phase 2 runs 40 seconds/);
});

test('an edit to a page that is not being released never stops the send', async () => {
  const w = scene();
  for (const id of ['3', '4']) w.pages[id].versions.push({ number: 2, createdAt: new Date(soon()).toISOString(), body: '<p>New.</p>' });
  assert.equal((await press('respond', SEND)).error, undefined);
});

test('new text on a released work item stops the send: a comment added or edited, the summary, the description, a file', async () => {
  const title = 'PWIT-3: Retime the corridor', at = jiraTime(soon());
  const comment = scene();
  comment.workItems['PWIT-3'].comments.push({ id: '2', author: { displayName: 'Cassi Owens' }, created: at, updated: at, body: doc('Her home number is 555-9999.') });
  await stops(comment, title);
  const edited = scene();
  Object.assign(edited.workItems['PWIT-3'].comments[0], { updated: at, body: doc('Her home number is 555-9999.') });
  await stops(edited, title);
  for (const field of ['summary', 'description', 'Attachment']) {
    const w = scene();
    w.workItems['PWIT-3'].fields.updated = at;
    w.workItems['PWIT-3'].histories = [{ created: at, items: [{ field }] }];
    await stops(w, title);
  }
});

test('a time or a history that cannot be read stops the send and says so', async () => {
  const title = 'PWIT-3: Retime the corridor', at = jiraTime(soon());
  const page = scene(); delete page.pages[1].versions[0].createdAt;
  await stops(page, 'Signal timing plan', UNKNOWN);
  const undated = scene(); delete ledgerOf(undated).decidedAt[ari('1')];
  await stops(undated, 'Signal timing plan', UNKNOWN);
  const item = scene(); delete item.workItems['PWIT-3'].fields.updated;
  await stops(item, title, UNKNOWN);
  const comment = scene(); delete comment.workItems['PWIT-3'].comments[0].updated; delete comment.workItems['PWIT-3'].comments[0].created;
  await stops(comment, title, UNKNOWN);
  const silent = scene(); silent.workItems['PWIT-3'].fields.updated = at; // updated since, and Jira doesn't say how
  await stops(silent, title, UNKNOWN);
  const long = scene(); // more changes since the decision than Jira lists
  Object.assign(long.workItems['PWIT-3'], { histories: [{ created: at, items: [{ field: 'status' }] }], total: 101 });
  long.workItems['PWIT-3'].fields.updated = at;
  await stops(long, title, UNKNOWN);
});

const wait = () => new Promise(r => setTimeout(r, 5));
// The panel loads, someone adds text, and the clerk decides from the older screen: the decision is newer than the text.
const decidedFromAnOldScreen = async (pageAri, change) => {
  const w = scene();
  await press('pageVersions'); // what the panel asks for when it loads
  await wait();
  change(w, new Date().toISOString());
  await wait();
  const { ledger } = await press('decide', { pageAri, disclosure: { release: true }, rev: 4 });
  return { w, rev: ledger.rev };
};

test('text added after the panel loaded and before the decision stops the send, until the record is decided again', async () => {
  const cases = [
    [ari('1'), 'Signal timing plan', (w, at) => w.pages[1].versions.push({ number: 2, createdAt: at, body: '<p>Her home number is 555-9999.</p>' })],
    [WORK_ITEM, 'PWIT-3: Retime the corridor', (w, at) => w.workItems['PWIT-3'].comments.push({ id: '2', author: { displayName: 'Cassi Owens' }, created: at, updated: at, body: doc('Her home number is 555-9999.') })],
  ];
  for (const [pageAri, title, change] of cases) {
    const { w, rev } = await decidedFromAnOldScreen(pageAri, change);
    let r = await press('respond', { ...SEND, rev });
    assert.equal(r.error, CHANGED(title));
    assert.deepEqual(w.out, []);
    await press('pageVersions'); // a reload alone
    r = await press('respond', { ...SEND, rev: r.ledger.rev });
    assert.equal(r.error, CHANGED(title), 'a reload does not lift the stop');
    await wait();
    r = await press('decide', { pageAri, disclosure: { release: true }, rev: r.ledger.rev });
    assert.equal((await press('respond', { ...SEND, rev: r.ledger.rev })).error, undefined, 'deciding it again does');
  }
});

test('what the panel had loaded is kept outside the hash, and reloading after a decision changes nothing', async () => {
  scene();
  await press('pageVersions');
  await wait();
  const hash = (await press('getLedger')).hash;
  const r = await press('decide', { pageAri: ari('1'), disclosure: { release: true }, rev: 4 });
  assert.equal(r.hash, hash);
  assert.ok(r.ledger.seen[ari('1')].at < r.ledger.decidedAt[ari('1')]);
  await press('pageVersions');
  assert.equal((await press('respond', { ...SEND, rev: r.ledger.rev })).error, undefined);
});

test('a link, a status change or an older edit on a released work item does not stop the send', async () => {
  const w = scene(), at = jiraTime(soon());
  w.workItems['PWIT-3'].fields.updated = at;
  // Confluence adds such a link by itself when Silcrow's log page names the work item.
  w.workItems['PWIT-3'].histories = [{ created: at, items: [{ field: 'RemoteWorkItemLink' }, { field: 'status' }] }, { created: '2026-11-01T10:00:00.000+0000', items: [{ field: 'description' }] }];
  assert.equal((await press('respond', SEND)).error, undefined);
});
