// The readiness panel never shows green on something it didn't read, and says when a graph scope looks switched off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readinessRows, graphRow, SCOPES_OFF_LINE } from '../src/setup/readiness.js';

test('a seeded page that comes back empty while every work item is visible reads as scopes switched off, never green', () => {
  const r = graphRow({ graph: { visible: 42, expected: 42 }, pageProbe: { rows: 0, errors: [] } });
  assert.equal(r.state, 'warn');
  assert.ok(r.text.startsWith(SCOPES_OFF_LINE));
  assert.equal(graphRow({ graph: { visible: 42, expected: 42 }, pageProbe: { rows: 1, errors: [] } }).state, 'ok');
});

test('while the graph is still catching up, or nothing was checked, the row is not green and says why', () => {
  assert.equal(graphRow({ graph: { visible: 30, expected: 42 }, pageProbe: { rows: 0, errors: [] } }).state, 'working');
  assert.match(graphRow({ graph: { visible: 0, expected: 42 }, pageProbe: null }).text, /switched off/);
  assert.equal(graphRow({ graph: null }).state, 'unknown');
  assert.equal(graphRow({ graph: { visible: 42, expected: 42 }, pageProbe: null }).state, 'unknown');
  assert.equal(graphRow({ graph: { graphRefused: true } }).state, 'warn');
});

test('Rovo and the MCP toggle are never claimed; an unbuilt clock fails; build rows carry through', () => {
  const rows = readinessRows({ setupRows: { jsm: { state: 'ok' }, space: { state: 'fail', text: 'No space.' } }, jur: { name: 'Nowhere', built: false, rules: 3, verified: 2 } });
  const by = Object.fromEntries(rows.map(r => [r.key, r]));
  assert.equal(by.rovo.state, 'unknown');
  assert.equal(by.mcp.state, 'unknown');
  assert.equal(by.clock.state, 'fail');
  assert.match(by.clock.text, /won't guess a deadline/);
  assert.equal(by.jsm.state, 'ok');
  assert.equal(by.confluence.state, 'fail');
  assert.equal(by.sample.state, 'unknown');
  assert.ok(rows.every(r => r.state !== 'ok' || ['jsm'].includes(r.key)));
});
