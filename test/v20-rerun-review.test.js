// Deciding a page a rerun found (reviewFind), through the real handlers of src/index.js (./rerunharness.js), and the
// screen it happens on (src/frontend/findreview.jsx), compiled with Babel as test/v20-compare-table.test.js does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { rerunHarness, sentLedger, find, SECRET } from './rerunharness.js';
import { ledgerHash } from '../src/ledger/state.js';
import * as copy from '../src/ledger/copy.js';

const names = ['rerun', 'reviewFind'], KEY = 'rerun-review:REC-1';
const kept = { at: '2026-12-18T10:00:00.000Z', sealedAt: '2026-11-19T15:00:00.000Z', failed: 0, before: [find('3', 'Signal cabinet photos')], after: [] };
const open = { 3: { title: 'Signal cabinet photos', version: 3 }, 5: { title: 'Not in the rerun', version: 1 }, 1: { title: 'Signal timing plan', version: 1 } };
const setup = (over = {}) => rerunHarness({ names, pages: open, store: { 'ledger:REC-1': sentLedger(), 'rerun:REC-1': structuredClone(kept) }, ...over });
const ask = (over = {}) => ({ pageId: '3', version: 3, status: 'follow-up', reason: ' Photos of the same cabinet ', rev: 7, reviewRev: 0, ...over });

test('reviewFind: a saved decision writes one entry of its own and leaves everything that was sent as it was', async () => {
  const h = setup(), before = structuredClone(h.store);
  const r = await h.reviewFind(ask(), 'clerk');
  assert.equal(r.error, undefined);
  assert.deepEqual(h.sets, [KEY], 'one write, to its own key');
  assert.equal(h.posts.length, 0, 'nothing is posted, sent or resolved');
  assert.ok(h.calls.every(c => c.method === 'GET'));
  assert.deepEqual(h.store['ledger:REC-1'], before['ledger:REC-1'], 'the ledger, with its letter, files and fingerprint');
  assert.equal(ledgerHash(h.store['ledger:REC-1']), before['ledger:REC-1'].responded.ledgerHash);
  assert.deepEqual(h.store['rerun:REC-1'], before['rerun:REC-1']);
  const { at, ...entry } = h.store[KEY].byPage[3][0];
  assert.ok(Date.parse(at));
  assert.deepEqual(entry, { version: 3, status: 'follow-up', reason: 'Photos of the same cabinet', by: 'clerk', rerunAt: kept.at });
  assert.equal(h.store[KEY].sentHash, before['ledger:REC-1'].responded.ledgerHash);
  assert.ok(!JSON.stringify(h.store[KEY]).includes('Signal cabinet photos'), 'no title is stored');
  assert.equal(r.rerun.before[0].review.byName, 'Name of clerk');
  assert.equal(r.rerun.deciding.rev, 1);
});

test('reviewFind: the clerk comes from the context, never the payload', async () => {
  const h = setup();
  await h.reviewFind(ask({ by: 'someone-else', accountId: 'someone-else' }), 'clerk');
  assert.equal(h.store[KEY].byPage[3][0].by, 'clerk');
});

test('reviewFind: every refusal leaves the store untouched', async () => {
  const tampered = sentLedger(); tampered.delay = { explanation: 'added later' };
  const noHash = sentLedger(); delete noHash.responded.ledgerHash;
  const unsent = sentLedger(); delete unsent.responded;
  const at = ledger => ({ store: { 'ledger:REC-1': ledger, 'rerun:REC-1': structuredClone(kept) } });
  const cases = [
    ['no Resolve issues', {}, ask(), /Resolve issues permission/, 'viewer'],
    ['not sent', at(unsent), ask(), /Send the response first/],
    ['sent record changed', at(tampered), ask(), /no longer matches/],
    ['sent before hashes were kept', at(noHash), ask(), /before Silcrow kept/],
    ['ledger rev moved', {}, ask({ rev: 6 }), new RegExp(copy.STALE_LINE)],
    ['no ledger rev', {}, ask({ rev: undefined }), new RegExp(copy.STALE_LINE)],
    ['review rev moved', {}, ask({ reviewRev: 1 }), /Another decision was saved/],
    ['no review rev', {}, ask({ reviewRev: undefined }), /Another decision was saved/],
    ['unknown status', {}, ask({ status: 'release' }), /Needs follow-up or Outside this request/],
    ['no reason', {}, ask({ reason: '  ' }), /Give a reason/],
    ['long reason', {}, ask({ reason: 'x'.repeat(501) }), /500 characters/],
    ['not a page id', {}, ask({ pageId: '__proto__' }), /isn't one the rerun found/],
    ['not in the rerun', {}, ask({ pageId: '5', version: 1 }), /isn't one the rerun found/],
    ['already decided in the response', { store: { 'ledger:REC-1': sentLedger(), 'rerun:REC-1': { ...kept, before: [find('1', 'Signal timing plan')] } } }, ask({ pageId: '1', version: 1 }), /already decided/],
    ['page closed to this clerk', { pages: { 3: 403 } }, ask(), /can't open this page/],
    ['page read failed', { pages: { 3: 500 } }, ask(), /couldn't be read just now/],
    ['page edited meanwhile', { pages: { 3: { title: 'Signal cabinet photos', version: 4 } } }, ask(), /changed since you opened it \(version 3 to 4\)/],
  ];
  for (const [what, over, payload, error, who = 'clerk'] of cases) {
    const h = setup(over), before = structuredClone(h.store);
    const r = await h.reviewFind(payload, who);
    assert.match(r.error, error, what);
    assert.deepEqual([h.sets, h.posts, h.store], [[], [], before], what);
  }
});

test('reviewFind: two clerks on the same screen, the second is refused and then sees the first decision', async () => {
  const h = setup();
  await h.reviewFind(ask(), 'clerk');
  const late = await h.reviewFind(ask({ status: 'outside', reason: 'Another office' }), 'clerk2');
  assert.match(late.error, /Another decision was saved/);
  assert.equal(late.rerun.before[0].review.status, 'follow-up');
  const again = await h.reviewFind(ask({ status: 'outside', reason: 'Another office', reviewRev: late.rerun.deciding.rev }), 'clerk2');
  assert.equal(again.error, undefined);
  assert.deepEqual(h.store[KEY].byPage[3].map(e => [e.by, e.status]), [['clerk', 'follow-up'], ['clerk2', 'outside']], 'the earlier decision is kept');
  assert.equal(again.rerun.before[0].review.status, 'outside');
});

test('rerun: one new page is exactly one find, a repeat rerun adds none, and the decision stays on it', async () => {
  const l = sentLedger(), sentAs = structuredClone(l), had = Object.values(l.records).map(r => r.candidate);
  const h = setup({ store: { 'ledger:REC-1': l }, search: had });
  const none = await h.rerun({ op: 'run', restart: true }, 'clerk');
  assert.deepEqual([none.rerun.before, none.rerun.after], [[], []]);
  const h2 = setup({ store: h.store, search: [...had, find('3', 'Signal cabinet photos')] });
  for (let k = 0; k < 2; k++) {
    const { rerun } = await h2.rerun({ op: 'run', restart: true }, 'clerk');
    assert.deepEqual([...rerun.before, ...rerun.after].map(c => c.title), ['Signal cabinet photos']);
  }
  await h2.reviewFind(ask(), 'clerk');
  const { rerun } = await h2.rerun({ op: 'run', restart: true }, 'clerk');
  assert.equal(rerun.before[0].review.status, 'follow-up');
  assert.deepEqual(h2.store['ledger:REC-1'], sentAs);
});

test('rerun: a decided page the next rerun does not reach stays listed apart, and can be decided again', async () => {
  const h = setup();
  await h.reviewFind(ask(), 'clerk');
  h.store['rerun:REC-1'] = { ...kept, before: [] };
  const { rerun } = await h.rerun({ op: 'read' }, 'clerk');
  assert.deepEqual([rerun.before.length, rerun.earlier.map(c => [c.title, c.review.status])], [0, [['Signal cabinet photos', 'follow-up']]]);
  assert.equal((await h.reviewFind(ask({ status: 'outside', reviewRev: 1 }), 'clerk')).error, undefined);
});

test('rerun: someone who cannot open a decided page sees that it was decided, not what it is or why', async () => {
  const h = setup({ pages: (id, who) => (who === 'viewer' ? 404 : { title: SECRET, version: 3 }) });
  await h.reviewFind(ask({ reason: 'Quotes the settlement' }), 'clerk');
  const r = await h.rerun({ op: 'read' }, 'viewer');
  assert.ok(!JSON.stringify(r).includes(SECRET) && !JSON.stringify(r).includes('Quotes the settlement'));
  assert.deepEqual([r.rerun.denied, r.rerun.hiddenReviews, r.rerun.deciding.canResolve], [1, ['follow-up'], false]);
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
const draw = (r, props = {}) => { const RerunFinds = load(); let t; act(() => { t = create(React.createElement(RerunFinds, { r, busy: '', onReview: async () => true, ...props })); }); return t; };
const button = (t, name) => t.root.findAllByType('Button').find(b => text(b.props.children) === name);
const read = async (h, who = 'clerk') => (await h.rerun({ op: 'read' }, who)).rerun;

test('screen: one clear line first, then the page, its path and the two choices', async () => {
  const t = draw(await read(setup())), lines = shown(t);
  assert.equal(lines[0], "1 page turned up that wasn't in the original search");
  assert.equal(t.root.findAllByType('Heading').length, 1);
  assert.equal(lines[1], 'Signal cabinet photos');
  assert.match(lines[2], /^Cassi Owens \(assigned\), PWIT-11, linked from, Signal cabinet photos/);
  assert.ok(lines.indexOf('Needs follow-up') > 2 && lines.indexOf('Outside this request') > lines.indexOf('Needs follow-up'));
  assert.ok(lines.includes(`Deciding here doesn't change the response that was sent, reopen the request or send anything. Only "${copy.LATE_SEND_BUTTON}" sends a page, and the first response stays as it was.`));
});

test('screen: the choices wait for a reason and send the version and both revisions the clerk saw', async () => {
  const sent = [], t = draw(await read(setup()), { onReview: async p => { sent.push(p); return true; } });
  assert.equal(button(t, 'Needs follow-up').props.isDisabled, true);
  act(() => t.root.findByType('Textfield').props.onChange({ target: { value: 'Same cabinet' } }));
  await act(async () => button(t, 'Needs follow-up').props.onClick());
  assert.deepEqual(sent, [{ pageId: '3', version: 3, status: 'follow-up', reason: 'Same cabinet', rev: 7, reviewRev: 0 }]);
  const label = t.root.findByType('Label').props.labelFor;
  assert.equal(t.root.findByType('Textfield').props.id, label);
});

test('screen: a decision shows who, when and which version, with Change; an edited page asks again', async () => {
  const h = setup();
  await h.reviewFind(ask(), 'clerk');
  const t = draw(await read(h));
  assert.ok(shown(t).some(l => l === 'Needs follow-up: Photos of the same cabinet'));
  assert.ok(shown(t).some(l => /^Name of clerk, [A-Z][a-z]{2} \d+, 20\d\d, page version 3\.$/.test(l)));
  assert.equal(t.root.findAllByType('Textfield').length, 0);
  act(() => button(t, 'Change').props.onClick());
  assert.equal(t.root.findAllByType('Textfield').length, 1);
  const edited = setup({ store: h.store, pages: { 3: { title: 'Signal cabinet photos', version: 4 } } });
  const e = draw(await read(edited));
  assert.ok(shown(e).includes('The page changed after this decision (version 3 to 4). Decide again.'));
  assert.equal(e.root.findAllByType('Textfield').length, 1);
});

test('screen: after a save the keyboard focus lands on that page\'s Change button, the first time and again', async () => {
  const h = setup(), RerunFinds = load(), focused = [];
  let t, r = await read(h);
  const el = () => React.createElement(RerunFinds, { r, busy: '', onReview: async p => { r = (await h.reviewFind(p, 'clerk')).rerun; act(() => t.update(el())); return true; } });
  act(() => { t = create(el(), { createNodeMock: () => null }); });
  for (const reason of ['Same cabinet', 'On second thought']) {
    act(() => t.root.findByType('Textfield').props.onChange({ target: { value: reason } }));
    await act(async () => button(t, 'Outside this request').props.onClick());
    const change = button(t, 'Change');
    focused.push([change.props.autoFocus, change.parent.props.children.key]); // autoFocus fires on mount, so the key has to move with it
    act(() => change.props.onClick());
  }
  assert.deepEqual(focused, [[true, 'saved'], [true, 'saved']]);
});

test('screen: no buttons without Resolve issues, or on a request sent before hashes were kept, which says why', async () => {
  assert.equal(draw(await read(setup(), 'viewer')).root.findAllByType('Button').length, 0);
  const old = sentLedger(); delete old.responded.ledgerHash;
  const t = draw(await read(setup({ store: { 'ledger:REC-1': old, 'rerun:REC-1': structuredClone(kept) } })));
  assert.equal(t.root.findAllByType('Button').length, 0);
  assert.ok(shown(t).includes('Signal cabinet photos') && shown(t).some(l => /before Silcrow kept/.test(l)));
});

test('screen: hidden finds are counted in the first line and never read as nothing found', async () => {
  const lines = shown(draw(await read(setup({ pages: { 3: 404 } }))));
  assert.equal(lines[0], "1 page turned up that wasn't in the original search");
  assert.ok(lines.includes(copy.rerunDeniedLine(1)) && !lines.includes(copy.RERUN_NONE));
  const none = shown(draw(await read(setup({ store: { 'ledger:REC-1': sentLedger(), 'rerun:REC-1': { ...kept, before: [], failed: 2 } } }))));
  assert.equal(none[0], copy.RERUN_NONE);
  assert.ok(none.includes(copy.rerunFailedLine(2)), 'failed queries are still said');
});
