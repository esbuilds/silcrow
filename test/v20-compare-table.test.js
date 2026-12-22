// The "Compare searches" table itself (src/frontend/compare.jsx), rendered: compiled with Babel, with @forge/react's
// components swapped for plain elements of the same name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const React = require('react'), { create, act } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { code } = require('@babel/core').transformSync(readFileSync(new URL('../src/frontend/compare.jsx', import.meta.url), 'utf8'),
  { babelrc: false, configFile: false, filename: 'compare.jsx', presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]], plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] });
const kit = new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : name) });
const mod = { exports: {} };
new Function('require', 'module', 'exports', code)(p => ({ react: React, '@forge/react': kit })[p], mod, mod.exports);
const { CompareSearches } = mod.exports;

const p = (n, outcome, key) => ({ ari: `a${n}`, title: `Page ${n}`, url: n === 9 ? null : `https://x/${n}`, outcome, key });
const row = (id, label, list) => ({ id, label, pages: list.length, released: list.filter(x => x.outcome === 'released').length, withheld: 0, notResponsive: 0, open: list.filter(x => x.outcome === 'open').length, key: list.filter(x => x.key).length, list });
const C = { rows: [row('keywordOnly', 'Only keywords', [p(1, 'released', true)]), row('both', 'Both', []), row('graphOnly', 'Only Teamwork Graph', [p(2, 'open', false), p(9, 'open', true)])], notes: ['A note.'] };
const draw = c => { let t; act(() => { t = create(React.createElement(CompareSearches, { c })); }); return t; };
const text = n => (n == null || n === false ? '' : typeof n !== 'object' ? String(n) : Array.isArray(n) ? n.map(text).join('') : text(n.props.children));
const lines = t => t.root.findAllByType('Text').map(n => text(n.props.children));
const table = t => { const { head, rows } = t.root.findByType('DynamicTable').props; return [head.cells, ...rows.map(r => r.cells)].map(cells => cells.map(c => text(c.content))); };

test('closed, the table is three rows of counts', () => {
  const t = draw(C);
  assert.deepEqual(table(t), [
    ['Found by', 'Pages found', 'Released', 'Withheld', 'Not responsive', 'Still to decide', 'On our answer key'],
    ['Only keywords', '1', '1', '0', '0', '0', '1'],
    ['Both', '0', '0', '0', '0', '0', '0'],
    ['Only Teamwork Graph', '2', '0', '0', '0', '2', '1'],
  ]);
  assert.deepEqual(lines(t), ['A note.', "Confluence pages only. Work items, files, whiteboards, databases, email and the older records system aren't counted here."]);
});

test('Show the pages lists each title under its row, linked to the record, with its outcome and key mark', () => {
  const t = draw(C), button = () => t.root.findByType('Button');
  assert.equal(text(button().props.children), 'Show the pages');
  act(() => button().props.onClick());
  assert.equal(text(button().props.children), 'Hide the pages');
  assert.deepEqual(table(t).slice(1).map(r => r.join('|')), ['Only keywords|1|1|0|0|0|1', 'Page 1||Yes||||Yes', 'Both|0|0|0|0|0|0', 'Only Teamwork Graph|2|0|0|0|2|1', 'Page 2|||||Yes|', 'Page 9|||||Yes|Yes']);
  const first = r => t.root.findByType('DynamicTable').props.rows[r].cells[0].content;
  assert.deepEqual([first(1).type, first(1).props.href, first(1).props.openNewTab], ['Link', 'https://x/1', true]);
  assert.equal(first(5).type, 'Text', 'a page with no link is plain text');
  const keys = t.root.findByType('DynamicTable').props.rows.map(r => r.key);
  assert.equal(new Set(keys).size, keys.length);
  act(() => button().props.onClick());
  assert.equal(table(t).length, 4);
});

test('no key column on a request a customer filed', () => {
  const rows = C.rows.map(({ key, ...r }) => ({ ...r, list: r.list.map(({ key: _, ...x }) => x) }));
  const t = draw({ rows, notes: [] });
  act(() => t.root.findByType('Button').props.onClick());
  for (const r of table(t)) assert.equal(r.length, 6);
  assert.ok(!table(t)[0].includes('On our answer key'));
});

test('a reason shows in place of the table, and nothing shows when there is nothing to compare', () => {
  const t = draw({ reason: 'No comparison. Because.' });
  assert.equal(t.root.findAllByType('DynamicTable').length + t.root.findAllByType('Button').length, 0);
  assert.deepEqual(lines(t), ['No comparison. Because.']);
  assert.equal(draw(null).toJSON(), null);
  assert.equal(draw(undefined).toJSON(), null);
});
