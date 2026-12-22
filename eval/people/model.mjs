// Modeled, not live: "Who worked on this?" on the seeded corpus. For each labeled request, take the
// keyword hits recorded on 2026-11-14 (eval/results/), build the rows pageToAssignees and
// pageToReporters would return from src/seed/corpus.json (a page's linksFrom work items and their
// assignee and reporter), run the app's own suggestPeople, and compare with the labeled custodians.
// Content links only, as the two queries match. Hits outside the corpus (the app's own log pages,
// which the panel drops) are skipped.
//   node eval/people/model.mjs   prints the table
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { suggestPeople, accountIds } from '../../src/retrieval/people.js';

const userNode = name => ({ id: `ari:cloud:identity::user/${name}`, data: { __typename: 'AtlassianUser' } });
const itemNode = w => ({ id: `ari:cloud:jira:model:issue/${w.ref}`, data: { __typename: 'JiraWorkItem', key: w.ref, summary: w.summary } });

export function modelTraced(corpus, keywordRefs) {
  const W = Object.fromEntries(corpus.workItems.map(w => [w.ref, w]));
  const pages = keywordRefs.map(ref => corpus.pages.find(p => p.ref === ref)).filter(Boolean);
  return pages.flatMap(p => ['assigned', 'reported'].map(relation => ({
    page: { pageAri: p.ref, title: p.title }, relation, errors: [],
    nodes: p.linksFrom.map(ref => W[ref]).filter(w => w[relation === 'assigned' ? 'assignee' : 'reporter'])
      .map(w => ({ columns: [{ key: 'i', value: itemNode(w) }, { key: 'u', value: userNode(w[relation === 'assigned' ? 'assignee' : 'reporter']) }] })),
  })));
}

export function modelPeople(corpus, labels, recorded) {
  const rows = labels.map(l => {
    const traced = modelTraced(corpus, recorded.find(r => r.requestId === l.id).keyword);
    const names = Object.fromEntries(accountIds(traced).map(id => [id, id]));
    const s = suggestPeople(traced, names, { custodians: [] });
    const suggested = s.people.map(p => p.name);
    return {
      id: l.id, labeled: l.scope.custodians,
      people: s.people.map(p => ({ name: p.name, workItems: p.workItems.map(w => w.key) })),
      found: l.scope.custodians.filter(c => suggested.includes(c)),
      missed: l.scope.custodians.filter(c => !suggested.includes(c)),
      extra: suggested.filter(n => !l.scope.custodians.includes(n)),
    };
  });
  const sum = k => rows.reduce((n, r) => n + r[k].length, 0);
  return { rows, found: sum('found'), of: sum('labeled'), extra: sum('extra') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
  const corpus = load('../../src/seed/corpus.json');
  const recorded = [...load('../results/2026-11-14-labels.json').requests, ...load('../results/2026-11-14-heldout.json').requests];
  for (const [name, file] of [['Labeled', '../labels.json'], ['Held-out', '../heldout.json']]) {
    const m = modelPeople(corpus, load(file), recorded);
    console.log(`${name}: ${m.found} of ${m.of} custodians suggested, ${m.extra} other people suggested`);
    for (const r of m.rows) console.log(`  ${r.id}: labeled ${r.labeled.join(', ')}; suggested ${r.people.map(p => `${p.name} (${p.workItems.join(', ')})`).join(', ') || 'nobody'}${r.missed.length ? `; missed ${r.missed.join(', ')}` : ''}`);
  }
}
