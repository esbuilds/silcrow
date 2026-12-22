import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, markSelectedNotResponsive, markRestNotResponsive, ledgerHash } from '../src/ledger/state.js';
import { selectedLine, markSelectedButton } from '../src/ledger/copy.js';
import { WRITE_RESOLVERS } from '../src/authz.js';

const ari = n => `ari:cloud:confluence:c1:page/${n}`;
const scope = { custodians: [{ name: 'Ana', accountId: 'a1' }], from: '2026-01-01', to: '2026-12-01', keywordPhrase: '' };
const fresh = () => mergeRun(newLedger({ requestKey: 'REC-3', received: '2026-12-01', scope }), { at: '2026-12-02T10:00:00.000Z', queries: [], coverage: {} },
  [1, 2, 3, 4].map(n => ({ pageAri: ari(n), title: `Page ${n}`, paths: [], webUrl: null })));

test('Mark N selected not responsive decides exactly the ticked records, any subset, as one-by-one decisions would', () => {
  const l = setRelevance(fresh(), ari(1), true, 'About the signal.');
  const m = markSelectedNotResponsive(l, [ari(2), ari(4), ari(2)], 'Not about the signal.');
  assert.deepEqual([1, 2, 3, 4].map(n => m.records[ari(n)].relevance?.responsive ?? null), [true, false, null, false]);
  assert.ok(!m.records[ari(3)].relevance, 'an unticked record stays undecided');
  const byHand = setRelevance(setRelevance(l, ari(2), false, 'Not about the signal.'), ari(4), false, 'Not about the signal.');
  assert.equal(ledgerHash(m), ledgerHash(byHand));
  assert.deepEqual(markSelectedNotResponsive(fresh(), [ari(1)], 'x').records[ari(1)].relevance.responsive, false, 'works before any other decision');
  assert.ok(markRestNotResponsive(m, 'The rest.').records[ari(3)].relevance, 'Mark the rest still takes what is left');
});

test('a selection is refused whole: no reason, nothing ticked, a record not listed, one already decided, or a sent request', () => {
  const l = setRelevance(fresh(), ari(1), true, 'About the signal.');
  assert.throws(() => markSelectedNotResponsive(l, [ari(2)], '  '), /needs a reason/);
  assert.throws(() => markSelectedNotResponsive(l, [], 'x'), /Select at least one/);
  assert.throws(() => markSelectedNotResponsive(l, 'nope', 'x'), /Select at least one/);
  assert.throws(() => markSelectedNotResponsive(l, [ari(2), ari(9)], 'x'), /not on this search record/);
  assert.throws(() => markSelectedNotResponsive(l, [ari(2), ari(1)], 'x'), /already has a relevance decision/);
  assert.throws(() => markSelectedNotResponsive({ ...l, responded: { at: 'x' } }, [ari(2)], 'x'), /already sent/);
});

test('the panel: a checkbox on each undecided record, status in words, two presses, under the permission check', () => {
  assert.equal(selectedLine(1), '1 record selected.');
  assert.equal(selectedLine(3), '3 records selected.');
  assert.equal(markSelectedButton(3, false), 'Mark 3 selected not responsive');
  assert.equal(markSelectedButton(3, true), 'Press again to mark 3 selected not responsive');
  assert.ok(WRITE_RESOLVERS.includes('markSelected'), 'the server checks Resolve issues first (src/authz.js)');
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /\{pick && !editing && <Checkbox label=\{SELECT_LABEL\} isChecked=\{pick\.on\}/);
  assert.match(panel, /const pickOf = ari => \(!v\.ledger \|\| v\.ledger\.responded \|\| v\.ledger\.records\[ari\]\?\.relevance \? null/, 'only undecided records on an unsent request');
  assert.match(panel, /const n = aris\.length, armed = armedFor === n;/, 'the arm holds only for the count it was pressed at');
  assert.match(panel, /if \(!armed\) return setArmedFor\(n\); setArmedFor\(0\); const r = await call\('markSelected', \{ pageAris: aris, reason \}\)/);
  assert.match(panel, /<MarkSelected aris=\{pickedOpen\} call=\{\(n, p\) => call\(n, p\)\.then\(bump\(null\)\)\}/, 'focus moves on after it, as after Mark the rest (F18)');
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /resolver\.define\('markSelected', withLedger\(\(l, \{ pageAris, reason \}\) => markSelectedNotResponsive\(l, pageAris, reason\)\)\);/);
});
