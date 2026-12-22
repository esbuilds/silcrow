// "Ask custodians" makes work items in the agency's own project, assigned to the custodian. A later request's search
// reached them (Dec 17): they are Silcrow asking someone to look, so no search counts them or offers them as a record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { confirmedTaskKeys, taskPlans, TASK_INDEX } from '../src/ledger/collect.js';
import { buildCandidates } from '../src/retrieval/candidates.js';
import { coverageLines } from '../src/ledger/copy.js';
import { pickWorkItems } from '../src/retrieval/workitems.js';

const CASSI = { name: 'Cassi Owens', accountId: 'acc-cassi' };
const SCOPE = { custodians: [CASSI], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'signal timing' };
const [PLAN] = taskPlans({ requestKey: 'REC-2', requestUrl: null, scope: SCOPE, received: '2026-11-30', tasks: [] });
const LEDGERS = { 'REC-2': { collectionTasks: [{ source: 'Email', status: 'Not collected' }, { source: 'Custodian', custodian: CASSI, issueKey: 'PWIT-50' }] } };
const reads = [];
const readLedger = async k => { reads.push(k); return LEDGERS[k] || null; };

test('a task from an earlier request counts as one only when that request holds its key', async () => {
  const issues = [
    { key: 'PWIT-50', summary: PLAN.summary },
    { key: 'PWIT-60', summary: PLAN.summary }, // a person's copy of the title: REC-2 never made it
    { key: 'PWIT-61', summary: PLAN.summary.replace('REC-2', 'REC-9') }, // no such request here
    { key: 'PWIT-62', summary: 'Records search for the council' },
    { key: 'PWIT-63', summary: null },
  ];
  assert.deepEqual(await confirmedTaskKeys(issues, readLedger), ['PWIT-50']);
  assert.deepEqual(reads, ['REC-2', 'REC-9'], 'one read per request named');
});

const i = (key, summary = key) => ({ key, summary, id: `ari:cloud:jira:c:issue/${key.slice(5)}` });
const rows = keys => ({ workItems: keys.flatMap(k => ['assigned', 'reported'].map(relation => ({ custodian: 'Cassi Owens', relation, i: i(k) }))), contentRows: [], remoteRows: [], hydrated: new Map() });

test('tasks left out are counted once each and said in one coverage line; without any, nothing is said', () => {
  const r = buildCandidates(rows(['PWIT-11', 'PWIT-50', 'PWIT-51']), SCOPE, ['PWIT-50', 'PWIT-51', 'PWIT-99']);
  assert.equal(r.coverage.workItems, 1);
  assert.equal(r.coverage.ownTasks, 2, 'PWIT-99 was never reached');
  const lines = n => coverageLines({ workItems: 1, unreadable: [], notSearched: [], ...(n && { ownTasks: n }) });
  assert.ok(lines(2).includes('2 custodian tasks Silcrow made are not counted as work items or records: they ask people to search.'));
  assert.ok(lines(1).includes('1 custodian task Silcrow made is not counted as a work item or a record: it asks someone to search.'));
  assert.equal(lines(2).length, lines(0).length + 1);
  assert.equal('ownTasks' in buildCandidates(rows(['PWIT-11']), SCOPE, ['PWIT-50']).coverage, false);
});

test('a request that mentions email and shared drives does not list an earlier task as a record', () => {
  const g = [{ custodian: 'Cassi Owens', relation: 'assigned', webUrl: null, ...i('PWIT-50', PLAN.summary) }];
  const pick = exclude => pickWorkItems({ graphItems: g, candidates: [], requestText: 'All email and files on the shared drives about signal timing', keywordPhrase: 'signal timing', exclude, requestProject: 'REC' });
  assert.equal(pick([]).listed.length, 1, 'what happened before');
  assert.deepEqual([pick(['PWIT-50']).listed.length, pick(['PWIT-50']).rest], [0, 0]);
});

test('every search, its Jira comparison and the sealed search leave out the tasks of every request', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.equal(TASK_INDEX, 'collection:keys');
  assert.doesNotMatch(src.replace(/async function ownTaskKeys[\s\S]*?\n}\n/, ''), /collectionKeys\(/, 'only ownTaskKeys reads one request\'s keys');
  const ask = src.slice(src.indexOf("resolver.define('askCustodians'"), src.indexOf("resolver.define('refreshCollection'"));
  assert.match(ask, /kv\.set\(TASK_INDEX/, 'a new task joins the index');
});
