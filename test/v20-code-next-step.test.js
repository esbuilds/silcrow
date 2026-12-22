// One next step at the top of the panel (V20 item C): the blocker the Send box computes, with one button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { nextStep } from '../src/ledger/nextstep.js';
import { gateTitle } from '../src/ledger/copy.js';
import { SEND_STATES, nextOf } from '../src/ledger/snapshot.js';
import { newLedger } from '../src/ledger/state.js';

const N = (state, line = state, count = null) => ({ state, line, count, reasons: [] });
const ALL = { canGraph: true, canKeyword: true };
const act1 = (next, o = ALL) => { const s = nextStep(next, o); return s && [s.action?.id ?? null, s.action?.label ?? null]; };

test('every Send state has its step, under the title the Send box shows', () => {
  assert.deepEqual(act1(N('search-required')), ['both', 'Run both searches']);
  assert.deepEqual(act1(N('search-required'), { canGraph: true }), ['graph', 'Search the graph']);
  assert.deepEqual(act1(N('search-required'), { canKeyword: true }), ['keyword', 'Run keyword search']);
  assert.deepEqual(act1(N('search-required'), {}), [null, null]);
  assert.match(nextStep(N('search-required'), {}).text, /^Add a custodian or a keyword phrase to the scope below/);
  assert.deepEqual(act1(N('records', 'x', 2)), ['go', 'Go to the next record']);
  assert.deepEqual(act1(N('leads', 'x', 1)), ['go', 'Go to the next lead']);
  assert.deepEqual(act1(N('declaration')), ['go', 'Go to the search declaration']);
  assert.deepEqual(act1(N('declaration'), { ...ALL, attested: true }), ['go', 'Go to Send']);
  assert.deepEqual(act1(N('other', 'Waiting on Cassi Owens.')), [null, null]);
  for (const attested of [false, true]) {
    const s = nextStep(N('stopped', 'Send stopped'), { ...ALL, attested, graphRan: false });
    assert.deepEqual([s.title, s.tone, s.action], ['Send stopped', 'warning', { id: 'go', label: 'Go to the Send box' }]);
    assert.match(s.text, /^A phrase you redacted can still be read elsewhere\. /);
  }
  for (const s of ['sending', 'sent']) assert.equal(nextStep(N(s), ALL), null);
  assert.equal(nextStep(undefined, ALL), null);
  for (const state of SEND_STATES.filter(s => !['sending', 'sent'].includes(s))) for (const attested of [false, true])
    assert.equal(nextStep(N(state, 'the line', 1), { ...ALL, attested }).title, gateTitle(N(state, 'the line', 1), attested), state);
});

test('after a failed graph search the button searches again, and the way past it is named but not offered', () => {
  const s = nextStep(N('review-failed', 'Review failed searches', 2), ALL);
  assert.deepEqual([s.tone, s.action], ['warning', { id: 'graph', label: 'Search the graph again' }]);
  assert.equal(s.text, '2 graph queries failed, so this search is incomplete. To send without them, read the warning above Send and acknowledge it there.');
  assert.match(nextStep(N('review-failed', 'x', 1), ALL).text, /^1 graph query failed, so .* To send without it, /);
});

test('the step comes from the stored record: a fresh ledger needs a search, and one that never ran is offered before the rest', () => {
  // REC-75, Dec 17: the keyword search ran, a custodian was added, and the box went straight to the records.
  const unrun = (next, o) => nextStep(next, { ...ALL, ...o });
  const records = N('records', '3 records still need decisions', 3);
  const graph = unrun(records, { graphRan: false });
  assert.deepEqual([graph.title, graph.action], ["The Teamwork Graph hasn't been searched yet", { id: 'graph', label: 'Search the graph' }]);
  assert.equal(graph.text, "Pages only this search would find aren't in the list. Send doesn't wait for it. After it: 3 records still need decisions.");
  const keyword = unrun(records, { keywordRan: false });
  assert.deepEqual([keyword.title, keyword.action], ["The keyword search hasn't run yet", { id: 'keyword', label: 'Run keyword search' }]);
  for (const s of ['records', 'leads', 'declaration', 'ready']) assert.equal(unrun(N(s, 'x', 1), { graphRan: false }).action.id, 'graph', s);
  assert.equal(unrun(N('other', 'Waiting on Cassi Owens.'), { graphRan: false }).text.endsWith('After it: Waiting on Cassi Owens.'), true);
  // Only what the saved scope allows, and a failed graph search is run again first.
  assert.equal(unrun(records, { graphRan: false, canGraph: false }).action.id, 'go');
  assert.equal(unrun(records, { keywordRan: false, canKeyword: false }).action.id, 'go');
  assert.equal(unrun(N('review-failed', 'x', 1), { keywordRan: false }).action.id, 'graph');
  assert.equal(unrun(N('search-required'), { graphRan: false, keywordRan: false }).action.id, 'both');
  for (const s of ['sending', 'sent']) assert.equal(unrun(N(s), { graphRan: false }), null);
  const l = newLedger({ requestKey: 'REC-1', received: '2026-12-17', scope: { custodians: [], from: '2026-09-01', to: '2026-12-31', keywordPhrase: 'x' } });
  assert.equal(nextStep(nextOf(l, { ok: false, reasons: ['No search has run.'], states: ['search-required'] }), { canKeyword: true }).action.id, 'keyword');
});

const require = createRequire(import.meta.url);
const React = require('react'), { create, act } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { code } = require('@babel/core').transformSync(readFileSync(new URL('../src/frontend/nextstep.jsx', import.meta.url), 'utf8'),
  { babelrc: false, configFile: false, filename: 'nextstep.jsx', presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]], plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] });
const kit = new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : name) });
const mod = { exports: {} };
new Function('require', 'module', 'exports', code)(p => ({ react: React, '@forge/react': kit })[p], mod, mod.exports);
const draw = props => { let t; act(() => { t = create(React.createElement(mod.exports.NextStep, props)); }); return t; };

test('the box shows one button that runs its action once, off while something is running, and none when there is nothing to press', () => {
  const ran = [], on = { both: () => ran.push('both'), graph: () => ran.push('graph'), keyword: () => ran.push('keyword'), go: () => ran.push('go') };
  const t = draw({ step: nextStep(N('review-failed', 'x', 2), ALL), on, busy: false });
  assert.equal(t.root.findAllByType('Button').length, 1);
  t.root.findByType('Button').props.onClick();
  assert.deepEqual(ran, ['graph']);
  assert.equal(draw({ step: nextStep(N('records', 'x', 1), ALL), on, busy: true }).root.findByType('Button').props.isDisabled, true);
  // While drafts are written the record buttons work, so moving to one does too. A search waits for the drafts.
  const off = step => draw({ step, on, busy: false, drafting: true }).root.findByType('Button').props.isDisabled;
  assert.equal(off(nextStep(N('records', 'x', 1), ALL)), false);
  assert.equal(off(nextStep(N('review-failed', 'x', 1), ALL)), true);
  assert.equal(draw({ step: nextStep(N('other', 'Waiting.'), ALL), on, busy: false }).root.findAllByType('Button').length, 0);
  assert.equal(draw({ step: null, on, busy: false }).toJSON(), null);
});

test('the panel puts it first, feeds it the server state, and never moves focus onto the Send button', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /step=\{nextStep\(v\.snapshot\?\.next, \{ attested: attest\.confirmed, canGraph, canKeyword, graphRan: v\.ledger\?\.runs\.length > 0, keywordRan: !!v\.ledger\?\.keywordRun \|\| busy === KEYWORD_BUSY \}\)\} busy=\{!!busy\} drafting=\{!!drafting\}/);
  assert.ok(panel.indexOf('<NextStep') < panel.indexOf('<Clock v={v}'));
  // The Send box is a warning while a stop is showing, never the green of Ready to send.
  assert.match(panel, /<SectionMessage appearance=\{v\.snapshot\?\.next\?\.state === 'stopped' \? 'warning' : v\.check\.ok && attest\.confirmed \? 'success' : 'information'\} title=\{gateTitle\(/);
  const send = panel.match(/<Button[^\n]*>Send response and resolve<\/Button>/)[0];
  assert.doesNotMatch(send, /autoFocus/);
});
