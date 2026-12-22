// Writes the modeled REST rows: the REST chain (chain.mjs) run against a fake REST world built from
// the corpus (world.mjs).
// Usage: node eval/rest/model.mjs   (rewrites eval/rest/modeled-labels.json and modeled-heldout.json)
// Score with: node eval/score.js eval/rest/modeled-labels.json
//             node eval/score.js eval/rest/modeled-heldout.json eval/heldout.json
// The graph and keyword lists are copied from the recorded live run of 2026-11-14 so the table shows
// every method side by side. Nothing here was measured on a site. test/rest-chain.test.js checks
// that the committed files are what this model produces.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runRestChain } from './chain.mjs';
import { restWorld, modelGraphCalls } from './world.mjs';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const FILES = { labels: ['../labels.json', '../results/2026-11-14-labels.json'], heldout: ['../heldout.json', '../results/2026-11-14-heldout.json'] };

export async function buildModeled(set) {
  const corpus = load('../../src/seed/corpus.json');
  const labels = load(FILES[set][0]), recorded = load(FILES[set][1]).requests;
  const requests = [];
  for (const label of labels) {
    const w = restWorld(corpus);
    const r = await runRestChain(w.scopeOf(label), { ...w, now: () => 0, concurrency: 1 });
    const rec = recorded.find(x => x.requestId === label.id);
    requests.push({
      requestId: label.id, workItems: r.run.coverage.workItems,
      graph: rec.graph, keyword: rec.keyword,
      rest: r.candidates.map(c => w.refOf[c.pageId]),
      restCalls: r.run.calls,
      graphCalls: modelGraphCalls(corpus, label.scope.custodians),
    });
  }
  const sum = f => requests.reduce((n, r) => n + f(r), 0);
  return {
    set,
    note: 'The rest lists and both call counts are modeled from the corpus, not measured on a site. The graph and keyword lists are the recorded live run of 2026-11-14. The model assumes the Jira remote-link endpoint returns the automatic "mentioned in" links, and counts one page fetch per page.',
    calls: { rest: sum(r => r.restCalls.total), graph: sum(r => r.graphCalls) },
    requests,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const set of Object.keys(FILES)) {
    writeFileSync(new URL(`./modeled-${set}.json`, import.meta.url), `${JSON.stringify(await buildModeled(set), null, 2)}\n`);
  }
}
