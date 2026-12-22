// docs/verify.html in a real browser against docs/hash-vectors.json, for the verify job: the vector letter with its two
// files should match, and with one byte of one file changed the page should name that file. Any network request
// other than the page itself fails. node eval/verify-page/ci.mjs [chromium|firefox|webkit ...]
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as pw from 'playwright';

const V = JSON.parse(readFileSync(new URL('../../docs/hash-vectors.json', import.meta.url)));
const PAGE = new URL('../../docs/verify.html', import.meta.url).href;
const letter = V.letters[0].text;
// The two files the vector letter names, rebuilt from the file vectors whose hashes it carries.
const named = V.letters[0].parsed.files.map(f => ({ name: f.name, utf8: V.files.find(v => v.letterShows === f.prefix).utf8 }));
const dir = mkdtempSync(join(tmpdir(), 'verify-ci-'));
const good = named.map(f => { const p = join(dir, f.name); writeFileSync(p, f.utf8); return p; });
// The same files with one byte of the first one flipped, in a folder of their own so the names stay the same.
const badDir = mkdtempSync(join(tmpdir(), 'verify-ci-bad-'));
const bad = named.map((f, i) => { const b = Buffer.from(f.utf8); if (i === 0) b[b.length - 2] ^= 1; const p = join(badDir, f.name); writeFileSync(p, b); return p; });

const cases = [['as written', good, /^2 of 2 files named in the letter match\.$/],
  ['one byte changed', bad, new RegExp(`^1 file does not match the letter: ${named[0].name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.$`)]];
let fails = 0;
for (const b of process.argv.slice(2).length ? process.argv.slice(2) : ['chromium']) {
  const browser = await pw[b].launch();
  for (const [label, files, want] of cases) {
    const page = await browser.newPage(), other = [];
    page.on('request', r => { if (r.url() !== PAGE) other.push(r.url()); });
    await page.goto(PAGE);
    await page.fill('#letter', letter);
    await page.setInputFiles('#files', files);
    await page.click('#check');
    await page.waitForFunction(() => document.getElementById('summary').textContent.length > 0);
    const summary = await page.textContent('#summary');
    const ok = want.test(summary) && !other.length;
    if (!ok) fails++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${b} ${label}: "${summary}"${other.length ? ` requests: ${other.join(', ')}` : ''}`);
    await page.close();
  }
  await browser.close();
}
process.exit(fails ? 1 : 0);
