// Engine recheck after the Dec 15 reboot. Each mutant: node --test --test-concurrency=2 --test-timeout=60000 on the
// same glob npm test runs. Exit 0: survived. A test timed out: hang. Any other failure: killed.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
const D = '<reports>';
const rep = JSON.parse(readFileSync(D + '/mutation/mutation.json', 'utf8'));
const TARGET = process.env.TARGET || 'src/clock/engine.js';
const eng = Object.entries(rep.files).find(([f]) => f.endsWith(TARGET))[1];
const ids = new Set(JSON.parse(readFileSync(process.env.IDS || (D + '/ids-engine.json'), 'utf8')));
const baseline = process.argv[2] === 'baseline';
const jobs = baseline ? [0, 1, 2, 3, 4].map(() => null) : eng.mutants.filter(m => ids.has(m.id));
const apply = (src, loc, rep) => { const lines = src.split('\n'); const off = (l, c) => lines.slice(0, l - 1).reduce((a, s) => a + s.length + 1, 0) + (c - 1); return src.slice(0, off(loc.start.line, loc.start.column)) + rep + src.slice(off(loc.end.line, loc.end.column)); };
const run = dir => new Promise(res => { let out = ''; const p = spawn('node', ['--test', '--test-concurrency=2', '--test-timeout=' + (process.env.TT || '60000'), 'test/*.test.js'], { cwd: dir }); p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); const t = setTimeout(() => { p.kill('SIGKILL'); res('stuck'); }, 900000); p.on('exit', code => { clearTimeout(t); res(code === 0 ? 'survived' : /test timed out after/.test(out) ? 'hang' : 'killed'); }); });
const done = baseline ? [] : (() => { try { return readFileSync(D + (process.env.OUTF || '/engine-verify.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } })();
const have = new Set(done.map(x => x.id));
const todo = jobs.filter(m => !m || !have.has(m.id));
let next = 0;
await Promise.all([0, 1, 2, 3, 4].slice(0, Number(process.env.WK || 5)).map(async w => {
  const dir = D + '/vt' + w;
  while (next < todo.length) {
    const m = todo[next++];
    if (m) writeFileSync(dir + '/' + TARGET, apply(eng.source, m.location, m.replacement));
    const t0 = Date.now(); const outcome = await run(dir);
    writeFileSync(dir + '/' + TARGET, eng.source);
    const row = m ? { id: m.id, line: m.location.start.line, mutator: m.mutatorName, replacement: (m.replacement || '').slice(0, 80), stryker: m.status, outcome, secs: Math.round((Date.now() - t0) / 1000) } : { baseline: w, outcome, secs: Math.round((Date.now() - t0) / 1000) };
    appendFileSync(D + (baseline ? '/engine-baseline.jsonl' : (process.env.OUTF || '/engine-verify.jsonl')), JSON.stringify(row) + '\n');
  }
}));
console.log('done');
