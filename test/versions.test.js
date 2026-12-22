import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionAtReceipt, setVersionChoice, chosenVersion } from '../src/ledger/versions.js';
import { versionLine, versionOptions, versionSentLine } from '../src/ledger/copy.js';
import { newLedger, ledgerHash, mergeRun, setRelevance, setDisclosure } from '../src/ledger/state.js';
import { renderLogPage } from '../src/ledger/logpage.js';

const v = (number, createdAt) => ({ number, createdAt });
const received = '2026-11-18';

test('versionAtReceipt: a page not edited since receipt is unchanged', () => {
  const f = versionAtReceipt([v(2, '2026-11-02T15:00:00.000Z'), v(1, '2026-10-01T15:00:00.000Z')], { received });
  assert.equal(f.status, 'unchanged');
  assert.equal(f.atReceipt.number, 2);
  assert.equal(versionLine(f, received), null);
});

test('versionAtReceipt: changed once after receipt', () => {
  const f = versionAtReceipt([v(1, '2026-10-01T15:00:00.000Z'), v(2, '2026-11-20T15:00:00.000Z')], { received });
  assert.deepEqual([f.status, f.atReceipt.number, f.latest.number], ['changed', 1, 2]);
  assert.equal(versionLine(f, received), 'Changed after this request was received: version 2, Nov 20, 2026. Received Nov 18, 2026.');
});

test('versionAtReceipt: changed many times picks the last version before receipt and the newest', () => {
  const list = [1, 2, 3, 4, 5, 6, 7].map(n => v(n, `2026-11-${String(12 + n).padStart(2, '0')}T15:00:00.000Z`)); // v5 on Nov 17, v6 on Nov 18, v7 on Nov 19
  const f = versionAtReceipt(list.reverse(), { received });
  assert.deepEqual([f.status, f.atReceipt.number, f.latest.number], ['changed', 6, 7]);
  assert.deepEqual(versionOptions(f).map(o => o.label), ['Release version 6, current at receipt', 'Release the latest version (7 when checked)']);
});

test('versionAtReceipt: a page created after receipt is new, not changed, and offers no choice', () => {
  const f = versionAtReceipt([v(1, '2026-11-19T15:00:00.000Z'), v(2, '2026-11-20T15:00:00.000Z')], { received });
  assert.equal(f.status, 'new');
  assert.equal(f.atReceipt, null);
  assert.equal(versionLine(f, received), 'Created after this request was received: Nov 19, 2026. Received Nov 18, 2026.');
});

test('versionAtReceipt: the received day counts in Eastern time, and the request timestamp splits that day when known', () => {
  // 02:00 UTC on Nov 19 is 9 pm on Nov 18 in Kentucky's Eastern zone.
  const list = [v(1, '2026-10-01T15:00:00.000Z'), v(2, '2026-11-19T02:00:00.000Z')];
  assert.equal(versionAtReceipt(list, { received }).status, 'unchanged');
  assert.equal(versionAtReceipt(list, { received, receivedAt: '2026-11-18T10:00:00.000-0500' }).status, 'changed');
});

test('versionAtReceipt: a list cut short before receipt says nothing', () => {
  assert.equal(versionAtReceipt([v(300, '2026-11-20T15:00:00.000Z')], { received }), null);
  assert.equal(versionAtReceipt([], { received }), null);
});

test('setVersionChoice stores the choice outside ledgerHash and freezes on send', () => {
  const page = { candidate: { pageAri: 'p1', pageId: '1', title: 'Plow log', paths: [] }, relevance: null, disclosure: null, stillFound: true };
  const l = { ...newLedger({ requestKey: 'REC-1', received, scope: { custodians: [], from: '2026-01-01', to: '2026-12-31' } }), records: { p1: page } };
  const facts = { p1: versionAtReceipt([v(4, '2026-11-01T15:00:00.000Z'), v(7, '2026-11-20T15:00:00.000Z')], { received }) };
  const chose = setVersionChoice(l, facts, 'p1', 'receipt');
  assert.deepEqual(chose.versionChoice, { p1: { which: 'receipt', version: 4 } });
  assert.equal(chosenVersion(chose, 'p1'), 4);
  assert.equal(ledgerHash(chose), ledgerHash(l));
  assert.equal(chosenVersion(setVersionChoice(chose, facts, 'p1', 'latest'), 'p1'), null);
  assert.throws(() => setVersionChoice({ ...l, responded: { at: 'x' } }, facts, 'p1', 'receipt'), /already sent/);
  assert.throws(() => setVersionChoice(l, { p1: { status: 'unchanged' } }, 'p1', 'receipt'), /not changed/);
  assert.equal(versionSentLine(4, true), 'Sent version 4, the version current at receipt.');
});

test('the search record names a page edited after receipt and the version sent, and nothing when none was', () => {
  const ari = 'ari:cloud:confluence:c:page/1';
  const cand = { pageAri: ari, pageId: '1', title: 'Corridor retiming field notes', webUrl: 'https://x/wiki/pages/1', paths: [] };
  const run = { at: '2026-11-30T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
  let l = mergeRun({ ...newLedger({ requestKey: 'REC-2', received, scope: { custodians: [], from: '2026-09-01', to: '2027-02-28' } }), collectionTasks: [] }, run, [cand]);
  l = setDisclosure(setRelevance(l, ari, true, 'Field notes'), ari, true);
  const facts = { [ari]: versionAtReceipt([v(5, '2026-11-01T15:00:00.000Z'), v(7, '2026-11-20T15:00:00.000Z')], { received }) };
  const opts = { agency: 'Fictional', today: '2026-11-24', files: [{ pageAri: ari, name: 'f.html', sha256: 'abc', version: 5 }] };
  const html = renderLogPage(l, { ...opts, versions: facts });
  assert.ok(html.includes('<h3>Pages edited after receipt</h3><p>Corridor retiming field notes. Changed after this request was received: version 7, Nov 20, 2026. Received Nov 18, 2026. Sent version 5, the version current at receipt.</p>'));
  assert.ok(!renderLogPage(l, opts).includes('edited after receipt'));
});
