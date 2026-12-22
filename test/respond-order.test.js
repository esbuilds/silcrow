import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capAt } from '../src/forge.js';

// respond in src/index.js imports Forge, so it cannot run here. This guards its order instead:
// checks that can fail without side effects (the log space) come before the first upload.
test('respond finds the log space before it uploads anything', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('respond'");
  const body = src.slice(start, src.indexOf('resolver.define(', start + 1));
  const at = s => { const i = body.indexOf(s); assert.notEqual(i, -1, `${s} missing from respond`); return i; };
  assert.ok(at('No space for the production log') < at('uploadReleased('));
  assert.ok(at('uploadReleased(') < at('/wiki/api/v2/pages') && at('/wiki/api/v2/pages') < at('const letter = renderLetter('), 'B order: upload, log page, letter');
  assert.match(body, /uploadReleased\(ledger, today, files => stopOnPhrases\(ledger, files, renderLetter\(ledger, opts\)\)\)/, 'the letter rendered before the upload is only read for redacted phrases');
  // Step timings go to the log as each step ends, so a send stopped at 25 s shows its last finished step.
  const steps = ['uploaded', 'log page', 'declaration', 'letter', 'attached', 'resolved', 'recorded'].map(s => at(`mark('${s}')`));
  assert.deepEqual(steps, [...steps].sort((x, y) => x - y));
  assert.ok(at('statusLinkFor(') < at("mark('log page')"), 'the status link is made alongside the log page');
});

test('capAt: a call past the cap settles with its fallback and says so once; a quick one is untouched', async () => {
  let caps = 0;
  assert.equal(await capAt(new Promise(() => {}), 20, null, () => caps++), null);
  assert.deepEqual(await capAt(new Promise(() => {}), 20, { ok: false }, () => caps++), { ok: false });
  assert.equal(caps, 2);
  assert.equal(await capAt(Promise.resolve('https://status?token=t'), 50, null, () => caps++), 'https://status?token=t');
  assert.deepEqual(await capAt(Promise.resolve({ ok: true, json: { version: { number: 1 } } }), 50, { ok: false }, () => caps++), { ok: true, json: { version: { number: 1 } } });
  await new Promise(r => setTimeout(r, 80)); // the cleared timers never fire later
  assert.equal(caps, 2);
});

test('respond caps the status link and the log page read-back, each with its existing fallback, and logs the cap', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('respond'");
  const body = src.slice(start, src.indexOf('resolver.define(', start + 1));
  assert.match(body, /capAt\(statusLinkFor\(issueKey\)\.catch\(\(\) => null\), STEP_CAP_MS, null, \(\) => mark\('capped: status link'\)\)/);
  assert.match(body, /capAt\(rest\('confluence', 'GET', route`\/wiki\/api\/v2\/pages\/\$\{page\.json\.id\}\?body-format=storage`\), STEP_CAP_MS, \{ ok: false \}, \(\) => mark\('capped: read-back'\)\)/);
  assert.match(body, /const STEP_CAP_MS = 3000;/);
  // The fallbacks: a letter without the status line, and a record without the read-back hash.
  assert.match(body, /const backBody = back\.ok \? back\.json\.body\?\.storage\?\.value : null;/);
  assert.match(body, /logPageSha256: typeof backBody === 'string' \? sha256\(backBody\) : null/);
});

// REC-61 on development 15.57.0: a keyword-only request has no graph run and no blind-spot record, so a hand-written
// "b?.runAt === runs.at(-1)?.at" was undefined === undefined and the log page read b.spaces of nothing. The send reads
// the record through blindFor, which needs a run time on both sides.
test('respond reads the blind-spot record through blindFor, so a keyword-only send has none', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('respond'");
  const body = src.slice(start, src.indexOf('resolver.define(', start + 1));
  assert.ok(body.includes('blindSpot: await blindFor(issueKey, ledger)'));
  assert.match(src, /const blindFor = .*b\?\.runAt && b\.runAt === /);
  assert.doesNotMatch(src, /b\?\.runAt === /, 'no unguarded comparison left');
});
