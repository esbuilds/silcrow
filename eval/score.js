// Scores benchmark results against hand labels. Usage: node eval/score.js eval/results/<file>.json [labels.json]
// Methods: graph (the Teamwork Graph traversal), keyword (CQL text search on the requester's phrase),
// union (both, which is the record set the clerk actually reviews in the app), and, only when a
// result carries a rest list, rest (Jira and Confluence REST with no graph, eval/rest/chain.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function one(id, method, responsive, found) {
  const R = new Set(responsive), F = new Set(found);
  const hits = [...F].filter(x => R.has(x));
  return {
    id, method, found: F.size, responsive: R.size, hits: hits.length,
    recall: R.size ? hits.length / R.size : 'n/a',
    precision: F.size ? hits.length / F.size : 'n/a',
    misses: [...R].filter(x => !F.has(x)),
    falsePositives: [...F].filter(x => !R.has(x)),
  };
}

export function score(labels, results) {
  return labels.flatMap(l => {
    const r = results.find(x => x.requestId === l.id) || { graph: [], keyword: [] };
    return [
      one(l.id, 'graph', l.responsive, r.graph),
      one(l.id, 'keyword', l.responsive, r.keyword),
      one(l.id, 'union', l.responsive, [...new Set([...r.graph, ...r.keyword])]),
      ...(Array.isArray(r.rest) ? [one(l.id, 'rest', l.responsive, r.rest)] : []),
    ];
  });
}

// Each responsive record counted once: found by the graph only, by both searches, or by keyword only.
export function split(labels, results) {
  const n = { graphOnly: 0, both: 0, keywordOnly: 0, neither: 0 };
  for (const l of labels) {
    const r = results.find(x => x.requestId === l.id) || { graph: [], keyword: [] };
    for (const id of l.responsive) {
      const g = r.graph.includes(id), k = r.keyword.includes(id);
      n[g && k ? 'both' : g ? 'graphOnly' : k ? 'keywordOnly' : 'neither']++;
    }
  }
  return n;
}

export function table(rows) {
  const line = r => `| ${r.id} | ${r.method} | ${r.hits} of ${r.responsive} | ${r.hits} of ${r.found} | ${r.misses.join(', ') || 'none'} | ${r.falsePositives.length} |`;
  const totals = ['graph', 'keyword', 'union', 'rest'].filter(m => rows.some(r => r.method === m)).map(method => {
    const rs = rows.filter(r => r.method === method);
    const sum = k => rs.reduce((n, r) => n + r[k], 0);
    return { id: 'all', method, hits: sum('hits'), responsive: sum('responsive'), found: sum('found'), misses: rs.flatMap(r => r.misses), falsePositives: rs.flatMap(r => r.falsePositives) };
  });
  return ['| Request | Method | Recall (responsive found) | Precision (found that are responsive) | Missed | Non-responsive found |',
    '|---|---|---|---|---|---|', ...rows.map(line), ...totals.map(line)].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, labelFile = new URL('./labels.json', import.meta.url)] = process.argv.slice(2);
  const results = JSON.parse(readFileSync(file));
  const labels = JSON.parse(readFileSync(labelFile));
  console.log(table(score(labels, results.requests || results)));
  const n = split(labels, results.requests || results);
  console.log(`\nResponsive records by which search found them: graph only ${n.graphOnly}, both ${n.both}, keyword only ${n.keywordOnly}, neither ${n.neither}.`);
}
