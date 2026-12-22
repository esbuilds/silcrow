// docs/verify.html in real browsers, against real sent responses from the video site.
// node eval/verify-page/run.mjs <lettersDir> [playwrightModule]
// <lettersDir>/<REC-n>/letter.txt and <REC-n>/files/* are a sent letter and the request's attachments, read from the
// site. For each request and browser: all files should match; then one byte of one file is changed in a temp copy
// and the page should name that file. Any request the page makes other than the file itself fails the run.
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [dir, pw = 'playwright'] = process.argv.slice(2);
const { chromium, firefox, webkit } = await import(pw);
const PAGE = new URL('../../docs/verify.html', import.meta.url).href;
const results = [];
for (const [bname, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  let browser;
  try { browser = await type.launch(); } catch (e) { results.push(`${bname}: not run (${e.message.split('\n')[0].slice(0, 80)})`); continue; }
  for (const key of readdirSync(dir).filter(k => /^REC-\d+$/.test(k)).sort()) {
    const letter = readFileSync(join(dir, key, 'letter.txt'), 'utf8');
    const names = readdirSync(join(dir, key, 'files'));
    const tmp = mkdtempSync(join(tmpdir(), 'verify-'));
    for (const n of names) copyFileSync(join(dir, key, 'files', n), join(tmp, n));
    const bytes = readFileSync(join(tmp, names[0])); bytes[bytes.length - 2] ^= 1; writeFileSync(join(tmp, names[0]), bytes);
    for (const [label, files, want] of [['untouched', names.map(n => join(dir, key, 'files', n)), new RegExp(`^${names.length} of ${names.length} ${names.length === 1 ? 'file named in the letter matches' : 'files named in the letter match'}\\.$`)],
      ['one byte changed', names.map(n => join(tmp, n)), new RegExp(`^1 file does not match the letter: ${names[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.$`)]]) {
      const page = await browser.newPage();
      const other = [];
      page.on('request', r => { if (r.url() !== PAGE) other.push(r.url()); });
      await page.goto(PAGE);
      await page.fill('#letter', letter);
      await page.setInputFiles('#files', files);
      await page.click('#check');
      await page.waitForFunction(() => document.getElementById('summary').textContent.length > 0);
      const summary = await page.textContent('#summary');
      const ok = want.test(summary) && !other.length;
      results.push(`${ok ? 'PASS' : 'FAIL'} ${bname} ${key} ${label}: "${summary}"${other.length ? ` requests: ${other.join(', ')}` : ''}`);
      await page.close();
    }
  }
  await browser.close();
}
console.log(results.join('\n'));
const fails = results.filter(r => r.startsWith('FAIL')).length;
console.log(`\n${results.filter(r => r.startsWith('PASS')).length} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
