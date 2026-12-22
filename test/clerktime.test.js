// Clerk time (eval/timing/PROTOCOL.md): every decision carries a time outside the hashed fields, the panel line
// under "Ready to respond", and the report script's decision rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure, markRestNotResponsive, ledgerHash } from '../src/ledger/state.js';
import { clockLine } from '../src/ledger/copy.js';
import { summarize, renderReport, parseLine } from '../eval/timing/report.mjs';

const ari = id => `ari:cloud:confluence:c1:page/${id}`;
const cand = (id, title) => ({ pageAri: ari(id), pageId: id, title, paths: [['custodian', 'page']] });
const DRAFTED = { model: 'claude', at: '2026-11-20T15:01:00.000Z' };
const fresh = () => mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-11-20', scope: { custodians: [{ accountId: 'a1', name: 'Dana' }], keywordPhrase: 'paving', from: '2026-01-01', to: '2026-11-20' } }),
  { at: '2026-11-20T15:00:00.000Z', ms: 900 }, [cand('101', 'Paving plan'), cand('102', 'Lunch order')]);

// Built with main ef4de7a (production 9.4.0), before decision times existed, and hashed there. A ledger already
// sent carries this hash in its letter; it must still verify.
const PRE_1204 = {"requestKey":"REC-1","received":"2026-11-20","scope":{"custodians":[{"accountId":"a1","name":"Dana"}],"keywordPhrase":"paving","from":"2026-01-01","to":"2026-11-20"},"runs":[{"at":"2026-11-20T15:00:00.000Z","ms":900}],"records":{"ari:cloud:confluence:c1:page/101":{"candidate":{"pageAri":"ari:cloud:confluence:c1:page/101","pageId":"101","title":"Paving plan","paths":[["custodian","page"]]},"relevance":{"responsive":true,"reason":"About paving.","drafted":{"model":"claude","at":"2026-11-20T15:01:00.000Z"}},"disclosure":{"release":true,"drafted":{"model":"claude","at":"2026-11-20T15:01:00.000Z"}},"stillFound":true},"ari:cloud:confluence:c1:page/102":{"candidate":{"pageAri":"ari:cloud:confluence:c1:page/102","pageId":"102","title":"Lunch order","paths":[["custodian","page"]]},"relevance":{"responsive":false,"reason":"Not about paving."},"disclosure":null,"stillFound":true}},"delay":null,"collectionTasks":[]};
const PRE_1204_HASH = '40936c961d451d7b0116abe22af3c9f2bfd3f174dc3d18f5f1c82e7461de8f94';

const decideBoth = () => {
  let l = setRelevance(fresh(), ari('101'), true, 'About paving.', DRAFTED);
  l = setDisclosure(l, ari('101'), true, null, null, [], false, DRAFTED);
  return setRelevance(l, ari('102'), false, 'Not about paving.');
};

test('a ledger hashed before decision times hashes the same now', () => {
  assert.equal(ledgerHash(structuredClone(PRE_1204)), PRE_1204_HASH);
});

test('the same decisions made today carry times and still give the pre-change hash', () => {
  const l = decideBoth();
  assert.ok(l.firstListed && l.decidedAt[ari('101')] && l.decidedAt[ari('102')]);
  const { firstListed, decidedAt, ...rest } = l;
  assert.deepEqual(rest, PRE_1204);
  assert.equal(ledgerHash(l), PRE_1204_HASH);
});

test('a hand decision and a drafted one both get a time; markRest stamps every record it decides', () => {
  const before = Date.now();
  const hand = setRelevance(fresh(), ari('102'), false, 'Not about paving.');
  const drafted = setRelevance(fresh(), ari('101'), true, 'About paving.', DRAFTED);
  for (const [l, a] of [[hand, ari('102')], [drafted, ari('101')]]) {
    const t = Date.parse(l.decidedAt[a]);
    assert.ok(t >= before && t <= Date.now());
  }
  assert.deepEqual(Object.keys(markRestNotResponsive(fresh(), 'Not about paving.').decidedAt).sort(), [ari('101'), ari('102')]);
  assert.ok(setDisclosure(drafted, ari('101'), true, null, null, []).decidedAt[ari('101')]);
});

test('firstListed is set once, by the first search that lists records', () => {
  const empty = newLedger({ requestKey: 'R', received: '2026-11-20', scope: {} });
  assert.equal(mergeRun(empty, { at: 'x', ms: 1 }, []).firstListed, undefined);
  const kw = mergeKeywordHits(empty, [{ pageAri: ari('9'), pageId: '9', title: 'T' }]);
  assert.ok(kw.firstListed);
  const l = { ...fresh(), firstListed: '2026-11-20T15:00:01.000Z' };
  assert.equal(mergeRun(l, { at: 'y', ms: 1 }, [cand('103', 'More')]).firstListed, '2026-11-20T15:00:01.000Z');
  // A ledger listed before firstListed existed: records, no firstListed. A later search doesn't stamp a late one.
  const { firstListed, ...old } = fresh();
  assert.equal(mergeRun(old, { at: 'z', ms: 1 }, [cand('103', 'More')]).firstListed, undefined);
  assert.equal(mergeKeywordHits(old, [{ pageAri: ari('9'), pageId: '9', title: 'T' }]).firstListed, undefined);
  assert.equal(clockLine(setRelevance(mergeRun(old, { at: 'z', ms: 1 }, []), ari('101'), true, 'About paving.')), null);
});

const timed = (secs, n = 12) => {
  const records = {}, decidedAt = {};
  for (let i = 0; i < n; i++) {
    records[ari(i)] = { relevance: { responsive: false, reason: 'r' } };
    decidedAt[ari(i)] = new Date(Date.parse('2026-12-04T15:00:00.000Z') + (secs * 1000 * (i + 1)) / n).toISOString();
  }
  return { records, decidedAt, firstListed: '2026-12-04T15:00:00.000Z' };
};

test('the panel line: under a minute, minutes, over an hour, one decision', () => {
  assert.equal(clockLine(timed(112)), '12 decisions, 1:52 from first record.');
  assert.equal(clockLine(timed(42)), '12 decisions, 0:42 from first record.');
  assert.equal(clockLine(timed(3907)), '12 decisions, 1:05:07 from first record.');
  assert.equal(clockLine(timed(5, 1)), '1 decision, 0:05 from first record.');
});

test('an old ledger, or one with any decided record untimed, shows no line', () => {
  assert.equal(clockLine(PRE_1204), null);
  const l = timed(112);
  delete l.decidedAt[ari(3)];
  assert.equal(clockLine(l), null);
  assert.equal(clockLine({ ...timed(112), firstListed: undefined }), null);
  assert.equal(clockLine(fresh()), null); // nothing decided yet
});

const row = (person, mode, line) => ({ person, mode, request: 'REC-9', line });

test('report: drafts twice as fast per decision publishes the sentence; slower does not', () => {
  assert.deepEqual(parseLine('12 decisions, 1:05:07 from first record.'), { decisions: 12, seconds: 3907 });
  const s = summarize([
    row('A', 'hand', '12 decisions, 7:20 from first record.'), row('A', 'drafts', '12 decisions, 1:40 from first record.'),
    row('B', 'hand', '12 decisions, 8:00 from first record.'), row('B', 'drafts', '12 decisions, 2:04 from first record.'),
  ]);
  assert.equal(s.publish, true);
  assert.equal(s.headline, 'Decided 12 records in 1:52 with drafts against 7:40 by hand, two people, one request each. Small sample.');
  assert.match(renderReport(s, '2026-12-06'), /The rule is met\./);
  const slow = summarize([row('A', 'hand', '12 decisions, 4:00 from first record.'), row('A', 'drafts', '12 decisions, 2:01 from first record.')]);
  assert.equal(slow.publish, false);
  assert.equal(slow.headline, null);
  assert.match(renderReport(slow, '2026-12-06'), /not published/);
  assert.throws(() => summarize([row('A', 'fast', '1 decision, 0:05 from first record.')]));
});
