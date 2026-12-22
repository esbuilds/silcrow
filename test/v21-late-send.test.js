// Sending a page a rerun found to the requester (sendFind and checkFind), through the real handlers of src/index.js and
// src/forge.js (./sendharness.js), and the screen it happens on (src/frontend/findreview.jsx).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { scene, press, SEND, PHONE, ari } from './sendharness.js';
import { ledgerHash } from '../src/ledger/state.js';
import { WRITE_RESOLVERS, REFUSED_LINE } from '../src/authz.js';
import { sha256 } from '../src/ledger/verify.js';
import * as copy from '../src/ledger/copy.js';

const PAGE = '9', KEY = 'late-send:REC-1:9', TITLE = 'Signal [cabinet] photos (draft)', BODY = '<p>The cabinet at Fifth and Main, <b>June</b>.</p>';
const NAME = 'REC-1 - Found later - Signal cabinet photos draft.html';
const find = { pageAri: ari(PAGE), title: TITLE, webUrl: 'https://x.atlassian.net/wiki/pages/9', lastUpdatedAt: '2026-11-10T10:00:00Z', paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }] };
// REC-1 answered, then a rerun that found page 9 (version 1), decided Needs follow-up unless status says otherwise.
async function late({ status = 'follow-up', body = BODY, title = TITLE } = {}) {
  const w = scene();
  assert.equal((await press('respond', SEND)).error, undefined);
  w.pages[PAGE] = { title, versions: [{ number: 1, createdAt: '2026-11-10T10:00:00.000Z', body }] };
  w.store['rerun:REC-1'] = { at: '2026-12-18T10:00:00.000Z', sealedAt: '2026-12-15T10:00:00.000Z', failed: 0, before: [{ ...find, title }], after: [] };
  if (status) assert.equal((await press('reviewFind', { pageId: PAGE, version: 1, status, reason: 'Same cabinet', rev: w.store['ledger:REC-1'].rev, reviewRev: 0 })).error, undefined);
  w.out.length = 0;
  return w;
}
const ask = (w, over = {}) => ({ pageId: PAGE, version: 1, rev: w.store['ledger:REC-1'].rev, reviewRev: 1, confirmed: true, ...over });
const photo = w => structuredClone({ store: Object.fromEntries(Object.entries(w.store).filter(([k]) => k !== KEY)), comments: w.comments, files: w.attachments, pages: w.pages, resolved: w.resolved });
const sent = w => w.attachments.filter(a => a.name === NAME).length;

test('late send: one public reply with the page and its fingerprint, recorded beside the decision, and the first response stays as it was', async () => {
  const w = await late(), was = photo(w);
  const r = await press('sendFind', ask(w), 'clerk2');
  assert.equal(r.error, undefined);
  assert.deepEqual(w.out, ['upload', 'files'], 'one reply, and no letter, log page or status change');
  const now = photo(w), file = now.files.at(-1), reply = now.comments.at(-1), html = w.attachments.at(-1).bytes.toString('utf8');
  assert.deepEqual([now.files.length, now.comments.length], [was.files.length + 1, was.comments.length + 1]);
  assert.deepEqual({ ...now, files: now.files.slice(0, -1), comments: now.comments.slice(0, -1) }, was, 'letter, files, log page, ledger, decision and public log row');
  assert.equal(ledgerHash(now.store['ledger:REC-1']), now.store['ledger:REC-1'].responded.ledgerHash);
  assert.equal(file.name, NAME, 'no character the comment would read as markup');
  assert.ok(html.includes(BODY) && html.includes('version 1') && reply.public);
  // Jira draws a request key in a comment as a link card, so the sentences leave it out; only the file's name has it.
  const said = reply.text.split('\n\n');
  assert.match(said[0], /^We found another record for your request after our response of [A-Z][a-z]{2} \d+, 20\d\d\.$/);
  assert.ok(said[1].startsWith('Its full text is attached to this reply, with nothing redacted (attached as "'));
  assert.ok(!reply.text.replace(NAME, '').includes('REC-1'));
  const page = readFileSync(new URL('../docs/verify.html', import.meta.url), 'utf8'); // the checker's own parser reads the reply
  const parse = new Function(`${page.slice(page.indexOf('function parseLetter('), page.indexOf('// entries: from parseLetter'))} return parseLetter;`)();
  assert.deepEqual(parse(reply.text).files, [{ name: NAME, prefix: sha256(html).slice(0, 16) }]);
  const { at, sentAt, commentId, ...kept } = w.store[KEY];
  assert.ok(Date.parse(at) && Date.parse(sentAt));
  assert.equal(commentId, reply.id);
  assert.deepEqual(kept, { by: 'clerk2', version: 1, name: NAME, sha256: sha256(html), statement: copy.lateStatement(1) });
  assert.deepEqual(r.rerun.before[0].review.sent, { at: sentAt, byName: 'Name of clerk2', version: 1, sha256: sha256(html).slice(0, 16) });
  assert.equal((await press('verifyRecord')).state, 'matches');
});

test('late send: every refusal sends nothing and stores nothing', async () => {
  const edit1 = w => w.pages[PAGE].versions.push({ number: 2, createdAt: new Date().toISOString(), body: '<p>new</p>' });
  const cases = [
    ['no Resolve issues', {}, {}, new RegExp(REFUSED_LINE.slice(0, 40)), w => { w.denied = ['clerk']; }],
    ['box not ticked', {}, { confirmed: undefined }, /Tick the box/],
    ['ticked with something else', {}, { confirmed: 'yes' }, /Tick the box/],
    ['not decided', { status: null }, { reviewRev: 0 }, /Decide Needs follow-up/],
    ['outside this request', { status: 'outside' }, {}, /Decide Needs follow-up/],
    ['not a page id', {}, { pageId: '__proto__' }, /Decide Needs follow-up/],
    ['another page', {}, { pageId: '4' }, /Decide Needs follow-up/],
    ['old screen', {}, { rev: 1 }, new RegExp(copy.STALE_LINE)],
    ['no rev', {}, { rev: undefined }, new RegExp(copy.STALE_LINE)],
    ['a newer decision', {}, { reviewRev: 0 }, /Another decision was saved/],
    ['the page changed', {}, {}, /changed since you decided/, edit1],
    ['the page changed and the screen says so', {}, { version: 2 }, /changed since you decided/, edit1],
    ['the page is in the trash', {}, {}, /can't open this page/, w => { w.pages[PAGE].status = 'trashed'; }],
    ['the page is closed to this clerk', {}, {}, /can't open this page/, w => { delete w.pages[PAGE]; }],
    ['the sent record changed', {}, {}, /no longer matches/, w => { w.store['ledger:REC-1'].delay = { explanation: 'added later' }; }],
    ['a phrase redacted in the response is on the page', { body: `<p>Call 502 ${PHONE.slice(6)} or ${PHONE}</p>` }, {}, /redacted in the response/],
    ['a phrase redacted in the response is in the title', { title: `Call ${PHONE}` }, {}, /redacted in the response/],
  ];
  for (const [what, opts, over, error, then] of cases) {
    const w = await late(opts);
    then?.(w);
    const was = photo(w), r = await press('sendFind', ask(w, over));
    assert.match(r.error, error, what);
    assert.ok(!r.error.includes(PHONE), 'the phrase itself is never shown');
    assert.deepEqual([w.out, w.store[KEY], photo(w)], [[], undefined, was], what);
  }
  const unsent = scene();
  assert.match((await press('sendFind', ask(unsent))).error, /Send the response first/);
});

test('late send: two presses at once send one page, and a later press or a new decision is refused', async () => {
  for (const pair of [['clerk', 'clerk2'], ['clerk', 'clerk']]) {
    const w = await late();
    const errors = (await Promise.all(pair.map(who => press('sendFind', ask(w), who)))).map(r => r.error).filter(Boolean);
    assert.deepEqual([sent(w), errors.length], [1, 1], errors.join(' '));
    assert.match((await press('sendFind', ask(w))).error, /already sent/);
    assert.match((await press('reviewFind', ask(w, { status: 'outside', reason: 'On second thought' }))).error, /already sent/);
    assert.equal(sent(w), 1);
  }
});

test('late send: cut off at any step, it never sends twice, and Check the request says how it ended', async () => {
  for (const step of ['upload', 'files']) for (const when of ['before', 'after']) for (const how of ['kill', 'throw', 504]) {
    const w = await late(), at = `${step}, ${when}, ${how}`;
    w.fault = { step, when, how };
    const first = await press('sendFind', ask(w)), out = step === 'files' && when === 'after';
    assert.equal(sent(w), out ? 1 : 0, at);
    if (step === 'upload') { // nothing the requester can see went out, so the same press works again
      assert.equal(w.store[KEY], undefined, at);
      if (how !== 'kill') assert.match(first.error, /Nothing was sent/, at);
      assert.equal((await press('sendFind', ask(w))).error, undefined, at);
      assert.equal(sent(w), 1, at);
      continue;
    }
    if (how !== 'kill') assert.match(first.error, /isn't confirmed yet/, at);
    const again = await press('sendFind', ask(w));
    assert.match(again.error, /isn't confirmed yet/, at);
    assert.match(again.rerun.before[0].review.unfinished, /isn't confirmed yet/, at);
    assert.equal(sent(w), out ? 1 : 0, at);
    assert.match((await press('checkFind', { pageId: PAGE })).error, /may still be running/, at);
    w.store[KEY].at = new Date(Date.now() - 61000).toISOString();
    const checked = await press('checkFind', { pageId: PAGE });
    assert.equal(checked.error, undefined, at);
    assert.equal(!!checked.rerun.before[0].review.sent, out, at);
    assert.equal(!!(await press('sendFind', ask(w))).error, out, at);
    assert.equal(sent(w), 1, at);
  }
});

test('late send: the check knows the reply by its SHA-256 when Jira renamed the file, and only a public reply counts', async () => {
  for (const [what, isPublic, found] of [['the reply', true, true], ['an internal note quoting it', false, false]]) {
    const w = await late();
    w.fault = { step: 'files', when: 'after', how: 504 };
    await press('sendFind', ask(w));
    w.attachments.at(-1).name = 'renamed by Jira.html';
    w.comments.at(-1).public = isPublic;
    w.store[KEY].at = new Date(Date.now() - 61000).toISOString();
    const r = await press('checkFind', { pageId: PAGE });
    assert.equal(!!r.rerun.before[0].review.sent, found, what);
    assert.equal(w.store[KEY]?.commentId, found ? w.comments.at(-1).id : undefined, what);
  }
});

test('late send: a slow check on an old press leaves a newer send alone', async () => {
  const w = await late(), old = { at: '2026-12-15T10:00:00.000Z', by: 'clerk', version: 1, name: NAME, sha256: 'a'.repeat(64) };
  const newer = { ...old, at: new Date().toISOString(), sentAt: new Date().toISOString() };
  for (const files of [[], [{ name: NAME, created: '2026-12-15T10:00:05.000Z' }]]) {
    w.store[KEY] = old;
    Object.defineProperty(w, 'attachments', { configurable: true, get() { w.store[KEY] = newer; return files; } }); // sent again while the check reads the files
    await press('checkFind', { pageId: PAGE });
    assert.deepEqual(w.store[KEY], newer);
  }
});

test('late send: a reply Jira refused was not posted, and the button works again', async () => {
  const w = await late();
  w.fault = { step: 'files', when: 'before', how: 400 };
  assert.match((await press('sendFind', ask(w))).error, /Nothing was sent/);
  assert.equal(w.store[KEY], undefined);
  assert.equal((await press('sendFind', ask(w))).error, undefined);
  assert.equal(sent(w), 1);
});

test('late send: only the panel can do it, with Resolve issues, and no agent or MCP tool reaches it', () => {
  assert.ok(WRITE_RESOLVERS.includes('sendFind') && WRITE_RESOLVERS.includes('checkFind'));
  const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
  for (const f of ['manifest.yml', 'src/rovo.js', 'src/requester.js', 'src/publiclog.js', ...readdirSync(new URL('src/agents/', root)).map(n => `src/agents/${n}`)])
    assert.doesNotMatch(read(f), /sendFind|checkFind|sendLate|late-send|attachUploaded|rerunreview/, f);
});

// ---------- The screen ----------
const require = createRequire(import.meta.url);
const React = require('react'), { create, act } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const kit = new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : name) });
function load() {
  const { code } = require('@babel/core').transformSync(readFileSync(new URL('../src/frontend/findreview.jsx', import.meta.url), 'utf8'),
    { babelrc: false, configFile: false, filename: 'findreview.jsx', presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]], plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(p => ({ react: React, '@forge/react': kit, '../ledger/copy.js': copy })[p], mod, mod.exports);
  return mod.exports.RerunFinds;
}
const text = n => (n == null || n === false ? '' : typeof n !== 'object' ? String(n) : Array.isArray(n) ? n.map(text).join('') : text(n.props.children));
const shown = t => t.root.findAll(n => ['Heading', 'Text', 'Link', 'Button'].includes(n.type)).map(n => text(n.props.children));
const draw = (r, props = {}) => { const RerunFinds = load(); let t; act(() => { t = create(React.createElement(RerunFinds, { r, busy: '', onReview: async () => true, onSend: async () => {}, onCheck: async () => {}, ...props })); }); return t; };
const button = (t, name) => t.root.findAllByType('Button').find(b => text(b.props.children) === name);

test('late send, screen: the button waits for the tick, and sends what the clerk saw', async () => {
  const w = await late(), { rerun } = await press('rerun', { op: 'read' }), calls = [];
  const t = draw(rerun, { onSend: p => calls.push(p) });
  assert.equal(button(t, copy.LATE_SEND_BUTTON).props.isDisabled, true);
  const box = t.root.findByType('Checkbox');
  assert.equal(box.props.label, copy.lateStatement(1));
  act(() => box.props.onChange({ target: { checked: true } }));
  await act(async () => button(t, copy.LATE_SEND_BUTTON).props.onClick());
  assert.deepEqual(calls, [ask(w)]);
  assert.ok(shown(t).includes(copy.LATE_EXPLAIN));
  assert.match(copy.LATE_EXPLAIN, /can't redact.*reply on the request/);
  act(() => button(t, 'Change').props.onClick());
  assert.equal(button(t, copy.LATE_SEND_BUTTON), undefined, 'not while the decision is being changed');
});

test('late send, screen: only on a page marked Needs follow-up, unchanged, for someone with Resolve issues', async () => {
  assert.equal(button(draw((await late({ status: 'outside' })) && (await press('rerun', { op: 'read' })).rerun), copy.LATE_SEND_BUTTON), undefined);
  assert.equal(button(draw((await late({ status: null })) && (await press('rerun', { op: 'read' })).rerun), copy.LATE_SEND_BUTTON), undefined);
  const w = await late();
  w.denied = ['viewer'];
  assert.equal(draw((await press('rerun', { op: 'read' }, 'viewer')).rerun).root.findAllByType('Button').length, 0);
  w.pages[PAGE].versions.push({ number: 2, createdAt: new Date().toISOString(), body: BODY });
  assert.equal(button(draw((await press('rerun', { op: 'read' })).rerun), copy.LATE_SEND_BUTTON), undefined);
});

test('late send, screen: a sent page says who, when and which version, with nothing left to press, edited or not; an unfinished one has only the check', async () => {
  const w = await late();
  const { rerun } = await press('sendFind', ask(w));
  const t = draw(rerun);
  assert.ok(shown(t).some(l => /^Sent to the requester by Name of clerk, [A-Z][a-z]{2} \d+, 20\d\d, page version 1\. SHA-256 [0-9a-f]{16}\.$/.test(l)), shown(t).join(' | '));
  assert.equal(t.root.findAllByType('Button').length, 0);
  w.pages[PAGE].versions.push({ number: 2, createdAt: new Date().toISOString(), body: BODY });
  const e = draw((await press('rerun', { op: 'read' })).rerun);
  assert.ok(shown(e).some(l => /changed after it was sent \(version 1 to 2\)/.test(l)));
  assert.equal(e.root.findAllByType('Button').length, 0);
  const u = await late(), checks = [];
  u.fault = { step: 'files', when: 'after', how: 504 };
  const cut = draw((await press('sendFind', ask(u))).rerun, { onCheck: p => checks.push(p) });
  assert.deepEqual(cut.root.findAllByType('Button').map(b => text(b.props.children)), [copy.LATE_CHECK_BUTTON]);
  act(() => button(cut, copy.LATE_CHECK_BUTTON).props.onClick());
  assert.deepEqual(checks, [{ pageId: PAGE }]);
});
