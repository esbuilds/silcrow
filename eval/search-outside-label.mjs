// Outside answer key for the search benchmark (eval/search-outside-PROTOCOL.md). Two outside models label every seeded
// record against each request's text, blind to our code, graph links and labels. Calls Vertex AI with the gcloud
// account on this machine; sends only the fictional seed.
//   node eval/search-outside-label.mjs          label with both models and write the five files the protocol names
//   node eval/search-outside-label.mjs --dry    print the prompt for R1 and make no call
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import https from 'node:https';
import { SEED_COMMENTS } from '../src/seed/comments.js';
import { MAIL_THREADS } from '../src/connector/fixtures.js';

const here = p => new URL(p, import.meta.url);
const json = p => JSON.parse(readFileSync(here(p)));
const corpus = json('../src/seed/corpus.json');
const requests = [...json('./labels.json'), ...json('./heldout.json')].map(r => ({ id: r.id, text: r.requestText }));

export const ASK = `You are helping a records officer at the City of Ashford, Kentucky, Public Works IT (a fictional agency) answer an open records request. Below are the request and every record the office holds: Jira work items (tickets), Confluence pages (wiki pages) and emails. All of them date from September 2026 to February 2027 unless their own text says otherwise.

For each record, decide whether it is responsive: whether it is a record the request asks for, read the way a careful public records officer would read it. A record is responsive if its subject is what the request asks about, including the kinds of records the request lists. A record that only shares a word, a person or a place with the request, but is about something else, is not responsive.

Judge every record on its own text. Return JSON only, in this shape, with exactly one entry per record id, in id order:
{"verdicts":[{"id":"D001","responsive":true,"reason":"one short sentence"}]}`;

// Every seeded record with its full text, graph links removed.
const records = [
  ...corpus.workItems.map(w => ({ ref: w.ref, text: [
    `Jira work item. Summary: ${w.summary}. Assignee: ${w.assignee}. Reporter: ${w.reporter}.`,
    ...(SEED_COMMENTS[w.ref] || []).map(c => `Comment: ${c}`)].join('\n') })),
  ...corpus.pages.map(p => ({ ref: p.ref, text: `Confluence page. Title: ${p.title}\n${p.body}` })),
  ...MAIL_THREADS.flatMap(t => t.messages.map(m => ({ ref: m.id, text: `Email, sent ${m.at.slice(0, 10)}, kept by ${t.custodian}.\n${m.text}` }))),
].map(r => ({ ...r, kind: r.ref.startsWith('W') ? 'workItem' : r.ref.startsWith('MAIL') ? 'email' : 'page' }))
  // Kept simple: opaque ids in hash order, so P101..P105 can't hint at R1
  .map(r => ({ ...r, h: createHash('sha256').update(r.ref).digest('hex') }))
  .sort((a, b) => a.h.localeCompare(b.h))
  .map((r, i) => ({ ...r, id: `D${String(i + 1).padStart(3, '0')}` }));

const prompt = req => `${ASK}\n\nREQUEST:\n${req.text}\n\nRECORDS (${records.length}):\n\n`
  + records.map(r => `[${r.id}]\n${r.text}`).join('\n\n');

const gcloud = (...a) => execFileSync('gcloud', a, { encoding: 'utf8' }).trim();
const project = process.env.GCP_PROJECT || gcloud('config', 'get-value', 'project');

// Node's fetch gives up when a reply takes more than 5 minutes to start, which a long Gemini answer can; https.request
// waits up to 15. Same request, same body.
const send = (url, body, headers) => new Promise((resolve, reject) => {
  const req = https.request(url, { method: 'POST', headers, timeout: 15 * 60e3 }, r => {
    let d = ''; r.on('data', c => { d += c; }); r.on('end', () => resolve({ status: r.statusCode, ok: r.statusCode < 300, json: async () => JSON.parse(d) }));
  });
  req.on('timeout', () => req.destroy(new Error('timed out after 15 minutes'))); req.on('error', reject);
  req.end(JSON.stringify(body));
});
async function post(url, body, tries = 0) {
  const res = await send(url, body, {
    Authorization: `Bearer ${gcloud('auth', 'print-access-token')}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' });
  // Rate limit: wait and send the same call again, up to 8 times. Not counted as one of the three calls below.
  if (res.status === 429 && tries < 8) { await new Promise(s => setTimeout(s, 10000 * 2 ** Math.min(tries, 4))); return post(url, body, tries + 1); }
  const out = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(out).slice(0, 400)}`);
  return out;
}

const MODELS = {
  gemini: { name: 'gemini-4-argon', async call(text) {
    const r = await post(`https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/publishers/google/models/gemini-4-argon:generateContent`,
      { contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 32000, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'HIGH' } } });
    return r.candidates[0].content.parts.filter(p => !p.thought).map(p => p.text).join('');
  } },
  // Amendment 2: the second labeler, through the Anthropic API (the `ant` CLI's profile). JSON-encoded flag value, as
  // the CLI reads flag values as structured data.
  claude: { name: 'claude-opus-5-5', async call(text) {
    const r = JSON.parse(execFileSync('ant', ['messages', 'create', '--model', 'claude-opus-5-5', '--max-tokens', '32000',
      '--message', JSON.stringify({ role: 'user', content: text })], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }));
    return r.content.filter(c => c.type === 'text').map(c => c.text).join('');
  } },
  gptoss: { name: 'openai/gpt-oss-120b-maas', async call(text) {
    const r = await post(`https://us-central1-aiplatform.googleapis.com/v1/projects/${project}/locations/us-central1/endpoints/openapi/chat/completions`,
      { model: 'openai/gpt-oss-120b-maas', temperature: 0, max_tokens: 32000, messages: [{ role: 'user', content: text }] });
    return r.choices[0].message.content || '';
  } },
};

// A reply counts only if it parses and covers every id exactly once. Up to three calls (format repair, not a vote).
export function parse(reply, ids) {
  const s = reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1);
  const v = JSON.parse(s).verdicts;
  const seen = v.map(x => x.id);
  if (seen.length !== ids.length || new Set(seen).size !== ids.length || !ids.every(i => seen.includes(i))
    || !v.every(x => typeof x.responsive === 'boolean')) throw new Error(`covers ${new Set(seen).size} of ${ids.length} ids`);
  return v;
}

async function label(model, req) {
  const ids = records.map(r => r.id), errors = [];
  for (let n = 1; n <= 3; n++) {
    try { return { calls: n, errors, verdicts: parse(await MODELS[model].call(prompt(req)), ids) }; }
    catch (e) { errors.push(String(e.message).slice(0, 200)); console.error(`${model} ${req.id} call ${n}: ${e.message.slice(0, 200)}`); }
  }
  return { calls: 3, errors, verdicts: null };
}

if (process.argv.includes('--dry')) { console.log(prompt(requests[0])); process.exit(0); }
// --labels-only: make no call; write the label files from the existing raw file.
const labelsOnly = process.argv.includes('--labels-only');

// --only <model>: relabel that model alone and keep the other model's verdicts from the existing raw file.
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const raw = only || labelsOnly ? JSON.parse(readFileSync(here('./search-outside-raw.json'))) : { at: new Date().toISOString(), protocol: 'eval/search-outside-PROTOCOL.md', ask: ASK,
  idMap: Object.fromEntries(records.map(r => [r.id, r.ref])), models: {} };
if (only) raw[`${only}At`] = new Date().toISOString();
for (const model of Object.keys(MODELS).filter(m => !labelsOnly && (!only || m === only))) {
  raw.models[model] = { name: MODELS[model].name, requests: {} };
  for (const req of requests) {
    const out = await label(model, req);
    raw.models[model].requests[req.id] = { calls: out.calls, errors: out.errors, verdicts: out.verdicts && out.verdicts.map(v => {
      const r = records.find(x => x.id === v.id);
      return { ref: r.ref, kind: r.kind, responsive: v.responsive, reason: v.reason };
    }) };
    console.log(model, req.id, out.verdicts ? `${out.verdicts.filter(v => v.responsive).length} responsive, ${out.calls} call(s)` : 'UNLABELED');
  }
}
// With --only, that model's verdicts go to their own raw file, so the frozen search-outside-raw.json keeps its hash.
if (only) writeFileSync(here(`./search-outside-raw-${only}.json`), JSON.stringify({ ...raw, models: { [only]: raw.models[only] } }, null, 1) + '\n');
else if (!labelsOnly) writeFileSync(here('./search-outside-raw.json'), JSON.stringify(raw, null, 1) + '\n');

// Label files in the shape of eval/labels.json: responsive pages only, since only pages appear in the scored results.
// Amendment 1: gpt-oss-120b's labels are the key (no suffix); Gemini's get -gemini. A model with any unlabeled
// request gets no label files at all.
for (const [model, suffix] of [['gptoss', ''], ['gemini', '-gemini'], ['claude', '-claude']].filter(([m]) => !only || m === only)) {
  if (!raw.models[model] || Object.values(raw.models[model].requests).some(r => !r.verdicts)) { console.log(`${model}: not every request labeled, no label files`); continue; }
  const set = ids => ids.map(id => ({ id, requestText: requests.find(r => r.id === id).text,
    responsive: (raw.models[model].requests[id].verdicts || []).filter(v => v.kind === 'page' && v.responsive).map(v => v.ref).sort() }));
  writeFileSync(here(`./search-outside-labels${suffix}.json`), JSON.stringify(set(['R1', 'R2', 'R3', 'R4', 'R5', 'R6']), null, 1) + '\n');
  writeFileSync(here(`./search-outside-heldout${suffix}.json`), JSON.stringify(set(['H1', 'H2']), null, 1) + '\n');
}
console.log('wrote eval/search-outside-raw.json and four label files; hash them before scoring');
