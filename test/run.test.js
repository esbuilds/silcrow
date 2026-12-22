import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSearch } from '../src/retrieval/run.js';
import { QUERY_KEYS } from '../src/graph/keys.js';

const CLOUD = 'c1';
const keyName = Object.fromEntries(Object.entries(QUERY_KEYS).map(([k, v]) => [v, k]));
const item = key => ({ __typename: 'JiraWorkItem', id: `ari:item/${key}`, key, summary: key });
const page = id => ({ __typename: 'ConfluencePage', id: `ari:cloud:confluence:${CLOUD}:page/${id}`, pageId: id, title: `Page ${id}`, webUrl: `https://x/wiki/spaces/S/pages/${id}`, lastUpdatedAt: '2026-11-13T00:00:00Z' });
const col = (key, data) => ({ key, value: { __typename: 'CypherQueryResultNode', id: data?.id ?? 'x', data } });
const conn = nodes => ({ edges: nodes.map(node => ({ node })), pageInfo: { hasNextPage: false, endCursor: null } });

// A tiny fake graph. `world` maps userId -> {assigned, reported, assignedPages, reportedPages, assignedRemote, reportedRemote};
// pages that are readable are in `readable`. Records every call and the max number in flight.
function fakeGraph(world, readable, { failOn } = {}) {
  const calls = []; let inFlight = 0, maxInFlight = 0;
  const fn = async (opName, query, v) => {
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise(r => setTimeout(r, 2));
    inFlight--;
    const name = v.queryKey ? keyName[v.queryKey] : query.match(/responsive_(\w+)\(/)[1];
    calls.push({ name, v });
    if (failOn === name) return { data: { [v.queryKey ? 'customQuery' : name]: null }, errors: [{ extensions: { code: 'GRAPH_DOWN' } }], ms: 1 };
    const w = world[v.userId || v.queryParams?.userId] || {};
    const p = v.queryParams || {};
    switch (name) {
      case 'atlassianUserAssignedJiraWorkItems': return { data: { [name]: conn((w.assigned || []).map(item)) } };
      case 'atlassianUserReportedJiraWorkItems': return { data: { [name]: conn((w.reported || []).map(item)) } };
      case 'assignedToLinkingPages': case 'reportedToLinkingPages': {
        const rows = (w[name === 'assignedToLinkingPages' ? 'assignedPages' : 'reportedPages'] || []).map(([k, id]) => ({ columns: [col('i', item(k)), col('p', page(id))] }));
        return { data: { customQuery: conn(rows) } };
      }
      case 'assignedToRemoteLinks': case 'reportedToRemoteLinks': {
        const rows = (w[name === 'assignedToRemoteLinks' ? 'assignedRemote' : 'reportedRemote'] || []).map(([k, id]) => ({ columns: [col('i', item(k)), col('r', { id: `r${k}${id}`, title: 'remote', webUrl: `https://x/wiki/spaces/S/pages/${id}` })] }));
        return { data: { customQuery: conn(rows) } };
      }
      case 'userCreatedWhiteboards': case 'userContributedWhiteboards': case 'userCreatedDatabases': case 'userContributedDatabases':
        return { data: { customQuery: conn((w[name] || []).map(n => ({ columns: [col('w', n)] }))) } };
      case 'connectorDocuments': {
        const rows = (w.archive || []).map(d => ({ columns: [col('d', d)] }));
        return { data: { customQuery: conn(rows) } };
      }
      case 'pageByAri': {
        const id = p.pageAri.split('/').pop();
        return { data: { customQuery: conn([{ columns: [col('p', readable.has(id) ? page(id) : null)] }]) } };
      }
    }
    throw new Error(`unexpected ${name}`);
  };
  return { fn, calls, max: () => maxInFlight };
}

const SCOPE = { custodians: [{ accountId: 'u1', name: 'Alana Grant' }], from: '2026-09-01', to: '2027-02-28' };
const deps = (fn, extra = {}) => ({ tgFn: fn, now: Date.now, cloudId: CLOUD, budgetMs: 15000, concurrency: 5, ...extra });
async function runToEnd(scope, d) {
  let r = await runSearch(scope, d), calls = 1;
  while (!r.done) { r = await runSearch(scope, d, r.resume); calls++; }
  return { ...r, calls };
}

test('hydrations run in parallel and deduped', async () => {
  const remote = ['1', '1', '2', '2', '3', '3', '4', '4', '5', '5'].map((id, k) => [`ISR-${k}`, id]);
  const g = fakeGraph({ 'ari:cloud:identity::user/u1': { assignedRemote: remote } }, new Set(['1', '2', '3', '4', '5']));
  const r = await runToEnd(SCOPE, deps(g.fn));
  assert.equal(g.calls.filter(c => c.name === 'pageByAri').length, 5);
  assert.ok(g.max() <= 5, `max in flight ${g.max()}`);
  assert.ok(g.max() > 1, 'ran sequentially');
  assert.equal(r.candidates.length, 5);
});

test('returns a resume token when the budget runs out and finishes on the next call', async () => {
  const w = { 'ari:cloud:identity::user/u1': { assigned: ['ISR-1'], assignedPages: [['ISR-1', '7']], assignedRemote: [['ISR-1', '8']] } };
  const g = fakeGraph(w, new Set(['8']));
  let t = 0; const now = () => (t += 1000); // every clock read costs a second
  const first = await runSearch(SCOPE, deps(g.fn, { now, budgetMs: 3000, concurrency: 1 }));
  assert.equal(first.done, false);
  assert.ok(first.resume);
  JSON.parse(JSON.stringify(first.resume)); // must survive storage
  const r = await runToEnd(SCOPE, deps(g.fn, { now, budgetMs: 3000, concurrency: 1 }));
  assert.ok(r.calls > 1);
  assert.deepEqual(r.candidates.map(c => c.pageId).sort(), ['7', '8']);
});

test('union of assigned and reported for every custodian', async () => {
  const two = { ...SCOPE, custodians: [{ accountId: 'u1', name: 'A' }, { accountId: 'u2', name: 'B' }] };
  const g = fakeGraph({
    'ari:cloud:identity::user/u1': { assigned: ['ISR-1'], assignedPages: [['ISR-1', '10']] },
    'ari:cloud:identity::user/u2': { reported: ['ISR-2'], reportedPages: [['ISR-2', '20']] },
  }, new Set());
  const r = await runToEnd(two, deps(g.fn));
  for (const u of ['u1', 'u2']) {
    const names = g.calls.filter(c => (c.v.userId || c.v.queryParams?.userId) === `ari:cloud:identity::user/${u}`).map(c => c.name).sort();
    assert.deepEqual(names, ['assignedToLinkingPages', 'assignedToRemoteLinks', 'atlassianUserAssignedJiraWorkItems', 'atlassianUserReportedJiraWorkItems', 'reportedToLinkingPages', 'reportedToRemoteLinks',
      'userContributedDatabases', 'userContributedWhiteboards', 'userCreatedDatabases', 'userCreatedWhiteboards']);
  }
  assert.deepEqual(r.candidates.map(c => [c.pageId, c.paths[0].relation]).sort(), [['10', 'assigned'], ['20', 'reported']]);
  assert.equal(r.run.coverage.workItems, 2);
});

test('a failed query is reported as not searched, never dropped silently', async () => {
  const g = fakeGraph({}, new Set(), { failOn: 'reportedToLinkingPages' });
  const r = await runToEnd(SCOPE, deps(g.fn));
  assert.deepEqual(r.run.coverage.notSearched, [{ query: 'reportedToLinkingPages', custodian: 'Alana Grant', errors: ['GRAPH_DOWN'] }]);
});

test('unreadable remote-link page is counted in coverage', async () => {
  const g = fakeGraph({ 'ari:cloud:identity::user/u1': { assigned: ['ISR-5'], assignedRemote: [['ISR-5', '44']] } }, new Set());
  const r = await runToEnd(SCOPE, deps(g.fn));
  assert.deepEqual(r.run.coverage.unreadable, [{ workItemKey: 'ISR-5', count: 1 }]);
  assert.equal(r.candidates.length, 0);
});

import { archiveRecords, phraseWords } from '../src/retrieval/run.js';
import { coverageLines } from '../src/ledger/copy.js';
test('archive: one graph query over the connector documents, kept when the title shares the requester\'s words, apart from the records to decide', async () => {
  const doc = (id, displayName, url = `https://legacy-archive.example.com/records/${id}`) => ({ id, displayName, url });
  const g = fakeGraph({ undefined: { archive: [
    doc('a1', 'Fictional record: signal timing sheet, Main and 5th, October 2026'),
    doc('a1', 'Fictional record: signal timing sheet, Main and 5th, October 2026'),
    doc('a2', 'Fictional request: parks board email, spring 2021'),
    doc('a3', 'Signal complaint log export, Main corridor', 'javascript:alert(1)'),
  ] } }, new Set());
  const r = await runToEnd({ ...SCOPE, keywordPhrase: 'Main Street signal timing' }, deps(g.fn));
  assert.deepEqual(r.run.archive, [
    { title: 'Fictional record: signal timing sheet, Main and 5th, October 2026', url: 'https://legacy-archive.example.com/records/a1', matched: ['main', 'signal', 'timing'] },
    { title: 'Signal complaint log export, Main corridor', url: null, matched: ['main', 'signal'] },
  ]);
  assert.equal(r.candidates.length, 0);
  assert.equal(g.calls.filter(c => c.name === 'connectorDocuments').length, 1);
  assert.deepEqual(r.run.coverage.archive, { rows: 4, kept: 2 });
  assert.ok(coverageLines({ ...r.run.coverage, crosscheck: undefined }).includes("Older records system, loaded into the graph by Silcrow's connector: searched through the graph for the requester's words, 2 records found (2 other documents there did not match)."));
  const none = await runToEnd(SCOPE, deps(fakeGraph({}, new Set()).fn));
  assert.equal(none.run.coverage.archive, undefined, 'no phrase, no archive search');
  assert.deepEqual(phraseWords('Records about the Main Street signal'), ['main', 'street', 'signal']);
  assert.deepEqual(archiveRecords([{ d: { data: { displayName: 'Street map' } } }], 'Main Street signal timing'), []);
});
