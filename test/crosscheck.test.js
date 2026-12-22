import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crosscheck, crosscheckLines, CAP } from '../src/retrieval/crosscheck.js';
import { coverageLines } from '../src/ledger/copy.js';

const CASSI = [{ name: 'Cassi Owens', accountId: 'acc-cassi' }];
const items = keys => keys.map(key => ({ custodian: 'Cassi Owens', key }));
const keys = n => Array.from({ length: n }, (_, i) => `PWIT-${i + 1}`);
const line = (graph, jira, exclude) => crosscheckLines(crosscheck(CASSI, items(graph), { 'Cassi Owens': jira }, exclude))[0];

test('equal key sets give the match line with the count', () => {
  assert.equal(line(keys(8), { ok: true, keys: keys(8).reverse() }),
    'Jira lists 8 work items assigned to or reported by Cassi Owens. The graph returned the same 8 work items.');
});

test('a key Jira has and the graph lacks is named and marked not searched', () => {
  const l = line(keys(8), { ok: true, keys: [...keys(8), 'PWIT-44'] });
  assert.match(l, /^Jira lists 9 work items assigned to or reported by Cassi Owens and the graph returned 8\. Not returned by the graph: PWIT-44\. Pages linked to it were not searched\./);
  assert.match(l, /check that work item by hand/);
});

test('zero graph rows against nine Jira rows names the scope possibility', () => {
  const l = line([], { ok: true, keys: keys(9) });
  assert.match(l, /the graph returned 0/);
  assert.match(l, /an administrator can turn a graph permission off for this app without an error/);
});

test('a failed JQL call yields the did-not-run line and says nothing about the graph result', () => {
  assert.equal(line(keys(3), { ok: false, status: 403 }),
    'The Jira comparison for Cassi Owens did not run (status 403). The graph result was not checked against Jira.');
});

test('collection task keys present on one side only do not produce a mismatch', () => {
  assert.match(line(keys(3), { ok: true, keys: [...keys(3), 'PWIT-43'] }, ['PWIT-43']), /The graph returned the same 3 work items\./);
});

test('past the cap the sets are not compared, and long key lists are cut', () => {
  assert.match(line(keys(3), { ok: true, keys: keys(CAP), capped: true }), new RegExp(`more than ${CAP} work items`));
  assert.match(line([], { ok: true, keys: keys(14) }), /PWIT-10 and 4 more\./);
});

test('the comparison lines sit in the coverage box, before the empty-result line', () => {
  const c = { workItems: 8, unreadable: [], crosscheck: crosscheck(CASSI, items(keys(8)), { 'Cassi Owens': { ok: true, keys: keys(8) } }) };
  const lines = coverageLines(c);
  assert.equal(lines.at(-2), 'Jira lists 8 work items assigned to or reported by Cassi Owens. The graph returned the same 8 work items.');
  assert.equal(lines.at(-1), 'An empty result is not proof that no records exist.');
  assert.equal(coverageLines({ workItems: 8, unreadable: [] }).length, 4, 'a run stored before this change prints as before');
});
