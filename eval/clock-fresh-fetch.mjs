// Fresh clock test inventory (eval/clock-fresh-PROTOCOL.md): list every 26-ORD/26-OMD decision numbered 506 or later on
// the AG's 2026 page, download each PDF and its text. Reads no clock code and computes no dates.
// node eval/clock-fresh-fetch.mjs <outDir>   -> <outDir>/inventory.json, <outDir>/pdf/*.pdf, <outDir>/txt/*.txt
// Needs pdftotext (poppler). ag.ky.gov 403s plain curl; a browser User-Agent works.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const LIST = 'https://www.ag.ky.gov/Resources/orom/Pages/2026-OROM.aspx';
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const out = process.argv[2];
if (!out) { console.error('usage: node eval/clock-fresh-fetch.mjs <outDir>'); process.exit(2); }
for (const d of ['pdf', 'txt']) mkdirSync(`${out}/${d}`, { recursive: true });

const res = await fetch(LIST, { headers: UA });
if (!res.ok) throw new Error(`listing ${res.status}`);
const html = await res.text();
writeFileSync(`${out}/listing.html`, html);

// Every link to a 2026 decision PDF, keyed by id; the listing's own href, not a guessed URL.
const found = new Map();
for (const m of html.matchAll(/href="([^"]*?(26-O[RM]D-(\d{3,4}))\.pdf)"/gi)) {
  const [, href, id, num] = m;
  if (Number(num) >= 506 && !found.has(id.toUpperCase())) found.set(id.toUpperCase(), new URL(href, LIST).href);
}

const inventory = [];
for (const [id, url] of [...found].sort((a, b) => a[0].slice(7) - b[0].slice(7))) {
  const row = { id, url, status: null, pages: null };
  const pdf = `${out}/pdf/${id}.pdf`;
  try {
    if (!existsSync(pdf)) {
      const r = await fetch(url, { headers: UA });
      row.status = r.status;
      if (!r.ok) { inventory.push(row); continue; }
      writeFileSync(pdf, Buffer.from(await r.arrayBuffer()));
      await new Promise(s => setTimeout(s, 500)); // Kept simple: polite fixed delay, no backoff; one run a week
    } else row.status = 'cached';
    execFileSync('pdftotext', ['-layout', pdf, `${out}/txt/${id}.txt`]);
    row.pages = Number((execFileSync('pdfinfo', [pdf]).toString().match(/Pages:\s+(\d+)/) || [])[1]);
  } catch (e) { row.status = `error: ${e.message.slice(0, 80)}`; }
  inventory.push(row);
}
writeFileSync(`${out}/inventory.json`, JSON.stringify({ fetchedAt: new Date().toISOString(), listing: LIST, count: inventory.length, inventory }, null, 1));
console.log(`${inventory.length} decisions from 506 on; failed: ${inventory.filter(r => typeof r.status !== 'number' && r.status !== 'cached' || r.status >= 400).map(r => r.id).join(', ') || 'none'}; highest: ${inventory.at(-1)?.id}`);
