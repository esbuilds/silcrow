// Scores the frozen clock on the 2023 backfill rows (eval/clock-backfill-PROTOCOL.md) and writes the
// results file. One run: it refuses to write over a results file that already exists.
// Usage: node --no-warnings eval/score-clock-backfill.js [rows.json] [out.md]
// The clock's own holiday set starts in 2024, so this adds holidaysFor(2022..2024) from the function
// ky-holidays.js already exports. Neither clock file is edited. Governor's extra days for 2022 and 2023
// are not in the set, so the clock can run early near them. A miss is "later" when the clock gives the
// clerk more time than the AG did (the unsafe direction).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dueDate, businessDaysLeft } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS, holidaysFor } from '../src/clock/ky-holidays.js';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const today = new Date().toLocaleDateString('en-CA');
const file = resolve(process.argv[2] || here('./clock-backfill-ag.json'));
const out = resolve(process.argv[3] || here(`./results/${today}-clock-backfill.md`));
if (existsSync(out)) { console.error(`${out} exists. This test runs once.`); process.exit(1); }

const H = new Set([...KY_HOLIDAYS.dates, ...[2022, 2023, 2024].flatMap(holidaysFor)]);
const rows = JSON.parse(readFileSync(file));
const res = rows.map(r => r.kind === 'due'
  ? { r, want: r.due, got: dueDate(r.received, H, r.afterHours), later: (w, g) => g > w }
  : { r, want: r.n, got: businessDaysLeft(r.received, r.date, H), later: (w, g) => g < w });
const misses = res.filter(x => x.got !== x.want);
const later = misses.filter(m => m.later(m.want, m.got));
const line = `${res.length - misses.length} of ${res.length} match (${later.length} later than the AG)`;
console.log(line);
for (const m of misses) console.log(`MISS ${m.r.ord}: AG ${m.want}, clock ${m.got}${m.later(m.want, m.got) ? ' (later)' : ''}`);

const cell = s => String(s).replaceAll('|', '\\|');
const md = [
  `# Clock backfill on 2023 AG decisions, run ${today}`,
  '',
  'Pre-registered in `eval/clock-backfill-PROTOCOL.md`. Rows: `eval/clock-backfill-ag.json`. Clock: v2.1, frozen at the hashes in `eval/clock-backfill.sha256`.',
  '',
  `**${line}**`,
  '',
  `Holiday set: the clock's own dates plus \`holidaysFor(2022)\`, \`holidaysFor(2023)\` and \`holidaysFor(2024)\`. 2023 closures used: ${holidaysFor(2023).join(', ')}.`,
  '',
  '| Decision | Agency | Received | After hours | AG | Clock | Result | The decision says |',
  '|---|---|---|---|---|---|---|---|',
  ...res.map(x => `| ${x.r.ord} | ${cell(x.r.agency)} | ${x.r.received} | ${x.r.afterHours ? 'yes' : 'no'} | ${x.want} | ${x.got} | ${x.got === x.want ? 'match' : x.later(x.want, x.got) ? 'MISS, later' : 'MISS, earlier'} | ${cell(x.r.said)} |`),
  '',
].join('\n');
writeFileSync(out, md);
console.log(`wrote ${out}`);
