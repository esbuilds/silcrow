import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash, attributeDecisions } from '../src/ledger/state.js';

const A = 'ari:cloud:confluence:c1:page/1', B = 'ari:cloud:confluence:c1:page/2';
const cand = (ari, title) => ({ pageAri: ari, title, paths: [], webUrl: null });
const scope = { custodians: [{ name: 'Ana', accountId: 'a1' }], from: '2026-01-01', to: '2026-12-01', keywordPhrase: '' };

function searched() {
  const l = newLedger({ requestKey: 'REC-3', received: '2026-12-01', scope });
  return mergeRun(l, { at: '2026-12-02T10:00:00.000Z', queries: [], coverage: {} }, [cand(A, 'Notes'), cand(B, 'Minutes')]);
}

test('decidedBy: the account that set a decision is stored per record, on the ledger top level', () => {
  const before = searched();
  const after = attributeDecisions(before, setRelevance(before, A, true, 'Corridor notes'), 'acct-clerk');
  assert.deepEqual(after.decidedBy, { [A]: 'acct-clerk' });
  assert.equal(after.records[A].relevance.responsive, true, 'the decision itself is unchanged');
  assert.equal(after.decidedBy[B], undefined, 'a record not decided has no account');
});

test('decidedBy: a later decision by someone else changes the account for that record only', () => {
  const first = attributeDecisions(searched(), setRelevance(searched(), A, true, 'Notes'), 'acct-1');
  const second = attributeDecisions(first, setDisclosure(first, A, false, '61.878(1)(a)', 'Draft notes.', []), 'acct-2');
  assert.equal(second.decidedBy[A], 'acct-2');
});

test('decidedBy stays outside the hash: the same decisions hash the same with or without the account', () => {
  const plain = setRelevance(searched(), A, true, 'Notes');
  const attributed = attributeDecisions(searched(), plain, 'acct-clerk');
  assert.notEqual(attributed.decidedBy, undefined);
  assert.equal(ledgerHash(attributed), ledgerHash(plain));
});

test('decidedBy: a write that changes no decision, or no account, leaves the ledger as it was', () => {
  const before = searched();
  assert.equal(attributeDecisions(before, before, 'acct-1'), before);
  const decidedNow = setRelevance(before, A, true, 'Notes');
  assert.equal(attributeDecisions(before, decidedNow, undefined), decidedNow);
});

test('the save path attributes each decision to the calling account (withLedger in src/index.js)', () => {
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /const next = await fn\(ledger, payload \|\| \{\}\);/);
  // A write that took seconds is refused when another one was saved meanwhile, so no decision is overwritten.
  assert.match(index, /return \(now\?\.rev \|\| 0\) === \(ledger\.rev \|\| 0\) \? null : \{[^\n]*STALE_LINE \};/);
  assert.match(index, /if \(moved\) return moved;\n  return save\(context, \{ \.\.\.mergeKeywordHits/);
  assert.match(index, /if \(moved\) return moved;\n    return await save\(context, attributeDecisions\(ledger, next, context\.accountId\)\);/);
  assert.match(index, /save\(context, attributeDecisions\(ledger, fn\(ledger, payload \|\| \{\}\), context\.accountId\)\)/);
});
