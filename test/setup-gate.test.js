import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupOnly, isSetupCall, validSpaceKey, SETUP_ONLY_LINE, SETUP_MODULES } from '../src/setup/gate.js';

const ran = [];
const handler = async ({ payload }) => { ran.push(payload); return { ok: true }; };

test('setupOnly: the setup page runs the write; the panel, docket, log and requester get a plain error', async () => {
  const gated = setupOnly(handler);
  assert.deepEqual(await gated({ payload: { step: 1 }, context: { moduleKey: 'responsive-setup' } }), { ok: true });
  assert.deepEqual(await gated({ payload: { step: 2 }, context: { moduleKey: 'responsive-get-started' } }), { ok: true });
  for (const moduleKey of ['responsive-panel', 'responsive-docket', 'responsive-public-log', 'responsive-requester', undefined]) {
    assert.deepEqual(await gated({ payload: { step: 3 }, context: { moduleKey } }), { error: SETUP_ONLY_LINE }, `${moduleKey} refused`);
  }
  assert.deepEqual(await gated({ payload: { step: 4 } }), { error: SETUP_ONLY_LINE }, 'no context refused');
  assert.deepEqual(ran.map(p => p.step), [1, 2], 'the handler ran only for the setup page');
});

test('the gate covers exactly the two setup entries in the manifest', () => {
  assert.deepEqual([...SETUP_MODULES].sort(), ['responsive-get-started', 'responsive-setup']);
  assert.equal(isSetupCall({ moduleKey: 'responsive-setup' }), true);
  assert.equal(isSetupCall({ moduleKey: 'responsive-panel' }), false);
});

test('pick: a Confluence space key is letters and digits starting with a letter; anything else is refused', () => {
  assert.equal(validSpaceKey('RESP'), true);
  assert.equal(validSpaceKey('SILC2026'), true);
  assert.equal(validSpaceKey('x'), false, 'lower case is not a space key');
  assert.equal(validSpaceKey('1ABC'), false);
  assert.equal(validSpaceKey('AB CD'), false);
  assert.equal(validSpaceKey('AB;DROP'), false);
  assert.equal(validSpaceKey(''), false);
  assert.equal(validSpaceKey(undefined), false);
  assert.equal(validSpaceKey('A'.repeat(256)), false);
});
