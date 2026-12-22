// Row checks and the leak check for eval/drafts-ag-PROTOCOL.md. Run alone, it rechecks every committed round's rows:
// quotes word for word in the committed decision text (eval/drafts-ag/txt), allowed values, and the leak check.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CLAIMS = ['61.878(1)(a)', '61.878(1)(c)1', '61.878(1)(i)', '61.878(1)(j)', '61.878(1)(k)', '61.878(1)(m)1.f'];
export const HOLDINGS = ['upheld', 'release', 'partly'];
const squash = s => String(s ?? '').replace(/\s+/g, ' ').trim();

// null when the row passes, else why it's dropped. text: the decision's pdftotext -layout output.
export function checkRow(row, text) {
  const t = squash(text);
  for (const f of ['descriptionSaid', 'holdingSaid']) if (!row[f] || !t.includes(squash(row[f]))) return `${f} not word for word in the decision`;
  if (row.requestText != null && !t.includes(squash(row.requestText))) return 'requestText not word for word in the decision';
  if (!CLAIMS.includes(row.claimed)) return `claimed exemption ${row.claimed} is not one the app can draft`;
  if (!HOLDINGS.includes(row.holding)) return `holding ${row.holding} is not upheld, release or partly`;
  if (!String(row.description ?? '').trim()) return 'no description';
  return null;
}

const LEAKS = [/violat/i, /upheld/i, /uphold/i, /properly/i, /improperly/i, /the office/i, /attorney general/i, /appeal/i, /exempt/i,
  /withh/i, /redact/i, /denied/i, /deny/i, /denial/i, /61\.878/i, /orom/i, /\bord\b/i];
export const leaks = s => LEAKS.filter(re => re.test(String(s ?? ''))).map(re => re.source);

// The drafter's input for a row after the leak check: { requestText, description } or { drop }.
export function blind(row) {
  const d = leaks(row.description);
  if (d.length) return { drop: `description leaks: ${d.join(', ')}` };
  const r = row.requestText == null ? [] : leaks(row.requestText);
  return { requestText: row.requestText != null && !r.length ? row.requestText : null, description: row.description, requestDropped: r.length ? `requestText leaks: ${r.join(', ')}` : null };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0, n = 0;
  for (const y of [2024, 2025, 2026]) {
    const f = new URL(`./rows-${y}.json`, import.meta.url);
    if (!existsSync(f)) continue;
    for (const r of JSON.parse(readFileSync(f))) {
      n++;
      const txt = new URL(`./txt/${r.ord}.txt`, import.meta.url);
      const why = (existsSync(txt) ? checkRow(r, readFileSync(txt, 'utf8')) : 'decision text missing') || (leaks(r.description).length ? 'description leaks' : null)
        || (r.drafterRequest && leaks(r.drafterRequest).length ? 'request leaks' : null);
      if (why) { bad++; console.log(`FAIL ${r.ord}: ${why}`); }
    }
  }
  console.log(`${n - bad} of ${n} rows pass`);
  process.exit(bad ? 1 : 0);
}
