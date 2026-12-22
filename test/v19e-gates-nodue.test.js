// A built clock with no counted date says why in the law's terms; only an unbuilt one says "isn't built yet".
import test from 'node:test';
import assert from 'node:assert/strict';
import { jurisdiction, NOT_BUILT } from '../src/clock/engine.js';
import { law, noDueReason } from '../src/clock/law.js';

test('conditional, presumptive and no-count clocks give their reason, never NOT_BUILT', () => {
  for (const id of ['ak', 'ct', 'la', 'mt', 'co', 'az', 'wi']) {
    const j = jurisdiction(id), why = noDueReason(j);
    assert.notEqual(why, NOT_BUILT, id);
    assert.ok(why.includes(j.clock.citation), id);
    for (const line of [law(j).panelLine('2026-12-01', false), law(j).lawGivesUntil(null), law(j).intakeLine(null), law(j).requesterNote, law(j).gives(null)])
      assert.ok(!line.includes(NOT_BUILT), `${id}: ${line}`);
  }
  assert.match(noDueReason(jurisdiction('ak')), /^2 AAC 96\.325\(a\) sets a deadline \(10th working day\) only in some cases, so no due date is counted\. When it applies: 2 AAC 96 applies/);
  assert.match(noDueReason(jurisdiction('co')), /presumes three working days is reasonable only when the records are in active use/);
});

test('an unbuilt state still says its clock is not built', () => {
  assert.equal(noDueReason(jurisdiction('tn')), NOT_BUILT);
  assert.ok(law(jurisdiction('tn')).panelLine('2026-12-01', false).includes(NOT_BUILT));
});
