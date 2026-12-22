// Scores the drafts eval (eval/drafts-PROTOCOL.md) against the frozen key: the relevance labels (eval/labels.json,
// eval/heldout.json) and the withhold key (eval/withhold-labels.json). Pure, plus a CLI:
//   node eval/drafts/score.mjs eval/results/2026-12-03-drafts.json
// rows come from the draftBenchmark resolver (src/index.js): one per record the searches found, with requestId.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { costUsd } from '../../src/drafts/bench.js';

export { costUsd };

const decision = r => (r.dropped ? 'dropped' : !r.responsive ? 'not responsive' : r.release ? 'release' : `withhold ${r.exemptionId}`);
const keyed = k => (k.release ? 'release' : `withhold ${k.exemptionId}`);

// relevance: every record found, a dropped draft counting as a miss. withhold: the labeled-responsive records found;
// a draft agrees only if it says responsive and matches release, or withhold with the same exemption. withheld is
// the same count on the records the key withholds.
export function score(rows, labels, withholdLabels) {
  const responsive = new Map(labels.map(l => [l.id, new Set(l.responsive)]));
  const key = new Map(withholdLabels.map(w => [w.ref, w]));
  const isKeyed = r => !!responsive.get(r.requestId)?.has(r.ref);
  const relevance = { agree: 0, total: rows.length, misses: [] };
  const withhold = { agree: 0, total: 0, misses: [], withheld: { agree: 0, total: 0 } };
  const bucket = { size: 0, responsiveInside: [] };
  const dropped = { count: 0, reasons: {} };
  const tokens = { input: 0, output: 0 };
  for (const r of rows) {
    const k = isKeyed(r);
    if (!r.dropped && r.responsive === k) relevance.agree++;
    else relevance.misses.push({ requestId: r.requestId, ref: r.ref, title: r.title, drafted: r.dropped ? 'dropped' : r.responsive ? 'responsive' : 'not responsive', key: k ? 'responsive' : 'not responsive' });
    if (k) {
      const w = key.get(r.ref);
      if (!w) throw new Error(`${r.ref} is labeled responsive but has no row in the withhold key`);
      const ok = decision(r) === keyed(w);
      withhold.total++;
      if (ok) withhold.agree++;
      else withhold.misses.push({ requestId: r.requestId, ref: r.ref, title: r.title, drafted: decision(r), key: keyed(w) });
      if (!w.release) { withhold.withheld.total++; if (ok) withhold.withheld.agree++; }
    }
    if (r.bucket) { bucket.size++; if (k) bucket.responsiveInside.push(r.ref); }
    if (r.dropped) { dropped.count++; dropped.reasons[r.dropped] = (dropped.reasons[r.dropped] || 0) + 1; }
    tokens.input += r.inputTokens || 0;
    tokens.output += r.outputTokens || 0;
  }
  return { relevance, withhold, bucket, dropped, tokens };
}

// The results file: { configs: [{ cls, model, withPath, set, pricing, rows }] }.
function main(file) {
  const read = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
  const labels = [...read('labels.json'), ...read('heldout.json')];
  const key = read('withhold-labels.json');
  const results = JSON.parse(readFileSync(file, 'utf8'));
  let spent = 0;
  for (const c of results.configs) {
    const s = score(c.rows, labels, key);
    const usd = c.pricing ? costUsd(s.tokens, c.pricing) : null;
    spent += usd || 0;
    console.log(`\n${c.cls} (${c.model}), ${c.withPath ? 'with' : 'without'} path, ${c.set}${c.partial ? ' (PARTIAL)' : ''}`);
    console.log(`  relevance ${s.relevance.agree}/${s.relevance.total}; withhold ${s.withhold.agree}/${s.withhold.total} (key withholds ${s.withhold.withheld.total} of these, ${s.withhold.withheld.agree} matched); bucket ${s.bucket.size}, labeled responsive inside: ${s.bucket.responsiveInside.join(', ') || 'none'}; dropped ${s.dropped.count}`);
    console.log(`  tokens in ${s.tokens.input}, out ${s.tokens.output}${usd === null ? '' : `, $${usd.toFixed(4)}`}`);
    for (const m of s.relevance.misses) console.log(`  relevance miss ${m.requestId} ${m.ref} "${m.title}": drafted ${m.drafted}, key ${m.key}`);
    for (const m of s.withhold.misses) console.log(`  withhold miss ${m.requestId} ${m.ref} "${m.title}": drafted ${m.drafted}, key ${m.key}`);
    for (const [why, n] of Object.entries(s.dropped.reasons)) console.log(`  dropped ${n}: ${why}`);
  }
  console.log(`\ntotal $${spent.toFixed(4)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
