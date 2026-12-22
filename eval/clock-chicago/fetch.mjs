// Fetches the frozen rows once (PROTOCOL.md). Asks the portal for the row id and the two dates only, so requesters'
// names and request text are never downloaded. One request at a time, 1.5 s apart (robots.txt asks for 1 s).
//   node eval/clock-chicago/fetch.mjs   writes data.csv and inventory.json; refuses to overwrite them
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const at = f => new URL(f, import.meta.url);
if (existsSync(at('./data.csv'))) { console.error('data.csv exists: the data is frozen.'); process.exit(1); }
const FROM = '2023-01-01', PAGE = 10000;
async function get(path, tries = 4) {
  await new Promise(r => setTimeout(r, 1500));
  const r = await fetch(encodeURI('https://data.cityofchicago.org' + path), { signal: AbortSignal.timeout(60000) });
  if (r.status >= 500 && tries > 1) { await new Promise(s => setTimeout(s, 10000)); return get(path, tries - 1); }
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}
// Calendar columns come as 2023-01-03T00:00:00.000. Cultural Affairs keeps text, M/D/YYYY, maybe with a time after it.
export function day(v) {
  if (!v) return '';
  const iso = /^(\d{4}-\d{2}-\d{2})T/.exec(v), us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(v);
  const d = iso ? iso[1] : us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : '';
  const t = Date.parse(`${d}T00:00:00Z`);
  return d && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? d : '';
}
const lines = [], inventory = { fetchedAt: new Date().toISOString(), from: FROM, datasets: [] };
for (const s of JSON.parse(readFileSync(at('./datasets.json')))) {
  const where = s.text ? '' : `&$where=${s.received}>='${FROM}'`;
  const [{ n }] = await get(`/resource/${s.id}.json?$select=count(*) as n${where}`);
  const rows = [];
  for (let off = 0; off < Number(n); off += PAGE) rows.push(...await get(`/resource/${s.id}.json?$select=:id,${s.received},${s.due}${where}&$order=:id&$limit=${PAGE}&$offset=${off}`));
  if (rows.length !== Number(n) || new Set(rows.map(r => r[':id'])).size !== rows.length) throw new Error(`${s.id}: ${rows.length} rows for a count of ${n}`);
  const kept = rows.map(r => [r[':id'], s.id, day(r[s.received]), day(r[s.due])]).filter(r => !r[2] || r[2] >= FROM);
  lines.push(...kept.map(r => r.join(',')).sort());
  inventory.datasets.push({ id: s.id, dept: s.dept, url: `https://data.cityofchicago.org/d/${s.id}`, rows: kept.length });
  console.log(s.dept, kept.length);
}
writeFileSync(at('./data.csv'), ['row,dataset,received,due', ...lines].join('\n') + '\n');
writeFileSync(at('./inventory.json'), JSON.stringify(inventory, null, 1) + '\n');
