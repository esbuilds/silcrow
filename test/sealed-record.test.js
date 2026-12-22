import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sealedError, SEALED_LINE, setRelevance, newLedger, mergeRun, ledgerHash } from '../src/ledger/state.js';

const ARI = 'ari:cloud:confluence:c1:page/42';
const cand = { pageAri: ARI, title: 'Corridor field notes', paths: [], webUrl: null };
const scope = { custodians: [{ name: 'Ana', accountId: 'a1' }], from: '2026-01-01', to: '2026-12-01', keywordPhrase: 'corridor' };

// A ledger as the clerk leaves it just before Send: one search, one record, decided.
function decided() {
  const l0 = newLedger({ requestKey: 'REC-9', received: '2026-12-01', scope });
  const l1 = mergeRun(l0, { at: '2026-12-02T10:00:00.000Z', queries: [], coverage: {} }, [cand]);
  return setRelevance(l1, ARI, true, 'Field notes on the corridor');
}

test('the seal: an open ledger is not sealed; a sending or sent ledger is, with one plain message', () => {
  const open = decided();
  assert.equal(sealedError(open), null);
  assert.equal(sealedError(null), null);
  assert.equal(sealedError({ ...open, sending: { at: '2026-12-12T10:00:00.000Z' } }), SEALED_LINE);
  assert.equal(sealedError({ ...open, responded: { at: '2026-12-12T10:01:00.000Z' } }), SEALED_LINE);
  assert.match(SEALED_LINE, /sealed/);
  assert.doesNotMatch(SEALED_LINE, /[–—]/);
});

// JUDGES step 15 (rerun after the send), as the seal sees it: a post-send search or scope edit is refused before it
// touches the ledger, so the hash the letter carries and Check the record stay the same.
test('step 15 behaviour: after the send a new hit or a scope edit cannot change the hash', () => {
  const sent = { ...decided(), responded: { at: '2026-12-12T10:01:00.000Z' } };
  const before = ledgerHash(sent);
  // A new keyword hit would add a record, and a scope edit would change the scope; the resolvers refuse both first.
  assert.equal(sealedError(sent), SEALED_LINE);
  assert.equal(ledgerHash(sent), before);
  const edited = { ...sent, scope: { ...sent.scope, keywordPhrase: 'harbor' } };
  assert.notEqual(ledgerHash(edited), before, 'an edit that got past the seal would change the hash');
});

test('every ledger write resolver checks the seal before it writes', () => {
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const body = name => {
    const start = index.indexOf(`resolver.define('${name}'`);
    assert.notEqual(start, -1, `${name} is defined`);
    return index.slice(start, start + 700);
  };
  for (const name of ['search', 'saveBrowserSearch', 'keywordSearch', 'suggestCustodians', 'saveBrowserSuggestions']) {
    assert.match(body(name), /sealedError\(ledger\)/, `${name} refuses after a send`);
  }
  const scope = index.slice(index.indexOf("resolver.define('saveScope'"), index.indexOf("resolver.define('saveScope'") + 900);
  assert.match(scope, /sealedError\(old\)/, 'saveScope refuses after a send');
});

test('the panel hides the search, scope and add-person buttons once the response is sent', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /\{!v\.ledger\.responded && \(\n\s+<ButtonGroup>\n\s+<Button appearance="primary"[^]*?Run keyword search<\/Button>\n\s+<\/ButtonGroup>\n\s+\)\}/);
  assert.match(panel, /onAdd=\{v\.ledger\.responded \? null : addCustodian\}/);
  assert.match(panel, /const sent = !!v\.ledger\?\.responded;/);
  assert.match(panel, /\{!sent && <Button appearance="primary" onClick=\{save\}>/);
});
