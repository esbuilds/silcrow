// Saves an official page as a headless browser renders it, for statute sites that serve their text only through
// scripts (eval/jurisdictions/verify.mjs then checks quotes against the saved copy and logs that it did).
//   node eval/jurisdictions/render.mjs <url> [<url> ...]   -> eval/jurisdictions/rendered/<host>-<hash>.json
// Refuses a URL that robots.txt disallows for every agent, and saves nothing when the page is a challenge, a captcha or
// a login: it never tries to get past one. Fresh browser context each run, no stored profile, one page at a time.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { renderedPath } from './verify.mjs';

const DIR = new URL('./rendered/', import.meta.url);
const sha = s => createHash('sha256').update(s).digest('hex');

// robots.txt, the groups for "*" only: the longest matching Allow or Disallow prefix wins.
async function allowed(url) {
  const u = new URL(url);
  let txt = '';
  try { const r = await fetch(`${u.origin}/robots.txt`, { signal: AbortSignal.timeout(30e3) }); if (r.ok) txt = await r.text(); } catch { return true; }
  let mine = false, best = { len: -1, allow: true };
  for (const raw of txt.split('\n')) {
    const line = raw.replace(/#.*/, '').trim(), [k, ...v] = line.split(':'), val = v.join(':').trim();
    if (/^user-agent$/i.test(k)) mine = val === '*';
    else if (mine && /^(dis)?allow$/i.test(k) && val && (u.pathname + u.search).startsWith(val) && val.length > best.len)
      best = { len: val.length, allow: /^allow$/i.test(k) };
  }
  return best.allow;
}

const BLOCKED = /just a moment|attention required|verify you are human|captcha|cf-challenge|access denied|sign in to continue|log ?in to continue/i;

async function main(urls) {
  mkdirSync(DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const url of urls) {
      if (!(await allowed(url))) { console.log(`refused   ${url}: robots.txt disallows it`); continue; }
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 90e3 }).catch(e => ({ status: () => 0, err: e.message }));
      const status = res.status(), title = await page.title().catch(() => ''), html = await page.content(), text = await page.evaluate(() => document.body?.innerText || '');
      await ctx.close();
      if (status >= 400 || !status || BLOCKED.test(title) || BLOCKED.test(text.slice(0, 2000)) || /<form[^>]+(login|signin)/i.test(html)) {
        console.log(`not saved ${url}: status ${status}, "${title.slice(0, 60)}" (a block, challenge or login; not bypassed)`); continue;
      }
      const out = { url, fetchedAt: new Date().toISOString(), status, title, htmlSha256: sha(html), textSha256: sha(text), text };
      writeFileSync(renderedPath(url), JSON.stringify(out, null, 1) + '\n');
      console.log(`saved     ${url} (${text.length} chars, ${renderedPath(url).pathname.split('/').pop()})`);
      await new Promise(r => setTimeout(r, 2000));
    }
  } finally { await browser.close(); }
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.argv.slice(2));
