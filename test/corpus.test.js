import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const labels = load('../eval/labels.json');
const heldout = load('../eval/heldout.json');
const pageRefs = new Set(corpus.pages.map(p => p.ref));
const itemRefs = new Set(corpus.workItems.map(w => w.ref));

test('every label ref exists in the corpus', () => {
  for (const l of [...labels, ...heldout]) for (const r of l.responsive) assert.ok(pageRefs.has(r), `${l.id}: ${r}`);
});

test('every scope custodian is in corpus.custodians', () => {
  for (const l of [...labels, ...heldout]) for (const c of l.scope.custodians) assert.ok(corpus.custodians.includes(c), `${l.id}: ${c}`);
});

test('heldout ids do not overlap labels', () => {
  const ids = new Set(labels.map(l => l.id));
  for (const h of heldout) assert.ok(!ids.has(h.id), h.id);
});

test('at least one custodian has more than 25 assigned items', () => {
  const counts = {};
  for (const w of corpus.workItems) counts[w.assignee] = (counts[w.assignee] || 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) > 25, JSON.stringify(counts));
});

test('every page link points at a real work item', () => {
  for (const p of corpus.pages) for (const w of [...p.linksFrom, ...p.remoteLinkFrom]) assert.ok(itemRefs.has(w), `${p.ref}: ${w}`);
});

test('refs are unique', () => {
  assert.equal(pageRefs.size, corpus.pages.length);
  assert.equal(itemRefs.size, corpus.workItems.length);
});

test('6 labeled and 2 held-out requests', () => {
  assert.equal(labels.length, 6);
  assert.equal(heldout.length, 2);
});

test('no new page text contains a keyword phrase (guards the published keyword benchmark)', () => {
  const already = ['P101', 'P102', 'P201', 'P301', 'P401', 'P405', 'P501', 'P601', 'P701', 'P705', 'P801'];
  const phrases = [...labels, ...heldout].map(l => l.keywordPhrase.toLowerCase());
  const hits = corpus.pages.filter(p => phrases.some(k => `${p.title} ${p.body}`.toLowerCase().includes(k))).map(p => p.ref);
  assert.deepEqual(hits.sort(), already.sort());
});
