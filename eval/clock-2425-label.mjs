// Labels the 2024 and 2025 AG decisions for the clock test (eval/clock-2425-PROTOCOL.md). Filters candidates with the
// backfill's fixed text filter, asks Gemini for rows one decision at a time, keeps only rows that pass
// eval/clock-2425-check.mjs, and writes eval/clock-2425-ag.json, eval/clock-2425/labeling.json and the txt of every
// decision that keeps a row. Reads no clock code and computes no dates.
// node eval/clock-2425-label.mjs <cacheDir>   (the directory eval/clock-2425-fetch.mjs filled)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { check } from './clock-2425-check.mjs';

const cache = process.argv[2];
if (!cache) { console.error('usage: node eval/clock-2425-label.mjs <cacheDir>'); process.exit(2); }
const here = p => new URL(p, import.meta.url);

export const ASK = `You are reading one decision of the Kentucky Attorney General under the Open Records Act. Extract rows for a test of a deadline calculator, following these rules exactly.

A row needs the Attorney General's own statement, in this decision, of BOTH:
- the date the public agency received the records request (or, when the decision says the request came after business hours, on a weekend or on a day the agency was closed and was deemed received on a later day, the date the requester sent it), and
- the date the agency's first response under KRS 61.880(1) (or KRS 197.025(7), the same five-business-day rule) was due.

Rules:
- "said" must be copied character for character from the decision: the sentence, or two or three consecutive sentences, that carry both dates. Do not paraphrase, shorten, join with "...", or fix typos.
- Copy dates; never compute or count a date yourself. If the decision doesn't state a date, there is no row.
- Skip: a deadline the agency set for itself under KRS 61.872(5); any deadline other than the first response (an appeal, a supplemental response, a fee, a records production); a business-day count with no due date; a due date with no received date; a date only the requester or the agency asserts that the Attorney General does not adopt.
- "afterHours" is true only when the decision says the request was deemed received on a later day than it was sent.
- If the year isn't written next to a date, take it from the nearest dated sentence in the decision.
- At most two rows, one per request.

Return JSON only: {"rows":[{"agency":"...","received":"YYYY-MM-DD","afterHours":false,"due":"YYYY-MM-DD","said":"..."}],"skipped":"a few words on why, when there is no row"}`;

// Amendment 1 (eval/clock-2425-PROTOCOL.md): gpt-oss-120b labels by default; --model gemini for the original labeler.
const MODEL = process.argv.includes('--model') ? process.argv[process.argv.indexOf('--model') + 1] : 'gptoss';

async function gptoss(text, tries = 0) {
  if (Date.now() - tokenAt > 30 * 60e3) { token = gcloud('auth', 'print-access-token'); tokenAt = Date.now(); }
  const res = await fetch(`https://us-central1-aiplatform.googleapis.com/v1/projects/${project}/locations/us-central1/endpoints/openapi/chat/completions`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai/gpt-oss-120b-maas', temperature: 0, max_tokens: 16000, messages: [{ role: 'user', content: text }] }) });
  const out = await res.json();
  if (res.status === 429 && tries < 8) { await new Promise(s => setTimeout(s, 5000 * 2 ** Math.min(tries, 4))); return gptoss(text, tries + 1); }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(out).slice(0, 300)}`);
  const s = out.choices[0].message.content || '';
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
}

const gcloud = (...a) => execFileSync('gcloud', a, { encoding: 'utf8' }).trim();
const project = process.env.GCP_PROJECT || gcloud('config', 'get-value', 'project');
let token = gcloud('auth', 'print-access-token'), tokenAt = Date.now();

async function gemini(text, tries = 0) {
  if (Date.now() - tokenAt > 30 * 60e3) { token = gcloud('auth', 'print-access-token'); tokenAt = Date.now(); }
  const res = await fetch(`https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/publishers/google/models/gemini-4-argon:generateContent`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 16000, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'MEDIUM' } } }) });
  const out = await res.json();
  // Rate limit: wait and try again, up to 8 times. Not a new answer, the same call.
  if (res.status === 429 && tries < 8) { await new Promise(s => setTimeout(s, 5000 * 2 ** Math.min(tries, 4))); return gemini(text, tries + 1); }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(out).slice(0, 300)}`);
  const s = out.candidates[0].content.parts.filter(p => !p.thought).map(p => p.text).join('');
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
}

// The backfill's candidate filter, unchanged.
const MONTH = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const TERMS = /\bdue\b(?! to\b| process)|deadline|fifth business day|fifth day|respond(ed)? by|on or before/i;
const isCandidate = text => text.replace(/\s+/g, ' ').split(/(?<=[.?!])\s+/).some(s => MONTH.test(s) && TERMS.test(s));

const seen = new Set(['ag-cases.json', 'clock-heldout-ag.json', 'clock-cases.json', 'clock-heldout.json']
  .flatMap(f => [...readFileSync(here(`./${f}`), 'utf8').matchAll(/2[3-6]-O[RM]D-\d{3}/g)].map(m => m[0])));

const { inventory } = JSON.parse(readFileSync(here('./clock-2425/inventory.json')));
const log = { at: new Date().toISOString(), model: MODEL === 'gemini' ? 'gemini-4-argon' : 'openai/gpt-oss-120b-maas', ask: ASK, fetched: inventory.length, unreadable: [], excluded: [],
  notCandidates: 0, candidates: [], proposed: [], dropped: [], skipped: {}, failed: [] };
const todo = [];
for (const d of inventory) {
  const txt = `${cache}/txt/${d.id}.txt`;
  if (!d.sha256 || !existsSync(txt)) { log.unreadable.push(d.id); continue; }
  if (seen.has(d.id)) { log.excluded.push(d.id); continue; }
  const text = readFileSync(txt, 'utf8');
  if (!isCandidate(text)) { log.notCandidates++; continue; }
  log.candidates.push(d.id); todo.push({ id: d.id, text });
}
console.log(`${inventory.length} fetched, ${log.unreadable.length} unreadable, ${log.excluded.length} excluded, ${log.notCandidates} not candidates, ${todo.length} candidates`);

const kept = [];
async function one({ id, text }) {
  for (let n = 1; n <= 3; n++) {
    try {
      const out = await (MODEL === 'gemini' ? gemini : gptoss)(`${ASK}\n\nDECISION ${id}:\n\n${text}`);
      const rows = (out.rows || []).slice(0, 2);
      if (!rows.length) log.skipped[id] = out.skipped || 'no row';
      for (const r of rows) {
        const row = { ord: id, agency: r.agency, kind: 'due', received: r.received, afterHours: !!r.afterHours, due: r.due, said: r.said };
        log.proposed.push(row);
        const why = check(row, text);
        if (why) log.dropped.push({ ...row, why }); else kept.push(row);
      }
      return;
    } catch (e) { if (n === 3) log.failed.push({ id, error: e.message.slice(0, 200) }); }
  }
}
for (let i = 0; i < todo.length; i += 2) { await Promise.all(todo.slice(i, i + 2).map(one)); process.stdout.write(`${Math.min(i + 2, todo.length)}/${todo.length}\r`); }

kept.sort((a, b) => a.ord.localeCompare(b.ord) || a.received.localeCompare(b.received));
mkdirSync(here('./clock-2425/txt/'), { recursive: true });
for (const id of new Set(kept.map(r => r.ord))) copyFileSync(`${cache}/txt/${id}.txt`, here(`./clock-2425/txt/${id}.txt`));
writeFileSync(here('./clock-2425-ag.json'), JSON.stringify(kept, null, 1) + '\n');
writeFileSync(here('./clock-2425/labeling.json'), JSON.stringify(log, null, 1) + '\n');
console.log(`\n${log.proposed.length} rows proposed, ${log.dropped.length} dropped, ${kept.length} kept; ${log.failed.length} decisions failed`);
for (const d of log.dropped) console.log(`DROP ${d.ord}: ${d.why}`);
