// Scratch scorer. Usage: node rank.mjs labels|heldout
import { J, CORPUS, candidates, features, itemsPerCustodian, terms, overlap } from './lib.mjs';
const set = process.argv[2] || 'labels';
const labels = J(set === 'labels' ? 'eval/labels.json' : 'eval/heldout.json');
// Kill test: REWRITE=0|1 swaps each requestText for that plain-language rewrite (scope, labels, keyword hits unchanged).
if (process.env.REWRITE !== undefined) {
  const RW = J('eval/rewrites.json').rewrites;
  for (const r of labels) {
    const m = RW.find(x => x.original === r.requestText);
    if (!m) throw new Error('no rewrite for ' + r.id);
    r.requestText = m.rewrites[+process.env.REWRITE];
  }
}
const live = J(`eval/results/2026-11-14-${set}.json`).requests;

function prep(r) {
  const L = live.find(x => x.requestId === r.id);
  const kwHits = L.keyword;
  // live order: graph candidates in the order the app returned them, then keyword-only records
  const sim = candidates(r.scope);
  const cs = L.graph.map(ref => sim.find(c => c.ref === ref));
  for (const k of kwHits) if (!cs.some(c => c.ref === k)) cs.push({ ref: k, title: k.startsWith('other:') ? k.slice(6) : CORPUS.pages.find(p => p.ref === k).title, paths: [], keywordOnly: true });
  const ipc = itemsPerCustodian(r.scope);
  const q = terms(r.requestText);
  for (const c of cs) c.f = c.paths.length ? features(r, c, kwHits, ipc) : { kw: 1, title: overlap(q, terms(c.title)), wi: 0, custodians: 0, paths: 0, workItems: 0, assigned: 0, both: 0, remoteOnly: 0, rarity: 0 };
  if (process.env.NO_TEXT) for (const c of cs) { c.f.title = 0; c.f.wi = 0; }
  // sibling evidence: best direct evidence (keyword hit or title overlap >= 2) on another page that shares a work item
  for (const c of cs) {
    const wis = new Set(c.paths.map(p => p.wi));
    const sibs = cs.filter(o => o !== c && o.paths.some(p => wis.has(p.wi)));
    c.f.sib = sibs.some(o => o.f.kw || o.f.title >= 2) ? 1 : 0;
  }
  return process.env.GRAPH_ONLY ? cs.filter(c => c.paths.length) : cs;
}
const RULES = {
  'unranked (app order today)': f => 0,
  'structure only: custodians, paths': f => f.custodians * 10 + f.paths,
  'page title overlap only': f => f.title,
  'work item summary overlap only': f => f.wi,
  'keyword hit only': f => f.kw,
  'title + work item': f => f.title + f.wi,
  'FROZEN: kw*3 + title + wi + sib': f => f.kw * 3 + f.title + f.wi + f.sib,
  'frozen without title (leak check)': f => f.kw * 3 + f.wi + f.sib,
  'frozen without kw and title (graph text only)': f => f.wi + (f.sib ? 0 : 0),
  'frozen without sib': f => f.kw * 3 + f.title + f.wi,
};
const TIE = (a, b) => b.f.custodians - a.f.custodians || b.f.paths - a.f.paths;
function evalRule(name, s, verbose) {
  let tot = { zero: 0, zeroHits: 0, rand10: 0, p5: 0, p10: 0, hit10: 0, resp: 0, n: 0, last: 0, cand: 0, ap: 0, likely: 0, likelyHits: 0, tailHits: 0 };
  const rows = [];
  for (const r of labels) {
    const cs = prep(r); const R = new Set(r.responsive);
    // pessimistic: among exact ties (score and tie-breakers), non-responsive records come first
    const order = name.startsWith('unranked') ? [...cs] : [...cs].sort((a, b) => s(b.f) - s(a.f) || TIE(a, b) || (R.has(a.ref) - R.has(b.ref)));
    const y = order.map(c => R.has(c.ref) ? 1 : 0);
    const found = y.reduce((a, b) => a + b, 0); tot.ge1 = (tot.ge1 || 0) + order.filter(c => s(c.f) >= 1).length;
    const p5 = y.slice(0, 5).reduce((a, b) => a + b, 0), p10 = y.slice(0, 10).reduce((a, b) => a + b, 0);
    const last = y.lastIndexOf(1) + 1;
    let hits = 0, ap = 0; y.forEach((v, i) => { if (v) { hits++; ap += hits / (i + 1); } });
    const likely = order.filter(c => s(c.f) >= 2), likelyHits = likely.filter(c => R.has(c.ref)).length;
    const zero = order.filter(c => s(c.f) === 0); tot.zero += zero.length; tot.zeroHits += zero.filter(c => R.has(c.ref)).length; tot.rand10 += 10 * found / cs.length;
    rows.push({ id: r.id, cand: cs.length, found, p5, p10, last, ap: ap / found, likely: likely.length, likelyHits, order });
    tot.p5 += p5; tot.p10 += p10; tot.resp += found; tot.n++; tot.last += last; tot.cand += cs.length; tot.ap += ap / found; tot.likely += likely.length; tot.likelyHits += likelyHits;
  }
  console.log(`${name.padEnd(48)} P@5 ${tot.p5}/${tot.n * 5} P@10 ${tot.p10}/${tot.n * 10} recall@10 ${tot.p10}/${tot.resp} MAP ${(tot.ap / tot.n).toFixed(2)} sumLastRank ${tot.last}/${tot.cand} tier(score>=2) ${tot.likelyHits}/${tot.likely} score0 ${tot.zeroHits}/${tot.zero} randomP@10 ${tot.rand10.toFixed(1)} score>=1 ${tot.ge1}`);
  if (verbose) for (const x of rows) {
    console.log(`  ${x.id}: ${x.cand} records, ${x.found} responsive, P@5 ${x.p5}/5, P@10 ${x.p10}/10, last responsive at rank ${x.last}, score>=2 tier ${x.likelyHits}/${x.likely}`);
    console.log('    ' + x.order.slice(0, Math.max(10, x.last)).map((c, i) => `${i + 1}.${new Set(labels.find(l => l.id === x.id).responsive).has(c.ref) ? '*' : ''}${c.ref.slice(0,12)}(${s(c.f)})`).join(' '));
  }
  return { tot, rows };
}
for (const [n, s] of Object.entries(RULES)) evalRule(n, s, n.startsWith('FROZEN') || process.argv[3] === n);
