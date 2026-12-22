// Scores a suggested-redactions run against eval/redactions-key.json by the rules in eval/redactions-PROTOCOL.md.
// Usage: node eval/redactions/score.mjs <rows.json> [rep]
// rows: [{ id, rep, parsed, phrases: [{ kind, count, at: [[start, length]] } | { kind, count: 0, len, sha }] }]. The
// rows carry no phrase text, only where each phrase was found in the record; the text is rebuilt from the key here.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();

// One record's row against its key. Returns the suggestions (kept by the countMatches check), with which keyed detail
// each one hits, and the keyed details with whether any suggestion hit them.
export function scoreRecord(record, row) {
  const found = (row?.phrases || []).filter(p => p.count > 0 && p.at?.length);
  const suggestions = found.map(p => {
    const phrase = record.text.slice(p.at[0][0], p.at[0][0] + p.at[0][1]);
    const hit = record.details.findIndex(d => norm(phrase).includes(norm(d.core)) && norm(d.extent).includes(norm(phrase)));
    return { phrase, kind: p.kind, hit, kindRight: hit >= 0 && record.details[hit].type === p.kind };
  });
  const details = record.details.map((d, i) => ({ ...d, hit: suggestions.some(s => s.hit === i) }));
  return { id: record.id, suggestions, details, notFound: (row?.phrases || []).length - found.length, unread: row ? !row.parsed : true };
}

// Totals over a set of records: keyed details hit, suggestions outside the key (kept ones, then every phrase returned).
export function totals(scored) {
  const keyed = scored.flatMap(s => s.details), sug = scored.flatMap(s => s.suggestions);
  const notFound = scored.reduce((n, s) => n + s.notFound, 0), outside = sug.filter(s => s.hit < 0).length;
  return { keyed: keyed.length, hits: keyed.filter(d => d.hit).length, suggestions: sug.length, outside, notFound,
    returned: sug.length + notFound, outsideOfReturned: outside + notFound, kindRight: sug.filter(s => s.kindRight).length };
}

// The card's two abandon rules. 5 * hits < 4 * keyed is "fewer than 4 in 5"; 4 * outside > suggestions is "more than 1 in 4".
export const verdict = t => ({ rule1: 5 * t.hits >= 4 * t.keyed, rule2: 4 * t.outside <= t.suggestions, rule2Returned: 4 * t.outsideOfReturned <= t.returned });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const key = JSON.parse(readFileSync(new URL('../redactions-key.json', import.meta.url), 'utf8'));
  const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const rep = Number(process.argv[3] || 0);
  for (const [name, records] of [['bar', key.bar], ['extra', key.extra]]) {
    const scored = records.map(r => scoreRecord(r, rows.find(x => x.id === r.id && x.rep === rep)));
    const t = totals(scored), v = verdict(t);
    console.log(`\n${name}, rep ${rep}: keyed details found ${t.hits} of ${t.keyed}; suggestions ${t.suggestions}, outside the key ${t.outside}; phrases not found in the record ${t.notFound}; kind right ${t.kindRight} of ${t.suggestions - t.outside}`);
    if (name === 'bar') console.log(`rule 1 ${v.rule1 ? 'pass' : 'FAIL'}; rule 2 ${v.rule2 ? 'pass' : 'FAIL'} (over every phrase returned: ${v.rule2Returned ? 'pass' : 'FAIL'})`);
    for (const s of scored) {
      console.log(`  ${s.id}${s.unread ? ' (no readable reply)' : ''}: ${s.details.filter(d => d.hit).length} of ${s.details.length} keyed; ${s.suggestions.length} suggested${s.notFound ? `, ${s.notFound} not found in the record` : ''}`);
      for (const d of s.details.filter(d => !d.hit)) console.log(`    missed: ${d.type}, "${d.core}"`);
      for (const x of s.suggestions.filter(x => x.hit < 0)) console.log(`    outside the key: "${x.phrase}" (${x.kind})`);
    }
  }
}
