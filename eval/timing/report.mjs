// Clerk time report (eval/timing/PROTOCOL.md). Reads timing rows copied by hand from the panel's line under
// "Ready to respond" and writes eval/results/<date>-timing.md.
//
//   node eval/timing/report.mjs eval/timing/rows.json [2026-12-06]
//
// rows.json: [{ "person": "A", "mode": "hand" | "drafts", "request": "REC-9", "line": "12 decisions, 7:40 from first record." }]
// Kept simple: rows typed in by hand, no KV export resolver. Add one gated like DRAFTS_BENCHMARK if runs outgrow a few rows.
import { readFileSync, writeFileSync } from 'node:fs';
import { clockTime } from '../../src/ledger/copy.js';

// Written before the run (PROTOCOL.md): drafts must take at most half the time per decision of the hand runs.
export const RULE = 'Drafts must be at least twice as fast per decision as by hand, or the number is not published.';

export function parseLine(line) {
  const m = /^(\d+) decisions?, (?:(\d+):)?(\d+):(\d{2}) from first record\.$/.exec(String(line).trim());
  if (!m) throw new Error(`Not a panel clock line: ${line}`);
  return { decisions: +m[1], seconds: (+m[2] || 0) * 3600 + +m[3] * 60 + +m[4] };
}

export function summarize(rows) {
  const parsed = rows.map(r => {
    if (!['hand', 'drafts'].includes(r.mode)) throw new Error(`mode must be hand or drafts: ${r.mode}`);
    return { ...r, ...parseLine(r.line) };
  });
  const mode = k => {
    const rs = parsed.filter(r => r.mode === k);
    if (!rs.length) return null;
    const mean = f => rs.reduce((a, r) => a + f(r), 0) / rs.length;
    const counts = [...new Set(rs.map(r => r.decisions))].sort((a, b) => a - b);
    return { runs: rs.length, seconds: Math.round(mean(r => r.seconds)), perDecision: mean(r => r.seconds / r.decisions), counts };
  };
  const hand = mode('hand'), drafts = mode('drafts');
  const people = new Set(parsed.map(r => r.person)).size;
  const ratio = hand && drafts ? hand.perDecision / drafts.perDecision : null;
  const publish = ratio !== null && ratio >= 2;
  const n = drafts && (drafts.counts.length === 1 ? drafts.counts[0] : `${drafts.counts[0]} to ${drafts.counts.at(-1)}`);
  const headline = publish
    ? `Decided ${n} records in ${clockTime(drafts.seconds)} with drafts against ${clockTime(hand.seconds)} by hand, ${people === 1 ? 'one person' : people === 2 ? 'two people' : `${people} people`}, one request each. Small sample.`
    : null;
  return { rows: parsed, hand, drafts, people, ratio, publish, headline };
}

export function renderReport(s, date) {
  const row = r => `| ${r.person} | ${r.mode} | ${r.request} | ${r.decisions} | ${clockTime(r.seconds)} | ${(r.seconds / r.decisions).toFixed(1)} |`;
  const avg = (k, m) => m ? `${k}: ${m.runs} run${m.runs === 1 ? '' : 's'}, mean ${clockTime(m.seconds)}, ${m.perDecision.toFixed(1)} seconds a decision.` : `${k}: no runs.`;
  return [
    `# Clerk time, ${date}`, '',
    'Protocol: eval/timing/PROTOCOL.md. Each row is the panel line under "Ready to respond", copied by hand.', '',
    '| Person | Mode | Request | Decisions | Time | Seconds a decision |', '|---|---|---|---|---|---|',
    ...s.rows.map(row), '',
    avg('By hand', s.hand), '', avg('With drafts', s.drafts), '',
    `Rule, written before the run: ${RULE}`, '',
    s.ratio === null ? 'Result: needs at least one run in each mode.'
      : `Result: drafts were ${s.ratio.toFixed(1)} times as fast per decision. ${s.publish ? 'The rule is met.' : 'The rule is not met, so the number is not published.'}`, '',
    s.headline ? `Sentence for the README and Devpost: "${s.headline}"` : 'No sentence to publish.', '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, date = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
  if (!file) { console.error('Usage: node eval/timing/report.mjs <rows.json> [date]'); process.exit(1); }
  const out = new URL(`../results/${date}-timing.md`, import.meta.url);
  const s = summarize(JSON.parse(readFileSync(file, 'utf8')));
  writeFileSync(out, renderReport(s, date));
  console.log(s.headline || 'Rule not met; nothing to publish.', `\nWrote ${out.pathname}`);
}
