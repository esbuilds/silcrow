// Builds the split review against the stub bridge into test/review/harness/ (gitignored). Needs
// npm --prefix static/review ci first.
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname, app = here + '../../static/review/';
const { build } = createRequire(app + 'package.json')('esbuild');
mkdirSync(here + 'harness', { recursive: true });
await build({
  entryPoints: [app + 'src/main.jsx'], bundle: true, format: 'iife', target: 'es2020', jsx: 'automatic',
  outfile: here + 'harness/main.js', alias: { '@forge/bridge': here + 'bridge-stub.js' },
  nodePaths: [app + 'node_modules'], define: { 'process.env.NODE_ENV': '"production"' },
});
copyFileSync(app + 'src/review.css', here + 'harness/review.css');
copyFileSync(here + 'harness.css', here + 'harness/harness.css');
copyFileSync(here + 'host.html', here + 'harness/host.html');
writeFileSync(here + 'harness/index.html', readFileSync(app + 'src/index.html', 'utf8').replace('<link rel="stylesheet" href="./review.css">', '<link rel="stylesheet" href="./review.css"><link rel="stylesheet" href="./harness.css">'));
