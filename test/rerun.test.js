import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { sealOf, changedQueries, rerunFindings, rerunNote } from '../src/ledger/rerun.js';
import { RERUN_NONE } from '../src/ledger/copy.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title, lastUpdatedAt) => ({
  pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt,
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }],
});
const KEYS = { assignedToLinkingPages: 'k1', reportedToLinkingPages: 'k2', pageByAri: 'k3' };
const run = {
  at: '2026-11-14T15:00:00.000Z', ms: 900,
  queries: [{ opName: 'atlassianUserAssignedJiraWorkItems', errors: [] }, { opName: 'assignedToLinkingPages', errors: [] }, { opName: 'pageByAri', errors: [] }],
  coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] },
};
const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal' };

// A sent ledger: one record released, one withheld (both decided). Received Nov 18.
function sent() {
  let l = mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-11-18', scope }), run, [cand('1', 'Signal timing plan', '2026-11-01T10:00:00Z'), cand('2', 'Signal vendor contract', '2026-11-02T10:00:00Z')]);
  l = setRelevance(l, ari('1'), true, 'about signals');
  l = setDisclosure(l, ari('1'), true);
  l = setRelevance(l, ari('2'), true, 'about signals');
  l = setDisclosure(l, ari('2'), false, '61.878(1)(c)1', 'confidential vendor pricing');
  return { ...l, responded: { at: '2026-11-20T17:00:00.000Z' } };
}

test('rerun: nothing new when the rerun reaches only what the response had', () => {
  const l = sent();
  const r = rerunFindings(l, Object.values(l.records).map(x => x.candidate));
  assert.deepEqual(r, { before: [], after: [] });
  assert.match(rerunNote({ at: '2026-12-02T10:00:00Z', sealedAt: run.at, ...r }), new RegExp(RERUN_NONE.replace(/'/g, '.')));
});

test('rerun: a record last changed before the receipt day is listed as before, with its path', () => {
  const l = sent();
  const r = rerunFindings(l, [...Object.values(l.records).map(x => x.candidate), cand('3', 'Signal cabinet photos', '2026-11-17T23:00:00Z')]);
  assert.deepEqual(r.before.map(c => c.title), ['Signal cabinet photos']);
  assert.equal(r.after.length, 0);
  const note = rerunNote({ at: '2026-12-02T10:00:00Z', sealedAt: run.at, ...r });
  assert.match(note, /Reachable now and not in the response: 1 record last changed before the day this request was received\./);
  assert.match(note, /- Signal cabinet photos \(https:\/\/x\/wiki\/pages\/3\)\. Cassi Owens \(assigned\), PWIT-11, linked from, Signal cabinet photos/);
  assert.match(note, /Nothing was sent to the requester\./);
});

test('rerun: a record changed on or after the receipt day is listed as after', () => {
  const r = rerunFindings(sent(), [cand('4', 'Signal retiming memo', '2026-11-18T08:00:00Z'), cand('5', 'Signal outage list', '2026-11-25T08:00:00Z')]);
  assert.equal(r.before.length, 0);
  assert.deepEqual(r.after.map(c => c.title), ['Signal outage list', 'Signal retiming memo']);
  assert.match(rerunNote({ at: '2026-12-02T10:00:00Z', sealedAt: run.at, ...r }), /2 records last changed on or after the day/);
});

test('rerun: a record already decided (withheld on purpose) is never listed as new', () => {
  const l = sent();
  const withheld = { ...l.records[ari('2')].candidate, lastUpdatedAt: '2026-11-01T00:00:00Z' };
  assert.deepEqual(rerunFindings(l, [withheld]), { before: [], after: [] });
});

test('rerun: the seal keeps the scope and the persisted key of each query the last run used, outside ledgerHash', () => {
  const l = sent();
  const hash = ledgerHash(l);
  const s = sealOf(l, KEYS, ['PWIT-99']);
  assert.deepEqual(s, { at: run.at, scope, exclude: ['PWIT-99'], queryKeys: { assignedToLinkingPages: 'k1', pageByAri: 'k3' } });
  assert.equal(ledgerHash({ ...l, sealedSearch: s }), hash);
  assert.deepEqual(changedQueries(s, KEYS), []);
  assert.deepEqual(changedQueries(s, { ...KEYS, pageByAri: 'new' }), ['pageByAri']);
  assert.deepEqual(sealOf({ ...l, runs: [] }, KEYS).queryKeys, {});
});
