// "1 page left out because they were last updated outside the date range" was on the coverage box (Dec 17). Every counted
// line on the coverage box and the declaration has to read right for one and for more than one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverageLines, emailLines } from '../src/ledger/copy.js';
import { foundLine } from '../src/ledger/declaration.js';

const cov = n => ({
  workItems: n, unreadable: [{ workItemKey: 'PWIT-5', count: n }], unresolvedLinks: n, outOfWindow: n, ownPages: n, notSearched: [],
  forms: { kept: n, outOfWindow: n }, archive: { rows: 2 * n, kept: n },
  mail: { archives: n, kept: n, outOfWindow: n, threads: n },
  workItemRecords: { listed: n, rest: n, unreadable: n, outOfWindow: n, requests: n, project: 'REC' },
});

test('a count of one takes the singular in every left-out line of the coverage box', () => {
  const lines = coverageLines(cov(1));
  for (const l of ['1 page left out because it was last updated outside the date range.',
    '1 whiteboard or database left out because it was last updated outside the date range.',
    '1 message left out because it was sent outside the date range.',
    '1 work item left out because it was created after the date range or last updated before it.']) assert.ok(lines.includes(l), l);
  assert.ok(lines.some(l => l.endsWith('1 record found (1 other document there did not match).')));
  // The one other shape of the slip: a sentence that opens with a count of 1 and goes on in the plural.
  for (const l of lines) assert.doesNotMatch(l, /(^|[ (])1 [^.]*\b(they were|they are|were not|are not|documents|pages|messages|records found)\b/, l);
});

test('more than one keeps the plural', () => {
  const lines = coverageLines(cov(2));
  for (const l of ['2 pages left out because they were last updated outside the date range.',
    '2 whiteboards or databases left out because they were last updated outside the date range.',
    '2 work items left out because they were created after the date range or last updated before it.']) assert.ok(lines.includes(l), l);
  assert.equal(emailLines(cov(2).mail).at(-1), '2 messages left out because they were sent outside the date range.');
  assert.ok(lines.some(l => l.endsWith('2 records found (2 other documents there did not match).')));
});

test("the declaration's outcome counts one record as one record", () => {
  const r = n => ({ found: n, foundBy: { graph: n, keyword: 0, file: 0 }, notResponsive: 0, released: n, withheld: [] });
  assert.equal(foundLine(r(1)), '1 record found (graph 1, keyword 0, custodian files 0). 0 not responsive. 1 released. 0 withheld.');
  assert.equal(foundLine(r(3)), '3 records found (graph 3, keyword 0, custodian files 0). 0 not responsive. 3 released. 0 withheld.');
});
