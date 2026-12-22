import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isSeededSample, keyTitles, answerKey } from '../src/ledger/answerkey.js';

const labels = JSON.parse(readFileSync(new URL('../eval/labels.json', import.meta.url), 'utf8'));
const corpus = JSON.parse(readFileSync(new URL('../src/seed/corpus.json', import.meta.url), 'utf8'));
const TITLES = ['Main Street signal timing plan', 'Corridor retiming field notes', 'Complaint reply draft, 5th and Main', 'Main Street signal timing study'];

// Four keyed pages as the R4 search finds them: 3 by the graph (P401 to P403), 2 by keyword (P401, P405).
const rec = (title, { paths = 0, keyword = false, stillFound = true } = {}) =>
  ({ candidate: { title, paths: Array(paths).fill({}) }, keyword, relevance: null, stillFound });
const RECORDS = {
  a: rec('Main Street signal timing plan', { paths: 1, keyword: true }),
  b: rec('Corridor retiming field notes', { paths: 1 }),
  c: rec('Complaint reply draft, 5th and Main', { paths: 1 }),
  d: rec('Main Street signal timing study', { keyword: true }),
  e: rec('Controller firmware release notes 4.2', { paths: 1 }),
};

test('the key is R4 responsive refs P401, P402, P403 and P405, matched to corpus titles', () => {
  assert.deepEqual(keyTitles(labels, corpus), TITLES);
  assert.deepEqual(keyTitles(labels, corpus, 'R9'), []);
});

test('the answer key line fills in from the search results and says nothing is searched before one', () => {
  const none = answerKey({ records: {}, titles: TITLES, ran: { graph: false, keyword: false } });
  assert.equal(none.line, 'Answer key for this seeded request: 4 records answer it. Nothing is searched yet. We wrote the key.');
  assert.deepEqual(none.keyed, []);

  const both = answerKey({ records: RECORDS, titles: TITLES, ran: { graph: true, keyword: true } });
  assert.equal(both.line, 'Answer key for this seeded request: 4 records answer it. Graph found 3 of 4, keyword 2 of 4, either search 4 of 4. We wrote the key.');
  assert.deepEqual(both.keyed, ['a', 'b', 'c', 'd']);

  const graphOnly = answerKey({ records: RECORDS, titles: TITLES, ran: { graph: true, keyword: false } });
  assert.equal(graphOnly.line, 'Answer key for this seeded request: 4 records answer it. Graph found 3 of 4. We wrote the key.');

  // Pages Confluence hasn't indexed can't be found by keyword, so the line gives the reason and no keyword number.
  const line = (index, ran = { graph: true, keyword: true }) => answerKey({ records: RECORDS, titles: TITLES, ran, index }).line;
  assert.equal(line('none'), "Answer key for this seeded request: 4 records answer it. Graph found 3 of 4. No keyword number yet, because Confluence hasn't indexed the new pages. We wrote the key.");
  assert.match(line('some'), /Graph found 3 of 4\. No keyword number yet, because Confluence has indexed only some of the new pages\./);
  for (const s of ['unchecked', 'old']) assert.match(line(s), /Graph found 3 of 4\. No keyword number, because Silcrow doesn't know whether Confluence had indexed the new pages\./);
  for (const s of ['none', 'some', 'unchecked', 'old']) assert.doesNotMatch(line(s), /keyword \d|either search/);
  assert.match(line('none', { graph: false, keyword: true }), /answer it\. No keyword number yet/);
  assert.equal(line('none', { graph: true, keyword: false }), graphOnly.line);
  assert.equal(line(null), both.line);
});

test('a record the graph no longer returns does not count as a graph find', () => {
  const records = { ...RECORDS, b: rec('Corridor retiming field notes', { paths: 1, stillFound: false }) };
  const r = answerKey({ records, titles: TITLES, ran: { graph: true, keyword: true } });
  assert.equal(r.line, 'Answer key for this seeded request: 4 records answer it. Graph found 2 of 4, keyword 2 of 4, either search 3 of 4. We wrote the key.');
});

test('only seeded sample requests get a key', () => {
  const seed = { sampleRequestKey: 'REC-1', moreSamples: ['REC-2'] };
  assert.equal(isSeededSample(seed, 'REC-1'), true);
  assert.equal(isSeededSample(seed, 'REC-2'), true);
  assert.equal(isSeededSample(seed, 'REC-3'), false);
  assert.equal(isSeededSample(null, 'REC-1'), false);
});
