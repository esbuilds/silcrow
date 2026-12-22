// The proposal box above the scope form (src/frontend/proposal.jsx), rendered: compiled with Babel, with @forge/react's
// components swapped for plain elements of the same name and the bridge swapped for a fake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as copy from '../src/ledger/copy.js';
import * as agent from '../src/ledger/agent.js';

const require = createRequire(import.meta.url);
const React = require('react'), { create, act } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { code } = require('@babel/core').transformSync(readFileSync(new URL('../src/frontend/proposal.jsx', import.meta.url), 'utf8'),
  { babelrc: false, configFile: false, filename: 'proposal.jsx', presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]], plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] });
const kit = new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : name) });

const AT = '2026-12-17T15:00:00.000Z';
const P = { scope: { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2026-11-30', keywordPhrase: 'signal timing' }, unknown: [], connected: [{ name: 'Cassi Owens', workItems: ['PWIT-11'] }], textOnly: [], rationale: 'On PWIT-11.', at: AT };
const text = n => (n == null || n === false || n === true ? '' : typeof n !== 'object' ? String(n) : Array.isArray(n) ? n.map(text).join('') : text(n.children ?? n.props?.children));
// answers: what loadProposal says, one per call; an Error is a failed call.
async function draw({ answers = [], proposal = { at: AT }, rovoOn = true } = {}) {
  const calls = [], loaded = [];
  const bridge = { invoke: async name => { calls.push(name); const a = answers.shift(); if (a instanceof Error) throw a; return a; }, rovo: { isEnabled: async () => rovoOn, open() {} } };
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(p => ({ react: React, '@forge/react': kit, '@forge/bridge': bridge, '../ledger/copy.js': copy, '../ledger/agent.js': agent })[p], mod, mod.exports);
  const el = pr => React.createElement(mod.exports.Proposal, { v: { issueKey: 'REC-1', ledger: null, proposal: pr }, onLoad: x => loaded.push(x) });
  let t;
  await act(async () => { t = create(el(proposal)); });
  const button = label => t.root.findAllByType('Button').find(b => text(b.props.children) === label);
  return { t, calls, loaded, button, all: () => text(t.toJSON()), press: label => act(async () => { await button(label).props.onClick(); }), update: pr => act(async () => { t.update(el(pr)); }) };
}

test('a proposal that checks out shows its details, and Load checks it again before filling the form', async () => {
  const s = await draw({ answers: [{ proposal: P }, { proposal: P }] });
  assert.deepEqual(s.calls, ['loadProposal']);
  assert.match(s.all(), /Cassi Owens/);
  assert.match(s.all(), /Connected by the Teamwork Graph: Cassi Owens \(PWIT-11\)/);
  assert.equal(s.t.root.findByType('SectionMessage').props.title, 'Scope proposed by an agent (Rovo or an MCP client), not confirmed');
  await s.press('Load into the scope form');
  assert.deepEqual([s.calls.length, s.loaded], [2, [P]]);
});

test('a refused proposal shows the one line, names nothing and cannot be loaded', async () => {
  const s = await draw({ answers: [{ error: copy.PROPOSAL_ITEM_CLOSED }] });
  assert.deepEqual(s.t.root.findAllByType('Text').map(n => text(n.props.children)), [copy.PROPOSAL_ITEM_CLOSED]);
  assert.equal(s.button('Load into the scope form'), undefined);
  assert.ok(s.button('Ask Rovo again') && s.button('Check again'));
});

test('a proposal that goes out of date while the panel is open is refused at Load, and its details go', async () => {
  const s = await draw({ answers: [{ proposal: P }, { error: copy.PROPOSAL_PERSON }] });
  await s.press('Load into the scope form');
  assert.deepEqual(s.loaded, []);
  assert.ok(s.all().includes(copy.PROPOSAL_PERSON) && !/Cassi|PWIT/.test(s.all()));
});

test('a check that fails to answer loads nothing and can be tried again', async () => {
  const s = await draw({ answers: [new Error('timeout'), { proposal: P }] });
  assert.ok(s.all().includes(copy.PROPOSAL_UNREAD));
  await s.press('Check again');
  assert.match(s.all(), /Cassi Owens/);
  assert.deepEqual(s.loaded, []);
});

test('a newer proposal is checked on its own, and no proposal asks nothing', async () => {
  const s = await draw({ answers: [{ error: copy.PROPOSAL_PERSON }, { proposal: P }] });
  await s.update({ at: '2026-12-17T16:00:00.000Z' });
  assert.equal(s.calls.length, 2);
  assert.match(s.all(), /Cassi Owens/);
  const none = await draw({ proposal: null });
  assert.equal(none.calls.length, 0);
  assert.ok(none.button('Ask Rovo to propose a scope'));
  const off = await draw({ proposal: null, rovoOn: false });
  assert.match(off.all(), /The scope form works without it\./);
});
