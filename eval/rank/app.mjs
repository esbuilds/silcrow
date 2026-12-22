// Benchmarks the app's own src/retrieval/rank.js on the seeded corpus: candidates rebuilt from
// corpus.json in the order the live graph search returned them, keyword hits as recorded live.
// Ties keep that order (what the clerk would see), unlike rank.mjs, which counts ties pessimistically.
// Usage: node eval/rank/app.mjs
import { J, CORPUS, candidates } from './lib.mjs';
import { rankRecords } from '../../src/retrieval/rank.js';

const REWRITES = J('eval/rewrites.json').rewrites;

export function benchmark(set, { rewrite, noText } = {}) {
  const labels = J(set === 'labels' ? 'eval/labels.json' : 'eval/heldout.json');
  const live = J(`eval/results/2026-11-14-${set}.json`).requests;
  const out = { responsive: 0, top10: 0, score0: 0 };
  for (const r of labels) {
    const L = live.find(x => x.requestId === r.id);
    const sim = candidates(r.scope);
    const recs = L.graph.map(ref => {
      const c = sim.find(x => x.ref === ref);
      return { id: ref, title: c.title, keyword: L.keyword.includes(ref), paths: c.paths.map(p => ({ custodian: p.custodian, workItemKey: p.wi, workItemSummary: p.summary })) };
    });
    for (const k of L.keyword) if (!L.graph.includes(k))
      recs.push({ id: k, title: k.startsWith('other:') ? k.slice(6) : CORPUS.pages.find(p => p.ref === k).title, keyword: true, paths: [] });
    let text = rewrite === undefined ? r.requestText : REWRITES.find(x => x.original === r.requestText).rewrites[rewrite];
    if (noText) { text = ''; } // floor: no request words at all (keyword hits still count)
    const ranked = rankRecords(text, recs);
    const R = new Set(r.responsive);
    out.responsive += R.size;
    out.top10 += ranked.slice(0, 10).filter(x => R.has(x.id)).length;
    out.score0 += ranked.filter(x => x.score === 0 && R.has(x.id)).length;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = [['Original request text', {}], ['Rewrite A', { rewrite: 0 }], ['Rewrite B', { rewrite: 1 }], ['Request text zeroed (floor)', { noText: true }]];
  console.log('| Request text | Set | Responsive in first 10 | Responsive in score-0 group |\n|---|---|---|---|');
  for (const [name, o] of rows) for (const set of ['labels', 'heldout']) {
    const b = benchmark(set, o);
    console.log(`| ${name} | ${set === 'labels' ? 'labeled (6)' : 'held-out (2)'} | ${b.top10} of ${b.responsive} | ${b.score0} of ${b.responsive} |`);
  }
}
