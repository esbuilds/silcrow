import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../static/review/src/payloads.js';

// Classic and split send their decisions to the same decide resolver, so equal payloads make equal server changes.
// Each row: the split review's payload, the classic panel's for the same action, and the classic source it comes from.
const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
const ari = 'ari:cloud:confluence:fx:page/1', reason = 'The request names this study.', why = 'Fictional personal details.';
const rows = [
  ['responsive', P.relevance(ari, true, reason), { pageAri: ari, relevance: { responsive: true, reason } }, "decideAndClose({ pageAri: ari, relevance: { responsive: true, reason } })"],
  ['not responsive', P.relevance(ari, false, reason), { pageAri: ari, relevance: { responsive: false, reason } }, "decideAndClose({ pageAri: ari, relevance: { responsive: false, reason } })"],
  ['release', P.release(ari), { pageAri: ari, disclosure: { release: true } }, "decide({ pageAri: ari, disclosure: { release: true } })"],
  ['withhold', P.withhold(ari, 'a', why), { pageAri: ari, disclosure: { release: false, exemptionId: 'a', explanation: why } }, "decide({ pageAri: ari, disclosure: { release: false, exemptionId: exemption, explanation: why } })"],
  ['release with redactions', P.redact(ari, ['555-0142'], 'a', why), { pageAri: ari, disclosure: { release: true, redactions: ['555-0142'], exemptionId: 'a', explanation: why } }, "{ release: true, redactions: phrases, exemptionId: exemption, explanation: why }"],
  ['change release decision', P.clearRelease(ari), { pageAri: ari, disclosure: null }, "decide({ pageAri: ari, disclosure: null })"],
];

// One test over every row, so the count README states (test/copy.test.js) is the number npm test runs.
test('the split review sends what the classic panel sends', () => {
  for (const [what, split, classic, source] of rows) {
    assert.ok(panel.includes(source), `${what}: classic panel no longer sends: ${source}`);
    assert.deepEqual(split, classic, what);
  }
});

test('the split review sends decisions only through these builders', () => {
  const main = readFileSync(new URL('../static/review/src/main.jsx', import.meta.url), 'utf8');
  const calls = (main.match(/submit\(/g) || []).length;
  assert.ok(calls >= 5);
  assert.equal(calls, (main.match(/submit\(P\.\w+\(/g) || []).length);
});
