import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const D = '<reports>';
const rep = JSON.parse(readFileSync(D + '/mutation/mutation.json', 'utf8'));
const eng = Object.entries(rep.files).find(([f]) => f.endsWith('clock/engine.js'))[1];
const ids = JSON.parse(readFileSync(D + '/ids-e3.json', 'utf8'));
const apply = (src, loc, r) => { const lines = src.split('\n'); const off = (l, c) => lines.slice(0, l - 1).reduce((a, s) => a + s.length + 1, 0) + (c - 1); return src.slice(0, off(loc.start.line, loc.start.column)) + r + src.slice(off(loc.end.line, loc.end.column)); };
const out = [];
for (const id of ids) {
  const m = eng.mutants.find(x => x.id === id);
  writeFileSync(D + '/vt3/src/clock/engine.js', apply(eng.source, m.location, m.replacement));
  const t0 = Date.now();
  const r = spawnSync('node', [D + '/probe.mjs'], { cwd: D + '/vt3', timeout: 20000, encoding: 'utf8' });
  const outcome = r.error?.code === 'ETIMEDOUT' || r.signal ? 'loops' : r.status === 0 && /ok/.test(r.stdout) ? 'returns' : 'throws';
  out.push({ id, line: m.location.start.line, mutator: m.mutatorName, replacement: (m.replacement || '').slice(0, 60), outcome, ms: Date.now() - t0 });
}
writeFileSync(D + '/vt3/src/clock/engine.js', eng.source);
writeFileSync(D + '/probe-results.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.reduce((a, x) => (a[x.outcome] = (a[x.outcome] || 0) + 1, a), {})));
