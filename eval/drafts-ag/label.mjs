// Labels one round of eval/drafts-ag-PROTOCOL.md: candidates in SHA-256 order, gpt-oss-120b extracts rows, checks and
// the leak check run, and the round stops at 30 rows, 80 candidates or 2 hours.
// node eval/drafts-ag/label.mjs <year> <txtDir>
//   -> eval/drafts-ag/rows-<year>.json, eval/drafts-ag/labeling-<year>.json, eval/drafts-ag/txt/<ord>.txt per kept row
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { checkRow, blind, CLAIMS } from './check.mjs';

const [year, txtDir] = process.argv.slice(2);
if (!/^202[456]$/.test(year || '') || !txtDir) { console.error('usage: node eval/drafts-ag/label.mjs <2024|2025|2026> <txtDir>'); process.exit(2); }
const here = p => new URL(p, import.meta.url);
const LIMIT = { rows: 30, candidates: 80, ms: 2 * 3600e3 };

export const ASK = `You are reading one decision of the Kentucky Attorney General on an Open Records Act appeal. Extract one row for each record, or type of record, that the agency withheld under a KRS 61.878(1) exemption and on which the Attorney General decided whether that exemption applied. Follow these rules exactly.

Each row:
- "recordType": a few words naming the record (for example "body camera footage").
- "description": one or two sentences describing the record neutrally, the way a clerk or the requester would describe it: what it is, who made it, what it is about. Do NOT say whether, how or why it was withheld, released or redacted. Do NOT mention any exemption, statute, privacy, the appeal, the Attorney General, the Office, or the outcome. Use only facts the decision states.
- "descriptionSaid": the decision's own sentence that describes this record, copied character for character.
- "requestText": the request, if the decision quotes it, copied character for character from the quotation (only the requester's words, inside the quotation marks); otherwise null.
- "claimed": the exemption the agency claimed for this record, as one of these ids, or "other" if it is none of them: ${CLAIMS.join(', ')}. Use 61.878(1)(c)1 only for confidential commercial information; use 61.878(1)(m)1.f only for that subparagraph.
- "holding": "upheld" if the Attorney General held the exemption covered the record; "release" if it held the exemption did not cover it, so the record must be released; "partly" if it held part of the record could be withheld and the rest must be released (for example, released with redactions).
- "holdingSaid": the Attorney General's own sentence stating that holding for this record, copied character for character.

Make no row for: rulings only on timeliness, on whether the search was adequate, or that records don't exist; records the Attorney General did not decide (sent back for more explanation, moot, or not reached); exemptions outside KRS 61.878(1). Copy quotes exactly: no paraphrase, no ellipsis, no joining of separate sentences.

Return JSON only: {"rows":[{"recordType":"...","description":"...","descriptionSaid":"...","requestText":null,"claimed":"...","holding":"...","holdingSaid":"..."}],"skipped":"a few words on why, when there is no row"}`;

const gcloud = (...a) => execFileSync('gcloud', a, { encoding: 'utf8' }).trim();
const project = process.env.GCP_PROJECT || gcloud('config', 'get-value', 'project');
let token = gcloud('auth', 'print-access-token'), tokenAt = Date.now();
async function gptoss(text, tries = 0) {
  if (Date.now() - tokenAt > 30 * 60e3) { token = gcloud('auth', 'print-access-token'); tokenAt = Date.now(); }
  const res = await fetch(`https://us-central1-aiplatform.googleapis.com/v1/projects/${project}/locations/us-central1/endpoints/openapi/chat/completions`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai/gpt-oss-120b-maas', temperature: 0, max_tokens: 16000, messages: [{ role: 'user', content: text }] }) });
  const out = await res.json();
  if ((res.status === 429 || res.status >= 500) && tries < 8) { await new Promise(s => setTimeout(s, 5000 * 2 ** Math.min(tries, 4))); return gptoss(text, tries + 1); }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(out).slice(0, 300)}`);
  const s = out.choices[0].message.content || '';
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
}

const inv = year === '2026' ? JSON.parse(readFileSync(here('./inventory-2026.json'))).inventory
  : JSON.parse(readFileSync(here('../clock-2425/inventory.json'))).inventory.filter(d => d.id.startsWith(year.slice(2) + '-'));
const CITE = /61\.878\s*\(1\)\s*\((a|c|i|j|k|m)\)/;
const order = inv.filter(d => d.sha256 && existsSync(`${txtDir}/${d.id}.txt`))
  .map(d => ({ id: d.id, text: readFileSync(`${txtDir}/${d.id}.txt`, 'utf8') }))
  .filter(d => CITE.test(d.text) && /withh/i.test(d.text))
  .sort((a, b) => createHash('sha256').update(a.id).digest('hex').localeCompare(createHash('sha256').update(b.id).digest('hex')));

const t0 = Date.now();
const log = { at: new Date().toISOString(), year, model: 'openai/gpt-oss-120b-maas', ask: ASK, decisions: inv.length, candidates: order.length,
  read: [], proposed: [], dropped: [], blindFlags: [], skipped: {}, failed: [], stoppedBy: 'end of candidates' };
const rows = [];
for (const d of order) {
  if (rows.length >= LIMIT.rows) { log.stoppedBy = '30 rows'; break; }
  if (log.read.length >= LIMIT.candidates) { log.stoppedBy = '80 candidates'; break; }
  if (Date.now() - t0 > LIMIT.ms) { log.stoppedBy = '2 hours'; break; }
  log.read.push(d.id);
  let out = null;
  for (let n = 1; n <= 3 && !out; n++) try { out = await gptoss(`${ASK}\n\nDECISION ${d.id}:\n\n${d.text}`); } catch (e) { if (n === 3) log.failed.push({ id: d.id, error: e.message.slice(0, 200) }); }
  if (!out) continue;
  const got = Array.isArray(out.rows) ? out.rows : [];
  if (!got.length) log.skipped[d.id] = out.skipped || 'no row';
  got.forEach((r, i) => {
    const row = { id: `${d.id}#${i + 1}`, ord: d.id, recordType: r.recordType, description: r.description, descriptionSaid: r.descriptionSaid,
      requestText: r.requestText ?? null, claimed: r.claimed, holding: r.holding, holdingSaid: r.holdingSaid };
    log.proposed.push(row);
    const why = checkRow(row, d.text);
    if (why) { log.dropped.push({ ...row, why }); return; }
    const b = blind(row);
    if (b.drop) { log.dropped.push({ ...row, why: b.drop }); return; }
    if (b.requestDropped) log.blindFlags.push({ id: row.id, flag: b.requestDropped });
    rows.push({ ...row, drafterRequest: b.requestText });
  });
  process.stdout.write(`${log.read.length} read, ${rows.length} rows\r`);
}
const kept = rows.slice(0, LIMIT.rows);
mkdirSync(here('./txt/'), { recursive: true });
for (const id of new Set(kept.map(r => r.ord))) copyFileSync(`${txtDir}/${id}.txt`, here(`./txt/${id}.txt`));
writeFileSync(here(`./rows-${year}.json`), JSON.stringify(kept, null, 1) + '\n');
writeFileSync(here(`./labeling-${year}.json`), JSON.stringify(log, null, 1) + '\n');
console.log(`\n${year}: ${order.length} candidates, ${log.read.length} read, ${log.proposed.length} proposed, ${log.dropped.length} dropped, ${kept.length} kept; stopped by ${log.stoppedBy}; ${log.failed.length} failed`);
