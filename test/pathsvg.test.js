import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAMPLE } from '../src/seed/sample.js';
import { pathSvg, pathSvgUri, pathAlt, markOf, PATH_CAP } from '../src/frontend/pathsvg.js';
import { recordsHeading } from '../src/ledger/copy.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const live = load('../eval/results/2026-11-14-labels.json');

// The sample request's records, built the way test/sample.test.js builds them: graph from the custodian's work
// items in corpus.json, keyword hits as recorded live on the second demo site.
const items = new Set(corpus.workItems.filter(w => w.assignee === SAMPLE.custodian || w.reporter === SAMPLE.custodian).map(w => w.ref));
const byRef = new Map(corpus.workItems.map(w => [w.ref, w]));
const kw = new Set((live.requests || live).find(r => r.requestId === SAMPLE.labelId).keyword.filter(k => !k.startsWith('other:')));
const sample = corpus.pages.map(p => ({
  candidate: {
    title: p.title,
    paths: [...p.linksFrom, ...p.remoteLinkFrom].filter(w => items.has(w))
      .map(w => ({ custodian: SAMPLE.custodian, relation: 'assigned', workItemKey: w, workItemSummary: byRef.get(w).summary, via: 'content_link' })),
  },
  keyword: kw.has(p.ref), relevance: null, disclosure: null,
})).filter(r => r.candidate.paths.length || r.keyword);

const rec = (title, { work = [], keyword = false, relevance = null, disclosure = null } = {}) => ({
  candidate: { title, paths: work.map(([custodian, workItemKey]) => ({ custodian, workItemKey, workItemSummary: `${workItemKey} summary` })) },
  keyword, relevance, disclosure,
});
const count = (s, t) => s.split(t).length - 1;

test('the sample request draws 12 records: 11 reached from Cassi Owens, 1 keyword only', () => {
  assert.equal(recordsHeading(sample), 'Records: 12 (graph 11, keyword 2)');
  const svg = pathSvg(sample, [SAMPLE.custodian]);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.equal(count(svg, '>Cassi Owens</text>'), 1);
  assert.match(svg, />Found by the graph</);
  assert.match(svg, />Keyword search only</);
  assert.equal(count(svg, `stroke="#8590a2"`), 1); // one keyword-only box, not joined
  const used = new Set(sample.flatMap(r => r.candidate.paths.map(p => p.workItemKey)));
  assert.equal(count(svg, '<rect'), 1 + 1 + used.size + 12); // background, custodian, work items, records
  assert.doesNotMatch(svg, /more in the list below/);
  assert.equal(pathAlt(sample), "The request's path: 11 records reached from the custodians' work items, 1 found only by the keyword search.");
});

test('a keyword-only record sits in a labeled row under the graph records, with no line to it', () => {
  const svg = pathSvg([rec('Main Street signal timing study', { keyword: true })], ['Cassi Owens']);
  assert.match(svg, />Keyword search only</);
  assert.match(svg, />Main Street signal timing study</);
  assert.equal(count(svg, '<path'), 0);
  assert.match(svg, />Cassi Owens</); // the scope's custodian still shows
});

test('more than 15 records: the picture stops at 15 and points to the list', () => {
  const many = Array.from({ length: 20 }, (_, i) => rec(`Page ${i}`, { work: [['Cassi Owens', `PWIT-${i % 4}`]] }));
  const svg = pathSvg(many, ['Cassi Owens']);
  assert.equal(PATH_CAP, 15);
  assert.match(svg, />and 5 more in the list below</);
  assert.match(svg, />Page 14</);
  assert.doesNotMatch(svg, />Page 15</);
});

test('a title holding < & " is escaped, and a long one is cut before escaping', () => {
  const svg = pathSvg([rec('A < B & "C"', { work: [['O\'Neil <x>', 'PWIT-1']] }), rec('&'.repeat(40), { keyword: true })], []);
  assert.match(svg, />A &lt; B &amp; &quot;C&quot;</);
  assert.match(svg, />O&#39;Neil &lt;x&gt;</);
  assert.doesNotMatch(svg, /<x>|"C"/);
  assert.match(svg, />(&amp;){29}\.\.\.</); // 32 chars: 29 kept plus "...", no half entity
  assert.ok(pathSvgUri([rec('A < B', { keyword: true })], []).startsWith('data:image/svg+xml;charset=utf-8,%3Csvg'));
});

test('decisions show as words next to the title', () => {
  assert.equal(markOf(rec('a', { relevance: { responsive: false } })), 'not responsive');
  assert.equal(markOf(rec('a', { relevance: { responsive: true }, disclosure: { release: true } })), 'released');
  assert.equal(markOf(rec('a', { relevance: { responsive: true }, disclosure: { release: false } })), 'withheld');
  assert.equal(markOf(rec('a')), '');
  const svg = pathSvg([rec('Field notes', { work: [['Cassi Owens', 'PWIT-1']], relevance: { responsive: true }, disclosure: { release: false } })], []);
  assert.match(svg, />withheld</);
});

test('no records: nothing to draw', () => {
  assert.equal(pathSvg([], ['Cassi Owens']), null);
  assert.equal(pathSvgUri([], []), null);
});
