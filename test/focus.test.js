import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextFocus } from '../src/frontend/focus.js';

test('focus goes to the next thing to decide after an action (review F18)', () => {
  const rows = [['a', { relevance: { responsive: false } }], ['b', { relevance: { responsive: true } }], ['c', {}], ['d', {}]];
  assert.deepEqual(nextFocus(rows), { ari: 'b', at: 'disclosure' }, 'a responsive record still needs Release or Withhold');
  assert.deepEqual(nextFocus(rows, { from: 'c' }), { ari: 'c', at: 'reason' });
  assert.deepEqual(nextFocus(rows, { from: 'd' }), { ari: 'd', at: 'reason' });
  const decided = rows.map(([a]) => [a, { relevance: { responsive: false } }]);
  assert.deepEqual(nextFocus([...decided.slice(0, 3), ['d', {}]], { from: 'a' }), { ari: 'd', at: 'reason' }, 'skips decided records');
  assert.deepEqual(nextFocus([['a', {}], ...decided.slice(1)], { from: 'c' }), { ari: 'a', at: 'reason' }, 'wraps to the top');
  assert.deepEqual(nextFocus(decided, { leads: [{ id: 'x', disposition: { kind: 'searched' } }, { id: 'y' }], attest: true }), { lead: 'y' });
  assert.deepEqual(nextFocus(decided, { leads: [{ id: 'x', disposition: {} }], attest: true }), { at: 'attest' });
  assert.equal(nextFocus(decided), null);
  assert.equal(nextFocus([], { from: 'gone' }), null);
  assert.deepEqual(nextFocus([], { search: true, attest: true }), { at: 'search' }, 'after Start search record, a search button');
  assert.deepEqual(nextFocus(rows, { search: true }), { ari: 'b', at: 'disclosure' }, 'records first once there are some');
});

test('the panel gives the focus target a fresh key and autoFocus, and only after an action', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /const focusKey = moved \? `focus-\$\{moved\}` : undefined/);
  // One exception: the mailbox a sample button just added mounts with its button, so autoFocus fires without a key.
  assert.equal((panel.match(/autoFocus=/g) || []).length - (panel.match(/autoFocus=\{focus\}/g) || []).length, (panel.match(/key=\{[^}]*focusKey/g) || []).length, 'every autoFocus has the fresh key beside it');
});
