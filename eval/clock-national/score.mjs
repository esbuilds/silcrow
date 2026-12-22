// Scores the frozen labels once (eval/clock-national/PROTOCOL.md, Scoring, as amended). Run only after labels.sha256
// checks OK.   node --no-warnings eval/clock-national/score.mjs   prints the score lines, writes results-rows.json
// The score stays as scored: extension rows use the 30 days as the clock counted them then, before the 1 Pa.C.S. 1908
// roll-forward (review F2). --with-1908 scores the clock as it is now, for the post-hoc rerun published beside it,
// and writes results-rows-1908.json instead.
// Both read pa-as-scored.json, pa.json as it stood before December 17, 2026, so a later change to the rule can't move a
// published number. --current scores today's pa.json instead, prints only, and writes nothing.
import { readFileSync, writeFileSync } from 'node:fs';
import { jurisdiction, dueDate, extendedDue, isBuilt, holidaySet } from '../../src/clock/engine.js';

const current = process.argv.includes('--current');
const pa = current ? jurisdiction('pa') : { ...JSON.parse(readFileSync(new URL('./pa-as-scored.json', import.meta.url))), id: 'pa-as-scored' };
if (!isBuilt(pa)) { console.error('Pennsylvania rule not verified: no score (PROTOCOL.md)'); process.exit(1); }
const now = current || process.argv.includes('--with-1908');
const paExt = now ? pa : { ...pa, extension: { ...pa.extension, rollForward: false } };
const labels = JSON.parse(readFileSync(new URL('./labels.json', import.meta.url)));
const H = holidaySet(pa);
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const verdict = (ours, theirs) => ours == null ? 'abstained' : ours === theirs ? 'exact' : ours < theirs ? 'earlier' : 'later';
// A Commonwealth closure day after receipt, up to and including OOR's due date.
const crosses = (from, to) => [...H].some(d => d > from && d <= to);

const scored = labels.rows.map(r => {
  const [clock, j] = r.extension ? [extendedDue, paExt] : [dueDate, pa];
  const full = clock(j, r.sent || r.received, r.afterHours); // the date the request arrived, as a clerk would enter it
  const count = clock(j, r.received, false);                   // OOR's own received date: the count alone
  return { ...r, full, fullVerdict: verdict(full, r.due), fullDays: full && days(r.due, full), count, countVerdict: verdict(count, r.due),
    countDays: count && days(r.due, count), normalized: !!(r.afterHours || (r.sent && r.sent !== r.received)), crossesHoliday: crosses(r.received, r.due) };
});
if (!current) writeFileSync(new URL(now ? './results-rows-1908.json' : './results-rows.json', import.meta.url), JSON.stringify(scored, null, 1) + '\n');

const tally = (set, k) => { const n = v => set.filter(r => r[`${k}Verdict`] === v).length;
  return `${n('exact')} of ${set.length} exact, ${n('later')} later than OOR, ${n('earlier')} earlier${n('abstained') ? `, ${n('abstained')} abstained` : ''}`; };
const both = (name, set) => [`${name}, full clock: ${tally(set, 'full')}`, `${name}, count only: ${tally(set, 'count')}`];
const A = scored.filter(r => r.dueKind === 'last-day' && !r.extension), B = scored.filter(r => r.dueKind === 'last-day' && r.extension);
const S = [...A, ...B], miss = S.filter(r => r.fullVerdict !== 'exact' && r.fullVerdict !== 'abstained');
console.log([
  '1. Exact deadline accuracy',
  ...both('   A. five business days, last day stated', A),
  ...both('   B. 30-day extension, last day stated', B),
  '2. Receipt normalization (OOR moved receipt: after hours, weekend or holiday)',
  ...both('   rows where OOR moved receipt', S.filter(r => r.normalized)),
  ...both('   rows where it didn\'t', S.filter(r => !r.normalized)),
  '3. Holidays crossed (a Commonwealth closure between receipt and OOR\'s due date)',
  ...both('   crossing one or more', S.filter(r => r.crossesHoliday)),
  ...both('   crossing none', S.filter(r => !r.crossesHoliday)),
  `4. Extensions: set B above (${B.length} rows)`,
  '5. Abstentions',
  `   Silcrow gave no date on ${S.filter(r => r.fullVerdict === 'abstained').length} of ${S.length} scored rows`,
  `   labeler: ${labels.skipped.length} decisions skipped, ${labels.dropped.length} rows dropped by the quote check, ${(labels.conflicting || []).length} CONFLICTING (listed, not scored)`,
  `   C. deemed-denied date only (listed, not scored): ${scored.filter(r => r.dueKind === 'deemed-denied').length} rows`,
  '6. Wrong but confident (Silcrow showed a date that isn\'t OOR\'s), full clock',
  `   ${miss.length} of ${S.length}: ${miss.filter(r => r.fullVerdict === 'later').length} later than OOR (the harmful kind), ${miss.filter(r => r.fullVerdict === 'earlier').length} earlier`,
].join('\n'));
