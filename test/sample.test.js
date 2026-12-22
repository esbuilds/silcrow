import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAMPLE } from '../src/seed/sample.js';
import { rankOrder } from '../src/retrieval/rank.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const labels = load('../eval/labels.json');
const heldout = load('../eval/heldout.json');
const live = load('../eval/results/2026-11-14-labels.json');

const label = labels.find(l => l.id === SAMPLE.labelId);
// Pages the graph reaches for one custodian: linked from a work item they are assigned or reported.
const items = new Set(corpus.workItems.filter(w => w.assignee === SAMPLE.custodian || w.reporter === SAMPLE.custodian).map(w => w.ref));
const graph = new Set(corpus.pages.filter(p => [...p.linksFrom, ...p.remoteLinkFrom].some(w => items.has(w))).map(p => p.ref));
// Keyword hits as recorded live on the second demo site for the same phrase (CQL ranking is not reproducible offline).
const keyword = new Set((live.requests || live).find(r => r.requestId === SAMPLE.labelId).keyword.filter(k => !k.startsWith('other:')));

test('the sample is a labeled request, not a held-out one, with the same scope and phrase', () => {
  assert.ok(label, 'sample must be a labeled request');
  assert.ok(!heldout.some(h => h.id === SAMPLE.labelId));
  assert.deepEqual(label.scope.custodians, [SAMPLE.custodian]);
  assert.equal(label.keywordPhrase, SAMPLE.keywordPhrase);
  assert.equal(label.scope.from, SAMPLE.from);
  assert.equal(label.scope.to, SAMPLE.to);
});

test('the keyword search misses a responsive record the graph finds', () => {
  const missed = label.responsive.filter(r => graph.has(r) && !keyword.has(r));
  assert.ok(missed.length >= 1, `graph-only responsive records: ${missed}`);
  assert.deepEqual(missed, SAMPLE.keywordMisses);
});

test('the judge decides at most 12 records', () => {
  assert.ok(new Set([...graph, ...keyword]).size <= 12);
});

test("the sample text keeps R4's request word for word, so its labels still hold", () => {
  assert.ok(SAMPLE.text.endsWith(label.requestText));
});

test("with the requester's reason added, every responsive record still sorts into the first ten", () => {
  const byRef = new Map(corpus.workItems.map(w => [w.ref, w]));
  const records = corpus.pages.filter(p => graph.has(p.ref) || keyword.has(p.ref)).map(p => ({
    id: p.ref, title: p.title, keyword: keyword.has(p.ref),
    paths: [...p.linksFrom, ...p.remoteLinkFrom].filter(w => items.has(w))
      .map(w => ({ custodian: SAMPLE.custodian, workItemKey: w, workItemSummary: byRef.get(w).summary })),
  }));
  const first10 = rankOrder(SAMPLE.text, records).slice(0, 10);
  assert.deepEqual(label.responsive.filter(r => !first10.includes(r)), []);
});
