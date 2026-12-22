import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitByWords } from '../src/retrieval/split.js';
import { sharesWordsLine, otherRecordsLine } from '../src/ledger/copy.js';
import { SAMPLE } from '../src/seed/sample.js';

const rec = (id, title, { summaries = [], keyword = false } = {}) => ({
  id, title, keyword, paths: summaries.map(s => ({ workItemSummary: s })),
});
const ids = list => list.map(r => r.id);

test('the sample request keeps all four of its responsive records in the first group', () => {
  // R4's responsive pages from src/seed/corpus.json, with the titles and linked work item summaries they carry there.
  const records = [
    rec('P401', 'Main Street signal timing plan', { summaries: ['Retime signals on the Main corridor'] }),
    rec('P402', 'Corridor retiming field notes', { summaries: ['Retime signals on the Main corridor'] }),
    rec('P403', 'Complaint reply draft, 5th and Main', { summaries: ['Citizen complaint: long red at 5th and Main'] }),
    rec('P405', 'Main Street signal timing study', { keyword: true }),
    rec('P404', 'Controller firmware release notes 4.2', { summaries: ['Signal controller firmware update'] }),
  ];
  const { shares, rest } = splitByWords(SAMPLE.text, SAMPLE.keywordPhrase, records);
  assert.deepEqual(ids(shares), ['P401', 'P402', 'P403', 'P405', 'P404']);
  assert.deepEqual(rest, []);
});

test('a dog license request has no record in the first group when the records are about other work', () => {
  const records = [
    rec('a', 'Badge printer vendor notes', { summaries: ['Replace failing badge readers at the Annex'] }),
    rec('b', 'Printer jam log', { summaries: ['Printer jam, second floor east'] }),
    rec('c', 'Plow route map', { summaries: ['Public map of plow locations'] }),
  ];
  const { shares, rest } = splitByWords('Dog license renewals for 2026', 'dog license', records);
  assert.deepEqual(shares, []);
  assert.deepEqual(ids(rest), ['a', 'b', 'c']);
});

test('stemming matches signal with signals in either direction', () => {
  const records = [rec('s', 'Signals retiming')];
  assert.deepEqual(ids(splitByWords('signal timing', '', records).shares), ['s']);
  assert.deepEqual(ids(splitByWords('', 'signals', [rec('t', 'Signal controller')]).shares), ['t']);
});

test('stopwords and short words never put a record in the first group', () => {
  // "records", "about", "the", "city" and "all" are dropped by terms(), so a title with only those is not a share.
  const { shares, rest } = splitByWords('All records about the city', '', [rec('x', 'Records of the city council')]);
  assert.deepEqual(shares, []);
  assert.deepEqual(ids(rest), ['x']);
});

test('an empty request text still groups by the keyword phrase', () => {
  const records = [rec('p', 'Main Street signal timing plan'), rec('q', 'Lunch rotation')];
  const { shares, rest } = splitByWords('', 'Main Street signal timing', records);
  assert.deepEqual(ids(shares), ['p']);
  assert.deepEqual(ids(rest), ['q']);
});

test('a keyword hit alone puts a record in the first group', () => {
  const { shares } = splitByWords('dog license', '', [rec('k', 'FAQ', { keyword: true })]);
  assert.deepEqual(ids(shares), ['k']);
});

test('each group keeps the order the records came in, and the objects come back unchanged', () => {
  const a = rec('a', 'Lunch rotation'), b = rec('b', 'Permit portal timeline'), c = rec('c', 'Parking map'), d = rec('d', 'Permit fees');
  const { shares, rest } = splitByWords('permit portal', '', [a, b, c, d]);
  assert.equal(shares[0], b);
  assert.deepEqual(ids(shares), ['b', 'd']);
  assert.deepEqual(ids(rest), ['a', 'c']);
});

test('zero records and one record both split cleanly', () => {
  assert.deepEqual(splitByWords('x', 'y', []), { shares: [], rest: [] });
  assert.deepEqual(ids(splitByWords('permit', '', [rec('one', 'Permit')]).shares), ['one']);
});

test('the group line names the custodians and says each record still needs a decision', () => {
  assert.equal(otherRecordsLine(['Kevin Campbell'], 5),
    "Other records on Kevin Campbell's work items (5). None shares a word with the request. Each still needs your decision.");
  assert.equal(otherRecordsLine(['Alana Grant', 'Ryan Lee'], 2),
    'Other records on the work items of Alana Grant and Ryan Lee (2). None shares a word with the request. Each still needs your decision.');
  assert.equal(sharesWordsLine(3, 8), '3 of 8 share words with the request.');
});
