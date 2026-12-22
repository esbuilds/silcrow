// The three row checks from eval/clock-2425-PROTOCOL.md. Run alone, it rechecks every kept row against the committed
// pdftotext output in eval/clock-2425/txt and exits 1 on any failure: node eval/clock-2425-check.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const squash = s => s.replace(/\s+/g, ' ').trim();
const named = iso => { const [, m, d] = iso.split('-').map(Number); return new RegExp(`\\b${MONTHS[m - 1]} ${d}(?!\\d)`); };

// Returns null when the row passes, else the reason it's dropped. text: the decision's pdftotext -layout output.
export function check(row, text) {
  if (!row.said || !squash(text).includes(squash(row.said))) return 'quote not verbatim in the decision';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.received) || !/^\d{4}-\d{2}-\d{2}$/.test(row.due)) return 'bad date format';
  if (!named(row.received).test(row.said)) return `received date ${row.received} not in the quote`;
  if (!named(row.due).test(row.said)) return `due date ${row.due} not in the quote`;
  if (row.due <= row.received) return 'due date not after received date';
  if (row.received < '2024-01-01') return 'received before 2024';
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = JSON.parse(readFileSync(new URL('./clock-2425-ag.json', import.meta.url)));
  const bad = rows.map(r => [r, check(r, readFileSync(new URL(`./clock-2425/txt/${r.ord}.txt`, import.meta.url), 'utf8'))]).filter(([, why]) => why);
  for (const [r, why] of bad) console.log(`FAIL ${r.ord}: ${why}`);
  console.log(`${rows.length - bad.length} of ${rows.length} rows pass: quote verbatim in the decision, both dates in the quote`);
  process.exit(bad.length ? 1 : 0);
}
