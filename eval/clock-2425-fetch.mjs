// 2024 and 2025 clock test inventory (eval/clock-2425-PROTOCOL.md): every decision PDF linked from the AG's two
// indexes, downloaded with its pdftotext output. Reads no clock code and computes no dates.
// node eval/clock-2425-fetch.mjs <cacheDir>  -> <cacheDir>/pdf, <cacheDir>/txt, and eval/clock-2425/inventory.json
// ag.ky.gov 403s plain curl; a browser User-Agent works (as in clock-fresh-fetch.mjs).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const LISTS = ['https://www.ag.ky.gov/Resources/orom/2024-OROM/Pages/default.aspx', 'https://www.ag.ky.gov/Resources/orom/Pages/2025-OROM.aspx'];
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const out = process.argv[2];
if (!out) { console.error('usage: node eval/clock-2425-fetch.mjs <cacheDir>'); process.exit(2); }
for (const d of ['pdf', 'txt']) mkdirSync(`${out}/${d}`, { recursive: true });

const found = new Map();
for (const list of LISTS) {
  const res = await fetch(list, { headers: UA });
  if (!res.ok) throw new Error(`listing ${list} ${res.status}`);
  for (const m of (await res.text()).matchAll(/href="([^"]*?(2[45]-O[RM]D-\d{3,4}))\.pdf"/gi))
    if (!found.has(m[2].toUpperCase())) found.set(m[2].toUpperCase(), { list, url: new URL(m[1] + '.pdf', list).href });
}

const inventory = [];
for (const [id, { list, url }] of [...found].sort((a, b) => a[0].localeCompare(b[0]))) {
  const row = { id, url, list, status: null, sha256: null };
  const pdf = `${out}/pdf/${id}.pdf`;
  try {
    if (!existsSync(pdf)) {
      const r = await fetch(url, { headers: UA });
      row.status = r.status;
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok || buf.subarray(0, 4).toString() !== '%PDF') { row.status = r.ok ? 'not a PDF' : r.status; inventory.push(row); continue; }
      writeFileSync(pdf, buf);
      await new Promise(s => setTimeout(s, 400)); // Kept simple: polite fixed delay, no backoff; runs once
    } else row.status = 'cached';
    row.sha256 = createHash('sha256').update(readFileSync(pdf)).digest('hex');
    execFileSync('pdftotext', ['-layout', pdf, `${out}/txt/${id}.txt`]);
  } catch (e) { row.status = `error: ${e.message.slice(0, 80)}`; }
  inventory.push(row);
}
mkdirSync(new URL('./clock-2425/', import.meta.url), { recursive: true });
writeFileSync(new URL('./clock-2425/inventory.json', import.meta.url),
  JSON.stringify({ fetchedAt: new Date().toISOString(), lists: LISTS, count: inventory.length, inventory }, null, 1) + '\n');
const bad = inventory.filter(r => !r.sha256);
console.log(`${inventory.length} decisions; failed: ${bad.map(r => `${r.id} (${r.status})`).join(', ') || 'none'}`);
