// Runs the app's drafter on one sealed round (eval/drafts-ag-PROTOCOL.md): buildDraftMessages, then claude-haiku-5-5
// through the Anthropic API (the `ant` CLI's signed-in profile), then parseDraft and checkDraft. The app's prompt, run
// outside Forge on the same model. Refuses to run on a round whose rows don't match the committed hash.
// node eval/drafts-ag/run.mjs <year>   -> eval/drafts-ag/drafts-<year>.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { buildDraftMessages, PROMPT_VERSION } from '../../src/drafts/prompt.js';
import { parseDraft, checkDraft } from '../../src/drafts/check.js';
import { KY_EXEMPTIONS } from '../../src/ledger/exemptions.js';

const year = process.argv[2];
const here = p => new URL(p, import.meta.url);
const rowsFile = here(`./rows-${year}.json`), out = here(`./drafts-${year}.json`);
if (existsSync(out)) { console.error(`drafts-${year}.json exists. Each round runs once.`); process.exit(1); }
const sealed = readFileSync(here('../drafts-ag.sha256'), 'utf8');
const hash = createHash('sha256').update(readFileSync(rowsFile)).digest('hex');
if (!sealed.includes(`${hash}  eval/drafts-ag/rows-${year}.json`)) { console.error(`rows-${year}.json doesn't match eval/drafts-ag.sha256`); process.exit(1); }

export const MODEL = 'claude-haiku-5-5';
// The app sends temperature 0 through Forge LLMs; the Anthropic API rejects temperature for this model, so it's left out.
// The CLI reads flag values as structured data, so the system prompt goes in JSON-encoded (it arrives as the same text).
function call(messages, tries = 0) {
  const system = messages.find(m => m.role === 'system').content;
  const user = messages.find(m => m.role === 'user');
  try {
    const r = JSON.parse(execFileSync('ant', ['messages', 'create', '--model', MODEL, '--max-tokens', '2000', '--system', JSON.stringify(system),
      '--message', JSON.stringify({ role: 'user', content: user.content })], { encoding: 'utf8', maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'pipe'] }));
    return { text: r.content.filter(c => c.type === 'text').map(c => c.text).join(''), usage: r.usage && { in: r.usage.input_tokens, out: r.usage.output_tokens } };
  } catch (e) {
    // Only a rate limit, an overload or a server error is worth waiting for; anything else fails the row now.
    if (tries >= 8 || !/429|5\d\d|overloaded|rate.?limit|timeout|ECONNRESET/i.test(String(e.stderr || e.message))) throw e;
    execFileSync('sleep', [String(5 * 2 ** Math.min(tries, 4))]);
    return call(messages, tries + 1);
  }
}

const rows = JSON.parse(readFileSync(rowsFile));
const results = [];
for (const row of rows) {
  const requestText = row.drafterRequest ?? `Please provide the following records: ${row.description}`;
  const record = { title: row.description, text: '', kind: 'record' };
  const messages = buildDraftMessages({ requestText, record, paths: null, sharesWords: true, exemptions: KY_EXEMPTIONS });
  let res = null, error = null;
  try { res = call(messages); } catch (e) { error = String(e.message).split('\n')[0].slice(0, 200); }
  const parsed = res ? parseDraft(res.text) : null;
  const checked = parsed?.ok ? checkDraft(parsed.value, record, KY_EXEMPTIONS) : null;
  const draft = checked?.ok ? checked.draft : null;
  results.push({ id: row.id, raw: res?.text ?? null, usage: res?.usage ?? null, error,
    dropped: error ? 'no answer' : !parsed.ok ? parsed.why : !checked.ok ? checked.why : null,
    outcome: !draft ? 'none' : !draft.responsive ? 'not responsive' : draft.release ? 'release' : 'withhold', exemptionId: draft?.exemptionId ?? null });
  process.stdout.write(`${results.length}/${rows.length}\r`);
}
writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), model: MODEL, promptVersion: PROMPT_VERSION, rowsSha256: hash,
  note: "the app's prompt, run outside Forge on the same model", results }, null, 1) + '\n');
console.log(`\n${year}: ${results.length} drafted; ${results.filter(r => r.outcome === 'none').length} dropped or unanswered`);
