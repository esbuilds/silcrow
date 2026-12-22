import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runRestChain, graphCalls, linkedPageId } from '../eval/rest/chain.mjs';
import { restWorld, modelGraphCalls } from '../eval/rest/world.mjs';
import { buildModeled } from '../eval/rest/model.mjs';
import { score, table } from '../eval/score.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const labels = load('../eval/labels.json');
const heldout = load('../eval/heldout.json');
const recorded = [...load('../eval/results/2026-11-14-labels.json').requests, ...load('../eval/results/2026-11-14-heldout.json').requests];

const deps = (w, extra = {}) => ({ searchJql: w.searchJql, remoteLinks: w.remoteLinks, getPages: w.getPages, now: Date.now, concurrency: 5, ...extra });
async function runLabel(label, opts, extra) {
  const w = restWorld(corpus, opts);
  const r = await runRestChain(w.scopeOf(label), deps(w, extra));
  return { w, r, refs: r.candidates.map(c => w.refOf[c.pageId]) };
}
const sum = (rows, f) => rows.reduce((n, x) => n + f(x), 0);

test('REST chain reaches the same pages as the recorded graph run for R1 to R6 and H1, H2', async () => {
  for (const label of [...labels, ...heldout]) {
    const { refs, r } = await runLabel(label);
    const rec = recorded.find(x => x.requestId === label.id);
    assert.deepEqual([...refs].sort(), [...rec.graph].sort(), label.id);
    assert.equal(r.run.coverage.workItems, rec.workItems, `${label.id} work items`);
    assert.deepEqual(r.run.coverage.notSearched, []);
  }
});

test('modeled REST totals: 23 of 25 with 151 found on the labeled set, 6 of 7 with 34 found held out', async () => {
  const total = async set => {
    const results = [];
    for (const label of set) results.push({ requestId: label.id, graph: [], keyword: [], rest: (await runLabel(label)).refs });
    const rows = score(set, results).filter(x => x.method === 'rest');
    return { hits: sum(rows, x => x.hits), responsive: sum(rows, x => x.responsive), found: sum(rows, x => x.found), misses: rows.flatMap(x => x.misses) };
  };
  assert.deepEqual(await total(labels), { hits: 23, responsive: 25, found: 151, misses: ['P102', 'P405'] });
  assert.deepEqual(await total(heldout), { hits: 6, responsive: 7, found: 34, misses: ['P705'] });
});

test('call counts: R1 is 70 REST calls', async () => {
  const { r, w } = await runLabel(labels[0]);
  assert.deepEqual(r.run.calls, { jql: 2, remotelink: 34, pages: 34, total: 70 });
  assert.equal(w.calls.length, 70);
  assert.equal(modelGraphCalls(corpus, labels[0].scope.custodians), 15);
});

test('call counts: 301 REST against 70 modeled graph calls on the labeled set, 62 against 18 held out', async () => {
  const count = async set => {
    let restCalls = 0, graph = 0;
    for (const label of set) {
      restCalls += (await runLabel(label)).r.run.calls.total;
      graph += modelGraphCalls(corpus, label.scope.custodians);
    }
    return { rest: restCalls, graph };
  };
  assert.deepEqual(await count(labels), { rest: 301, graph: 70 });
  assert.deepEqual(await count(heldout), { rest: 62, graph: 18 });
});

test('call counts with a bulk page fetch (250 ids per call): 156 on the labeled set', async () => {
  let n = 0;
  for (const label of labels) {
    const { r, refs } = await runLabel(label, {}, { pageBatch: 250 });
    assert.equal(r.run.calls.pages, 1);
    assert.equal(refs.length, recorded.find(x => x.requestId === label.id).graph.length);
    n += r.run.calls.total;
  }
  assert.equal(n, 156);
});

test('a page that does not fetch is counted by work item key and never named', async () => {
  const p105 = corpus.pages.find(p => p.ref === 'P105');
  for (const pageBatch of [1, 250]) {
    const { r, w, refs } = await runLabel(labels[0], { unreadable: ['P105'] }, { pageBatch });
    assert.ok(!refs.includes('P105'));
    assert.equal(refs.length, 33);
    assert.deepEqual(r.run.coverage.unreadable, [{ workItemKey: w.keyOf[p105.remoteLinkFrom[0]], count: 1 }]);
    const out = JSON.stringify(r);
    assert.ok(!out.includes(p105.title), 'title leaked');
    assert.ok(!out.includes(w.urlOf.P105), 'url leaked');
    assert.ok(!out.includes(`"${w.idOf.P105}"`), 'page id leaked');
  }
});

test('every path is a remote link from a work item the custodian is assigned or reported', async () => {
  const { r, w } = await runLabel(labels[3]); // R4, Cassi Owens
  const p402 = r.candidates.find(c => w.refOf[c.pageId] === 'P402');
  assert.equal(p402.title, 'Corridor retiming field notes');
  assert.deepEqual(p402.paths, [
    { custodian: 'Cassi Owens', relation: 'assigned', workItemKey: w.keyOf.W11, workItemSummary: 'Retime signals on the Main corridor', via: 'remote_link' },
    { custodian: 'Cassi Owens', relation: 'reported', workItemKey: w.keyOf.W11, workItemSummary: 'Retime signals on the Main corridor', via: 'remote_link' },
  ]);
});

test('without the automatic "mentioned in" links the chain finds only explicit remote links', async () => {
  let found = [];
  for (const label of labels) found.push(...(await runLabel(label, { autoMentionedIn: false })).refs);
  assert.deepEqual([...new Set(found)].sort(), ['P105', 'P504', 'P603']);
  const { r } = await runLabel(labels[0]);
  assert.equal(r.run.links.explicit, 2); // P105 and P603
  assert.ok(r.run.links.mentionedIn > 30);
});

test('JQL pagination follows nextPageToken', async () => {
  const { r, w, refs } = await runLabel(labels[0], { jqlPageSize: 10 });
  assert.equal(r.run.calls.jql, 4); // Alana Grant's 29 items in 3 pages, Mitch Davis's 10 in 1
  assert.equal(w.calls.filter(c => c.kind === 'jql' && c.nextPageToken).length, 2);
  assert.equal(refs.length, 34);
});

test('a failed remote-link call is reported as not searched and the rest of the run finishes', async () => {
  const w0 = restWorld(corpus);
  const { r, refs } = await runLabel(labels[3], { failRemoteLinks: [w0.keyOf.W11] });
  assert.deepEqual(r.run.coverage.notSearched, [{ query: 'remotelink', workItemKey: w0.keyOf.W11, errors: ['HTTP 429'] }]);
  assert.ok(!refs.includes('P402'));
  assert.ok(refs.includes('P403')); // linked from W12
});

test('a failed JQL call or page fetch is reported as not searched, not as unreadable', async () => {
  const w = restWorld(corpus);
  const scope = w.scopeOf(labels[3]);
  const jqlDown = await runRestChain(scope, deps(w, { searchJql: async () => ({ ok: false, status: 500 }) }));
  assert.deepEqual(jqlDown.run.coverage.notSearched, [{ query: 'jql', custodian: 'Cassi Owens', errors: ['HTTP 500'] }]);
  assert.equal(jqlDown.candidates.length, 0);
  const pagesDown = await runRestChain(scope, deps(w, { getPages: async () => { throw new Error('socket'); } }));
  assert.equal(pagesDown.candidates.length, 0);
  assert.deepEqual(pagesDown.run.coverage.unreadable, []);
  assert.equal(pagesDown.run.coverage.notSearched.length, 11);
  assert.deepEqual(pagesDown.run.coverage.notSearched[0], { query: 'pages', count: 1, errors: ['no response'] });
});

test('pages last updated outside the date range are dropped and counted', async () => {
  const { r, refs } = await runLabel(labels[3], { updated: { P402: '2026-08-31T23:00:00Z' } });
  assert.ok(!refs.includes('P402'));
  assert.equal(refs.length, 10);
  assert.equal(r.run.coverage.outOfWindow, 1);
});

test('no more than d.concurrency calls in flight', async () => {
  const { w } = await runLabel(labels[0], { delayMs: 2 }, { concurrency: 3 });
  assert.ok(w.max() <= 3, `max in flight ${w.max()}`);
  assert.ok(w.max() > 1, 'ran sequentially');
});

test('linkedPageId reads the page id from the URL, then from the globalId, else null', () => {
  assert.equal(linkedPageId({ object: { url: 'https://x/wiki/spaces/S/pages/123/Title' } }), '123');
  assert.equal(linkedPageId({ object: { url: 'https://x/wiki/pages/viewpage.action?pageId=456' } }), '456');
  assert.equal(linkedPageId({ object: { url: 'https://x/wiki/x/AbCd' }, globalId: 'appId=abc&pageId=789' }), '789');
  assert.equal(linkedPageId({ object: { url: 'https://example.com/doc' } }), null);
});

test('a link that is not a Confluence page is counted as unresolved', async () => {
  const w = restWorld(corpus);
  const remoteLinks = async key => {
    const r = await w.remoteLinks(key);
    return { ...r, json: [...r.json, { object: { url: 'https://example.com/doc', title: 'Elsewhere' } }] };
  };
  const r = await runRestChain(w.scopeOf(labels[3]), deps(w, { remoteLinks }));
  assert.equal(r.run.coverage.unresolvedLinks, 8);
  assert.equal(r.candidates.length, 11);
});

test('graphCalls counts one call per page of every query, at least one, plus one per hydration', () => {
  const queries = [
    { opName: 'atlassianUserAssignedJiraWorkItems', pages: 2 },
    { opName: 'assignedToLinkingPages', pages: 1 },
    { opName: 'reportedToRemoteLinks', pages: 0, errors: ['GRAPH_DOWN'] },
    { opName: 'pageByAri', params: { pages: 3 }, rows: 3 },
  ];
  assert.equal(graphCalls(queries), 7);
});

test('the committed modeled files are what the model produces, and are labeled as modeled', async () => {
  for (const set of ['labels', 'heldout']) {
    const file = load(`../eval/rest/modeled-${set}.json`);
    assert.deepEqual(file, JSON.parse(JSON.stringify(await buildModeled(set))));
    assert.match(file.note, /modeled from the corpus/);
  }
});

test('score.js prints a rest total of 23 of 25 and 151 found for the modeled labeled file', () => {
  const t = table(score(labels, load('../eval/rest/modeled-labels.json').requests));
  assert.match(t, /\| all \| rest \| 23 of 25 \| 23 of 151 \| P102, P405 \|/);
  assert.match(t, /\| all \| graph \| 23 of 25 \| 23 of 151 \|/);
});
