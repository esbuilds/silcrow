// The seeded sample REC-1 shows the search lead ledger without any seed change: its two work item records are PWIT-11
// (assigned to and reported by Cassi Owens) and PWIT-12 (assigned to Cassi, reported by Jennifer Evans), straight from
// src/seed/corpus.json. With Cassi in the scope, Jennifer Evans is the one lead. On a site with one person every corpus
// name is the same account, so there is no lead there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun } from '../src/ledger/state.js';
import { workItemCandidates } from '../src/retrieval/workitems.js';
import { leadsOf, leadReasons } from '../src/ledger/leads.js';
import { SAMPLE } from '../src/seed/sample.js';

const corpus = JSON.parse(readFileSync(new URL('../src/seed/corpus.json', import.meta.url), 'utf8'));
const item = ref => corpus.workItems.find(w => w.ref === ref);

function rec1(accountOf) {
  const listed = ['W11', 'W12'].map(ref => ({ key: `PWIT-${ref.slice(1)}`, id: `ari:cloud:jira:c:issue/${ref}`, summary: item(ref).summary, webUrl: null,
    tags: [{ custodian: SAMPLE.custodian, relation: 'assigned' }] }));
  const user = name => ({ accountId: accountOf(name), displayName: name });
  const details = new Map(listed.map((w, n) => { const c = item(['W11', 'W12'][n]);
    return [w.key, { summary: c.summary, created: '2026-10-01T00:00:00Z', updated: '2026-10-02T00:00:00Z', comment: { total: 0 }, attachment: [], assignee: user(c.assignee), reporter: user(c.reporter) }]; }));
  const { candidates } = workItemCandidates(listed, details, { from: SAMPLE.from, to: SAMPLE.to });
  const run = { at: '2026-12-16T15:00:00Z', ms: 1, queries: [], coverage: { workItems: 2, unreadable: [], notSearched: [] } };
  return mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-12-16', scope: { custodians: [{ name: SAMPLE.custodian, accountId: accountOf(SAMPLE.custodian) }], from: SAMPLE.from, to: SAMPLE.to, keywordPhrase: SAMPLE.keywordPhrase } }), run, candidates);
}

test('REC-1 on a demo site surfaces exactly one lead: Jennifer Evans, reporter of PWIT-12', () => {
  const l = rec1(name => `acct-${name}`);
  assert.deepEqual(leadsOf(l).map(({ id, label, via }) => ({ id, label, via })),
    [{ id: 'person:acct-Jennifer Evans', label: 'Jennifer Evans', via: 'reporter of PWIT-12, a work item among the records' }]);
  assert.deepEqual(leadReasons(l), ['1 lead from the graph has no disposition (Jennifer Evans): mark it searched, out of scope, inaccessible or unavailable.']);
});

test('REC-1 on a site with one person surfaces no lead', () => {
  assert.deepEqual(leadsOf(rec1(() => 'me')), []);
});
