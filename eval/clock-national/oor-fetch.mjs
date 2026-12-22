// National clock test inventory (eval/clock-national/PROTOCOL.md): every 2026 Pennsylvania Office of Open Records
// appeal whose docket status is "Dismissed: Premature", with its Final Determination PDF and pdftotext output.
// Reads no clock code and computes no dates.
//   node eval/clock-national/oor-fetch.mjs <cacheDir>   -> <cacheDir>/{list.html,pdf,txt}, eval/clock-national/inventory.json
// Polite: one request at a time, at least 2 s apart. Keeps agency names, never requester names (they stay in the cache).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const BASE = 'https://www.openrecords.pa.gov/Appeals/';
const LIST = `${BASE}DocketResults.cfm?year=2026`;
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
// Read while choosing the source on 2026-12-15, so it isn't blind (PROTOCOL.md, Exclusions).
const SEEN = new Set(['2026-2166']);
const out = process.argv[2];
if (!out) { console.error('usage: node eval/clock-national/oor-fetch.mjs <cacheDir>'); process.exit(2); }
for (const d of ['pdf', 'txt']) mkdirSync(`${out}/${d}`, { recursive: true });

const sha = b => createHash('sha256').update(b).digest('hex');
const strip = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
let last = 0;
async function get(url) {
  const wait = last + 2000 - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  last = Date.now();
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(300e3) });
  return { status: r.status, buf: Buffer.from(await r.arrayBuffer()) };
}

const listPath = `${out}/list.html`;
if (!existsSync(listPath)) writeFileSync(listPath, (await get(LIST)).buf);
const list = readFileSync(listPath);
const dockets = new Map();
for (const [, tr] of list.toString('utf8').matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
  const id = tr.match(/docket=(\d+)/)?.[1];
  const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => strip(m[1]));
  if (!id || tds.length < 6 || tds.at(-1) !== 'Dismissed: Premature') continue;
  const docket = `${id.slice(0, 4)}-${id.slice(4)}`;
  dockets.set(docket, { docket, agency: tds[2].split(' v. ').slice(1).join(' v. ') || null, county: tds[4] });
}

const inventory = { source: LIST, fetched: new Date().toISOString(), listSha256: sha(list), rows: [] };
for (const d of [...dockets.values()].sort((a, b) => a.docket.localeCompare(b.docket, 'en', { numeric: true }))) {
  const row = { ...d, excluded: SEEN.has(d.docket) ? 'seen while choosing the source' : null, fileUrl: null, status: null, sha256: null };
  inventory.rows.push(row);
  if (row.excluded) continue;
  const pdf = `${out}/pdf/${d.docket}.pdf`;
  try {
    if (!existsSync(pdf)) {
      const sheet = (await get(`${BASE}DocketSheet.cfm?docket=${d.docket.replace('-', '')}`)).buf.toString('utf8');
      const fds = [...sheet.matchAll(/<tr>\s*<td>[^<]*<\/td>\s*<td>[^<]*<\/td>\s*<td>Final Determination<\/td>[\s\S]*?DocketGetFile\.cfm\?id=(\d+)/g)].map(m => m[1]);
      if (fds.length !== 1) { row.excluded = fds.length ? 'more than one Final Determination' : 'no Final Determination file'; continue; }
      row.fileUrl = `${BASE}DocketGetFile.cfm?id=${fds[0]}`;
      const r = await get(row.fileUrl);
      row.status = r.status;
      if (r.buf.subarray(0, 5).toString() !== '%PDF-') { row.excluded = 'file is not a PDF'; continue; }
      writeFileSync(pdf, r.buf);
      writeFileSync(`${pdf}.url`, row.fileUrl);
    } else row.fileUrl = readFileSync(`${pdf}.url`, 'utf8');
    row.sha256 = sha(readFileSync(pdf));
    const txt = `${out}/txt/${d.docket}.txt`;
    if (!existsSync(txt)) writeFileSync(txt, execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' }));
  } catch (e) { row.excluded = `fetch failed: ${e.message}`; }
  if (inventory.rows.length % 25 === 0) console.log(`${inventory.rows.length}/${dockets.size}`);
}
writeFileSync(new URL('./inventory.json', import.meta.url), JSON.stringify(inventory, null, 1) + '\n');
const kept = inventory.rows.filter(r => !r.excluded).length;
console.log(`${dockets.size} premature dismissals listed, ${kept} with one Final Determination PDF, ${dockets.size - kept} excluded`);
