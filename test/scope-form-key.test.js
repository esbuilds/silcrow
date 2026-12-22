// After Add (People connected) then Save scope, the scope form must open on the saved custodians (10.21.0).
// The form reads its fields once per key, so the bug was a key that didn't change when the saved scope came back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scopeFormKey } from '../src/ledger/copy.js';

const cassi = { name: 'Cassi Owens', accountId: 'u4' };
const before = { custodians: [], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signals' };
const after = { ...before, custodians: [cassi] };

// The panel's sequence: each render's key, and the scope the form was built from (the one current when its key first appeared).
function formScopes(steps) {
  let key = null, shown = null;
  for (const { ledger, draft } of steps) {
    const k = scopeFormKey(ledger, draft);
    if (k !== key) { key = k; shown = draft?.scope || ledger?.scope || null; }
  }
  return shown;
}

test('Add then Save scope: the form shows the saved custodian, not the scope from before the save', () => {
  const draft = { scope: after, at: 1 };
  const shown = formScopes([
    { ledger: { scope: before }, draft: null }, // keyword search done, no custodian
    { ledger: { scope: before }, draft }, // Add Cassi Owens
    { ledger: { scope: after }, draft }, // saveScope answered (draft kept until then)
    { ledger: { scope: after }, draft: null }, // draft cleared
  ]);
  assert.deepEqual(shown.custodians, [cassi]);
});

test('the old order (draft cleared before the answer) also ends on the saved scope', () => {
  const shown = formScopes([
    { ledger: { scope: before }, draft: { scope: after, at: 1 } },
    { ledger: { scope: before }, draft: null },
    { ledger: { scope: after }, draft: null },
  ]);
  assert.deepEqual(shown.custodians, [cassi]);
});

test('keys: new before a ledger, draft wins, and a saved scope change moves the key', () => {
  assert.equal(scopeFormKey(null, null), 'new');
  assert.equal(scopeFormKey({ scope: before }, { at: 7 }), 'draft-7');
  assert.notEqual(scopeFormKey({ scope: before }, null), scopeFormKey({ scope: after }, null));
  assert.equal(scopeFormKey({ scope: after }, null), scopeFormKey({ scope: { ...after } }, null));
});

test('the panel keys the scope form with scopeFormKey and clears the draft only once the save answers with a view', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /<ScopeForm key=\{scopeFormKey\(v\.ledger, draft\)\}/);
  assert.match(panel, /onSave=\{async p => \{ const r = await call\('saveScope', p\); if \(r\?\.issueKey\) \{ setDraft\(null\); bump\(null\)\(\); \} \}\}/);
});
