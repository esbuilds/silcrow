// Re-runs each Stryker "Timeout" mutant in the given files with the full npm test and a long timeout, to tell a real
// detection (a hang or a failing test) from a slow suite. Usage: node verify-timeouts.mjs <report.json> <repo> <files,...> <workers>
import { readFileSync, writeFileSync, mkdirSync, cpSync, symlinkSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
const [report, repo, filesArg, workersArg = '4'] = process.argv.slice(2);
const files = filesArg.split(',');
const r = JSON.parse(readFileSync(report, 'utf8'));
const jobs = [];
for (const [f, d] of Object.entries(r.files)) {
  const rel = f.replace(/^.*?(src\/)/, '$1');
  if (!files.includes(rel)) continue;
  const only = process.env.VT_IDS ? new Set(JSON.parse(readFileSync(process.env.VT_IDS, 'utf8'))) : null;
  for (const m of d.mutants) if (only ? only.has(m.id) : m.status === 'Timeout') jobs.push({ rel, m, source: d.source });
}
const apply = (src, loc, rep) => {
  const lines = src.split('\n');
  const off = (l, c) => lines.slice(0, l - 1).reduce((a, s) => a + s.length + 1, 0) + (c - 1);
  return src.slice(0, off(loc.start.line, loc.start.column)) + rep + src.slice(off(loc.end.line, loc.end.column));
};
const W = Number(workersArg), base = process.env.VT_BASE || '.mutation-vt/vt';
const dirs = [];
for (let i = 0; i < W; i++) {
  const d = base + i; dirs.push(d);
  if (!existsSync(d)) { mkdirSync(d, { recursive: true }); for (const x of ['src', 'test', 'eval', 'docs', 'package.json', 'README.md', 'manifest.yml', 'LIMITS.md', 'JUDGES.md', 'skills', 'cypher', 'lanes', 'PRIVACY.md', 'NOTES.md', 'LICENSE']) if (existsSync(repo + '/' + x)) cpSync(repo + '/' + x, d + '/' + x, { recursive: true }); symlinkSync(repo + '/node_modules', d + '/node_modules'); }
}
const run = (dir, ms) => new Promise(res => { const p = spawn('npm', ['test'], { cwd: dir, stdio: 'ignore' }); const t = setTimeout(() => { p.kill('SIGKILL'); res('hang'); }, ms); p.on('exit', code => { clearTimeout(t); res(code === 0 ? 'survived' : 'killed'); }); });
const results = [];
let next = 0;
await Promise.all(dirs.map(async dir => {
  while (next < jobs.length) {
    const j = jobs[next++];
    writeFileSync(dir + '/' + j.rel, apply(j.source, j.m.location, j.m.replacement));
    const outcome = await run(dir, Number(process.env.VT_MS || 180000));
    writeFileSync(dir + '/' + j.rel, j.source);
    results.push({ file: j.rel, id: j.m.id, line: j.m.location.start.line, mutator: j.m.mutatorName, replacement: (j.m.replacement || '').slice(0, 80), outcome });
    console.error(results.length + '/' + jobs.length, j.rel, j.m.location.start.line, outcome);
  }
}));
writeFileSync(base + (process.env.VT_OUT || '') + '-results.json', JSON.stringify(results, null, 1));
console.log(JSON.stringify(results.reduce((a, x) => (a[x.file + ' ' + x.outcome] = (a[x.file + ' ' + x.outcome] || 0) + 1, a), {})));
