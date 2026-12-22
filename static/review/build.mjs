// Builds dist/ for the Frame resource: index.html, one script, one stylesheet, relative paths, no CDN.
// npm --prefix static/review ci && npm --prefix static/review run build
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';

const here = new URL('.', import.meta.url).pathname;
rmSync(here + 'dist', { recursive: true, force: true });
mkdirSync(here + 'dist');
await build({
  entryPoints: [here + 'src/main.jsx'],
  bundle: true, minify: true, format: 'iife', target: 'es2020', jsx: 'automatic',
  outfile: here + 'dist/main.js', legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
});
copyFileSync(here + 'src/index.html', here + 'dist/index.html');
copyFileSync(here + 'src/review.css', here + 'dist/review.css');
