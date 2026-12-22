// Every decision PDF on the AG's 2026 index, with its pdftotext output (eval/drafts-ag-PROTOCOL.md).
// node eval/drafts-ag/fetch.mjs <cacheDir>  -> <cacheDir>/pdf, <cacheDir>/txt, eval/drafts-ag/inventory-2026.json
// Same method as eval/clock-2425-fetch.mjs: the index's own hrefs, a browser User-Agent, a polite fixed delay.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const LIST = 'https://www.ag.ky.gov/Resources/orom/Pages/2026-OROM.aspx';
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const out = process.argv[2];
if (!out) { console.error('usage: node eval/drafts-ag/fetch.mjs <cacheDir>'); process.exit(2); }
for (const d of ['pdf', 'txt']) mkdirSync(`${out}/${d}`, { recursive: true });

const res = await fetch(LIST, { headers: UA });
if (!res.ok) throw new Error(`listing ${res.status}`);
const found = new Map();
for (const m of (await res.text()).matchAll(/href="([^"]*?(26-O[RM]D-\d{3,4}))\.pdf"/gi))
  if (!found.has(m[2].toUpperCase())) found.set(m[2].toUpperCase(), new URL(m[1] + '.pdf', LIST).href);

const inventory = [];
for (const [id, url] of [...found].sort((a, b) => a[0].localeCompare(b[0]))) {
  const row = { id, url, status: null, sha256: null };
  const pdf = `${out}/pdf/${id}.pdf`;
  try {
    if (!existsSync(pdf)) {
      const r = await fetch(url, { headers: UA });
      const buf = Buffer.from(await r.arrayBuffer());
      row.status = r.ok && buf.subarray(0, 4).toString() === '%PDF' ? r.status : r.ok ? 'not a PDF' : r.status;
      if (row.status !== r.status || !r.ok) { inventory.push(row); continue; }
      writeFileSync(pdf, buf);
      await new Promise(s => setTimeout(s, 400)); // Kept simple: fixed delay, no backoff; runs once
    } else row.status = 'cached';
    row.sha256 = createHash('sha256').update(readFileSync(pdf)).digest('hex');
    execFileSync('pdftotext', ['-layout', pdf, `${out}/txt/${id}.txt`]);
  } catch (e) { row.status = `error: ${e.message.slice(0, 80)}`; }
  inventory.push(row);
}
writeFileSync(new URL('./inventory-2026.json', import.meta.url), JSON.stringify({ fetchedAt: new Date().toISOString(), list: LIST, count: inventory.length, inventory }, null, 1) + '\n');
console.log(`${inventory.length} decisions; failed: ${inventory.filter(r => !r.sha256).map(r => `${r.id} (${r.status})`).join(', ') || 'none'}`);
