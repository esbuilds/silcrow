// Scores the committed drafter outputs against the sealed AG rows (eval/drafts-ag-PROTOCOL.md). Reads only committed
// files and calls nothing, so the verify job can rerun it. node eval/drafts-ag/score.mjs [--md]
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = p => new URL(p, import.meta.url);
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');

export function score(rows, drafts) {
  const by = Object.fromEntries(drafts.results.map(d => [d.id, d]));
  const decided = rows.filter(r => r.holding !== 'partly');
  const s = { rows: rows.length, decided: decided.length, match: 0, upheld: 0, release: 0, noDraft: 0, notResponsive: 0,
    withheldUpheld: 0, exemptionMatch: 0, falseWithhold: [], falseRelease: [], partly: [] };
  for (const r of decided) {
    const d = by[r.id];
    if (r.holding === 'upheld') s.upheld++; else s.release++;
    if (d.outcome === 'none') { s.noDraft++; continue; }
    if (d.outcome === 'not responsive') { s.notResponsive++; continue; }
    if ((r.holding === 'upheld') === (d.outcome === 'withhold')) s.match++;
    else (d.outcome === 'withhold' ? s.falseWithhold : s.falseRelease).push(r.id);
    if (r.holding === 'upheld' && d.outcome === 'withhold') { s.withheldUpheld++; if (d.exemptionId === r.claimed) s.exemptionMatch++; }
  }
  for (const r of rows.filter(x => x.holding === 'partly')) s.partly.push(`${r.id}: ${by[r.id].outcome}`);
  return s;
}

export const line = (label, s) => `${label}: drafter ${s.match} of ${s.decided} (${pct(s.match, s.decided)}); always agree with the agency ${s.upheld} of ${s.decided} (${pct(s.upheld, s.decided)}); always release ${s.release} of ${s.decided} (${pct(s.release, s.decided)}). Exemption match ${s.exemptionMatch} of ${s.withheldUpheld} upheld withholdings. No draft ${s.noDraft}, not responsive ${s.notResponsive}. Partly: ${s.partly.length}.`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = { rows: [], drafts: { results: [] } };
  for (const y of [2024, 2025, 2026]) {
    if (!existsSync(here(`./drafts-${y}.json`))) { console.log(`${y}: not run`); continue; }
    const rows = JSON.parse(readFileSync(here(`./rows-${y}.json`))), drafts = JSON.parse(readFileSync(here(`./drafts-${y}.json`)));
    const s = score(rows, drafts);
    console.log(line(String(y), s));
    for (const id of s.falseWithhold) console.log(`  withheld, AG required release: ${id}`);
    for (const id of s.falseRelease) console.log(`  released, AG upheld the withholding: ${id}`);
    for (const p of s.partly) console.log(`  partly: ${p}`);
    all.rows.push(...rows); all.drafts.results.push(...drafts.results);
  }
  if (all.rows.length) console.log(line('All rounds', score(all.rows, all.drafts)));
}
