// Scores Silcrow's Illinois clock against the due dates in Chicago's FOIA logs (PROTOCOL.md). Offline: reads data.csv.
//   node --no-warnings eval/clock-chicago/score.mjs   prints the score; score-output.txt is the one official run
// il-as-scored.json is src/clock/jurisdictions/il.json as it stood when the data was frozen, so a later fix to the
// rule can't change this score.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { dueDate, extendedDue, holidaySet, holidayName, isBuilt } from '../../src/clock/engine.js';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
export const IL = { ...JSON.parse(read('./il-as-scored.json')), id: 'il-as-scored' };
const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const span = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const weekend = d => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());

// The city's own closures: the 13 days on its 2026 list, by the same rules back to 2023. They differ from the state
// list by three: the city closes on Pulaski Day, and opens the day after Thanksgiving and on General Election Day.
const STATE = holidaySet(IL);
export const pulaski = y => { for (let d = `${y}-03-01`; ; d = add(d, 1)) if (new Date(`${d}T00:00:00Z`).getUTCDay() === 1) return d; };
export const CITY = new Set([...[...STATE].filter(d => !['Day after Thanksgiving', 'General Election Day'].includes(holidayName(IL, d))), ...[2023, 2024, 2025, 2026, 2027].map(pulaski)]);

const cityOpen = d => !weekend(d) && !CITY.has(d);
const count = (from, n, open = cityOpen) => { let d = from; while (n > 0) { d = add(d, 1); if (open(d)) n--; } return d; };
const nextOpen = d => { while (!cityOpen(d)) d = add(d, 1); return d; };

// Which counting rule reproduces the city's date, first match wins. A label, not a finding about any one request.
export const CAUSES = [
  ['holiday list: five business days on the city\'s calendar', (r, d) => count(r, 5) === d],
  ['receipt on a closed day: five business days from the next open day', (r, d) => !cityOpen(r) && count(nextOpen(r), 5) === d],
  ['receipt moved: five business days from the next business day', (r, d) => cityOpen(r) && count(r, 6) === d],
  ['five weekdays, a holiday not skipped', (r, d) => count(r, 5, x => !weekend(x)) === d],
  ['day of receipt counted as day one', (r, d) => cityOpen(r) && count(r, 4) === d],
  ['ten business days: five plus the 3(e) extension', (r, d) => [r, nextOpen(r), count(r, 1)].some(s => count(s, 10) === d)],
  ['21 business days: the commercial or recurrent requester period', (r, d) => [r, nextOpen(r), count(r, 1)].some(s => count(s, 21) === d)],
  ['five calendar days', (r, d) => add(r, 5) === d],
  ['due the day it was received', (r, d) => r === d],
  ['city date on a weekend or city holiday', (r, d) => !cityOpen(d)],
  ['no rule matches', () => true],
];
export const cause = (received, due) => CAUSES.find(([, f]) => f(received, due))[0];
export const longer = c => c.startsWith('ten business') || c.startsWith('21 business');

// Why a row isn't scored, or null. In this order.
export function excluded(r, seen, frozenOn) {
  if (seen.has(r.row)) return 'read to learn the format';
  if (!r.received || !r.due) return 'blank or unreadable date';
  if (r.received > frozenOn) return 'received after the day the data was frozen';
  if (r.due < r.received) return 'due before received';
  if (span(r.received, r.due) > 365) return 'due more than a year after received';
  return null;
}
export function scoreRow(r) {
  const ours = dueDate(IL, r.received);
  const verdict = ours === r.due ? 'exact' : ours > r.due ? 'later' : 'earlier';
  return { ...r, ours, verdict, days: span(r.due, ours), cause: verdict === 'exact' ? null : cause(r.received, r.due) };
}

export function report(rows, depts, seen, frozenOn) {
  const out = [], S = [], gone = [];
  for (const r of rows) { const why = excluded(r, seen, frozenOn); if (why) gone.push({ ...r, why }); else S.push(scoreRow(r)); }
  const n = (set, v) => set.filter(r => r.verdict === v).length;
  const pct = (a, b) => b ? `${(100 * a / b).toFixed(2)}%` : 'n/a';
  const line = set => `${n(set, 'later')} later (${pct(n(set, 'later'), set.length)}), ${n(set, 'exact')} exact (${pct(n(set, 'exact'), set.length)}), ${n(set, 'earlier')} earlier, of ${set.length}`;
  const tally = (set, key) => Object.entries(set.reduce((m, r) => ({ ...m, [key(r)]: (m[key(r)] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const police = r => depts[r.dataset] === 'Police';
  out.push('1. Silcrow\'s date against the city\'s', `   all rows: ${line(S)}`, `   without Police: ${line(S.filter(r => !police(r)))}`,
    `   without rows whose city date is the 10 or 21 business day date: ${line(S.filter(r => !longer(r.cause || '')))}`,
    `   the same, without Police: ${line(S.filter(r => !police(r) && !longer(r.cause || '')))}`);
  out.push('2. By department'); for (const [id, d] of Object.entries(depts)) out.push(`   ${d}: ${line(S.filter(r => r.dataset === id))}`);
  out.push('3. By year received'); for (const y of [...new Set(S.map(r => r.received.slice(0, 4)))].sort()) out.push(`   ${y}: ${line(S.filter(r => r.received.startsWith(y)))}`);
  const later = S.filter(r => r.verdict === 'later'), earlier = S.filter(r => r.verdict === 'earlier');
  out.push('4. Later than the city, by the rule that reproduces the city\'s date'); for (const [c, k] of tally(later, r => r.cause)) {
    out.push(`   ${k}  ${c}`);
    for (const r of later.filter(x => x.cause === c).slice(0, 3)) out.push(`        e.g. ${r.row} ${depts[r.dataset]}: received ${r.received}, city ${r.due}, Silcrow ${r.ours}`);
  }
  out.push('   calendar days later: ' + tally(later, r => r.days).map(([d, k]) => `${d}: ${k}`).join(', '));
  const stateOnly = r => [...STATE].filter(d => !CITY.has(d) && d > r.received && d <= r.ours).map(d => `${holidayName(IL, d)} ${d}`).join(' and ') || 'none';
  out.push('   state closures the city works through, in Silcrow\'s count: ' + tally(later, stateOnly).map(([d, k]) => `${d}: ${k}`).join('; '));
  const crossed = S.filter(r => stateOnly(r) !== 'none'); out.push(`   every scored row whose count skips one of those days: ${line(crossed)}`);
  out.push('5. Earlier than the city, by the rule that reproduces the city\'s date'); for (const [c, k] of tally(earlier, r => r.cause)) out.push(`   ${k}  ${c}`);
  out.push(`6. Not scored: ${gone.length} of ${rows.length}`); for (const [w, k] of tally(gone, r => r.why)) out.push(`   ${k}  ${w}`);
  const none = S.filter(r => !r.ours).length; out.push(`7. Silcrow gave no date on ${none} of ${S.length}`);
  return out.join('\n');
}
export function load() {
  const [head, ...body] = read('./data.csv').trim().split('\n');
  if (head !== 'row,dataset,received,due') throw new Error('data.csv: wrong header');
  return body.map(l => { const [row, dataset, received, due] = l.split(','); return { row, dataset, received, due }; });
}
export const run = () => report(load(), Object.fromEntries(JSON.parse(read('./datasets.json')).map(d => [d.id, d.dept])),
  new Set(JSON.parse(read('./seen.json')).ids), JSON.parse(read('./inventory.json')).fetchedAt.slice(0, 10));
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (!isBuilt(IL)) { console.error('Illinois rule not verified: no score'); process.exit(1); }
  console.log(run());
}
