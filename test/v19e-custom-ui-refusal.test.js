import test from 'node:test';
import assert from 'node:assert/strict';
import { afterDecide } from '../static/review/src/decide.js';
import { REFUSED_LINE } from '../src/authz.js';

const view = { issueKey: 'FX-100', ledger: { records: { a: { relevance: null } } } };

test('a refusal with no view (no Resolve issues) changes nothing on screen and keeps the reason', () => {
  const r = afterDecide(view, 'Asked for by name', { error: REFUSED_LINE });
  assert.equal(r.view, view);
  assert.equal(r.reason, 'Asked for by name');
  assert.equal(r.error, REFUSED_LINE);
});

test('a refusal with a view (stale rev) shows the server data and keeps the reason', () => {
  const fresh = { ...view, snapshot: { rev: 9 } };
  const r = afterDecide(view, 'Asked for by name', { ...fresh, error: 'This request changed since you opened it. Reload it, then decide again.' });
  assert.equal(r.view.snapshot.rev, 9);
  assert.equal(r.reason, 'Asked for by name');
  assert.match(r.error, /changed since you opened it/);
});

test('no answer is a refusal, never a saved state', () => {
  const r = afterDecide(view, 'x', undefined);
  assert.equal(r.view, view);
  assert.ok(r.error);
});

test('an accepted save takes the new view and clears the reason', () => {
  const saved = { ...view, ledger: { records: { a: { relevance: { responsive: true, reason: 'x' } } } } };
  const r = afterDecide(view, 'x', saved);
  assert.equal(r.view, saved);
  assert.equal(r.reason, '');
  assert.equal(r.error, '');
});
