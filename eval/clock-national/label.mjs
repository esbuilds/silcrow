// Outside answer key for the national clock test (eval/clock-national/PROTOCOL.md). gpt-oss-120b on Vertex reads each
// Pennsylvania OOR premature-dismissal Final Determination and copies out the receipt and due dates it states, with
// the sentences that state them. Sends only the public decision text. Reads no clock code and computes no dates.
//   node eval/clock-national/label.mjs <cacheDir>          label every row of inventory.json -> labels.json
//   node eval/clock-national/label.mjs <cacheDir> --dry    print the prompt for the first row and make no call
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import https from 'node:https';
import { normalize } from '../jurisdictions/verify.mjs';

export const ASK = `Below is a Final Determination of the Pennsylvania Office of Open Records (OOR), which dismissed a Right-to-Know Law appeal as premature. Copy out the dates the determination itself states. Do not compute, infer or correct any date: if the determination doesn't state it, don't give it.

For each records request the determination discusses (usually one), give:
- received: the date the determination says the agency received the request, or treats it as received (YYYY-MM-DD).
- sent: the date the requester sent or submitted it, only if the determination says that differs from the received date (for example, sent on a weekend, a holiday or after business hours). Otherwise null.
- afterHours: true only if the determination says the request was treated as received on a later day because it arrived after business hours, on a weekend or on a holiday. Otherwise false.
- due: the date the determination says the agency's response was due (for example "had until ... to respond"), as YYYY-MM-DD.
- dueKind: "last-day" if due is the last day the agency had to respond; "deemed-denied" if the determination only states the date the request was or would be deemed denied, and due is that date.
- extension: true if due is the date after a 30-day extension the agency invoked; false if it is the original five-business-day date.
- receivedQuote: the sentence (or part of a sentence, or footnote) that states the received date, copied character for character.
- dueQuote: the sentence (or part of one) that states the due date, copied character for character.
- conflicting: true if the determination states two different received dates, or two different due dates, for the same request (for example the body and a footnote disagree). Otherwise false. When true, give the dates from the body text.

If the determination doesn't state both a received date and a due or deemed-denied date, return no rows and say why in a few words.

Return JSON only, in this shape:
{"rows":[{"received":"2026-05-26","sent":null,"afterHours":false,"due":"2026-06-02","dueKind":"last-day","extension":false,"receivedQuote":"...","dueQuote":"...","conflicting":false}],"skip":null}
or {"rows":[],"skip":"no due date stated"}`;

const gcloud = (...a) => execFileSync('gcloud', a, { encoding: 'utf8' }).trim();
const project = process.env.GCP_PROJECT || gcloud('config', 'get-value', 'project');
// Same request as eval/search-outside-label.mjs's gptoss model: https.request, 15-minute timeout, 429 backoff.
const send = (url, body, headers) => new Promise((resolve, reject) => {
  const req = https.request(url, { method: 'POST', headers, timeout: 15 * 60e3 }, r => {
    let d = ''; r.on('data', c => { d += c; }); r.on('end', () => resolve({ status: r.statusCode, ok: r.statusCode < 300, json: async () => JSON.parse(d) }));
  });
  req.on('timeout', () => req.destroy(new Error('timed out after 15 minutes'))); req.on('error', reject);
  req.end(JSON.stringify(body));
});
async function post(url, body, tries = 0) {
  const res = await send(url, body, { Authorization: `Bearer ${gcloud('auth', 'print-access-token')}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' });
  if (res.status === 429 && tries < 8) { await new Promise(s => setTimeout(s, 10000 * 2 ** Math.min(tries, 4))); return post(url, body, tries + 1); }
  const out = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(out).slice(0, 400)}`);
  return out;
}
export const MODEL = 'openai/gpt-oss-120b-maas';
async function gptoss(text) {
  const r = await post(`https://us-central1-aiplatform.googleapis.com/v1/projects/${project}/locations/us-central1/endpoints/openapi/chat/completions`,
    { model: MODEL, temperature: 0, max_tokens: 32000, messages: [{ role: 'user', content: text }] });
  return r.choices[0].message.content || '';
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// "2026-06-02" -> "June 2, 2026", the way OOR writes dates.
export const spelled = d => { const [y, m, day] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${day}, ${y}`; };
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// The protocol's checks, in order. Returns null when the row passes, else the reason it's dropped.
export function check(row, text) {
  const t = normalize(text);
  if (!isDate(row.received) || !isDate(row.due) || (row.sent != null && !isDate(row.sent))) return 'a date is missing or malformed';
  if (!['last-day', 'deemed-denied'].includes(row.dueKind) || typeof row.afterHours !== 'boolean' || typeof row.extension !== 'boolean' || typeof row.conflicting !== 'boolean') return 'a field is missing';
  for (const k of ['receivedQuote', 'dueQuote']) if (typeof row[k] !== 'string' || !row[k].trim() || !t.includes(normalize(row[k]))) return `${k} not found word for word`;
  if (!normalize(row.dueQuote).includes(spelled(row.due))) return 'due date not in its quote';
  if (!normalize(row.receivedQuote).includes(spelled(row.received)) && !(row.sent && normalize(row.receivedQuote).includes(spelled(row.sent)))) return 'received date not in its quote';
  return null;
}

async function main([cache, flag]) {
  const inv = JSON.parse(readFileSync(new URL('./inventory.json', import.meta.url)));
  const S = JSON.parse(readFileSync(new URL('./seen.json', import.meta.url)));
  const seen = Object.fromEntries(inv.rows.map(r => [r.docket, S.dockets[r.docket] || S.fileIds?.[r.fileUrl?.match(/id=(\d+)/)?.[1]]]).filter(([, why]) => why));
  const todo = inv.rows.filter(r => !r.excluded && !seen[r.docket]);
  const prompt = r => `${ASK}\n\nFINAL DETERMINATION (OOR Dkt. AP ${r.docket}):\n\n${readFileSync(`${cache}/txt/${r.docket}.txt`, 'utf8')}`;
  if (flag === '--dry') { console.log(prompt(todo[0])); return; }
  const out = { model: MODEL, protocol: 'eval/clock-national/PROTOCOL.md', at: new Date().toISOString(), rows: [], conflicting: [], skipped: [], dropped: [] };
  for (const r of inv.rows) if (!r.excluded && seen[r.docket]) out.skipped.push({ docket: r.docket, why: `seen: ${seen[r.docket]}` });
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const r = todo[next++], text = readFileSync(`${cache}/txt/${r.docket}.txt`, 'utf8');
      let res = null, err = null;
      // Up to three calls when the answer isn't JSON or the call fails; the first good answer is kept, never a better one.
      for (let n = 0; n < 3 && !res; n++) {
        try { res = JSON.parse((await gptoss(prompt(r))).replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { err = e.message; }
      }
      if (!res) { out.skipped.push({ docket: r.docket, why: `labeler failed: ${err}` }); continue; }
      if (!res.rows?.length) { out.skipped.push({ docket: r.docket, why: res.skip || 'no rows' }); continue; }
      res.rows.slice(0, 2).forEach((row, i) => {
        const why = check(row, text);
        const rec = { docket: r.docket, agency: r.agency, request: i + 1, ...row };
        if (why) out.dropped.push({ ...rec, why }); else (row.conflicting ? out.conflicting : out.rows).push(rec);
      });
      if (next % 25 === 0) console.log(`${next}/${todo.length}`);
    }
  }
  await Promise.all([1, 2, 3, 4].map(worker));
  for (const k of ['rows', 'conflicting', 'skipped', 'dropped']) out[k].sort((a, b) => a.docket.localeCompare(b.docket, 'en', { numeric: true }) || (a.request || 0) - (b.request || 0));
  writeFileSync(new URL('./labels.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  console.log(`${out.rows.length} rows from ${todo.length} decisions; ${out.conflicting.length} conflicting, ${out.skipped.length} skipped, ${out.dropped.length} dropped by the quote check`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.argv.slice(2));
