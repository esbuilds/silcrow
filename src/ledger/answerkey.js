// The answer key for a seeded sample request: the pages eval/labels.json (R4) says answer it, matched to the
// records on screen by page title. Pure. index.js passes in the ledger, the labels and the corpus.

import { INDEX_NO_KEY } from './searchindex.js';

// Only the seeder's sample requests get a key: the first one, and any from "Seed another sample request".
export function isSeededSample(seed, issueKey) {
  return !!seed && (seed.sampleRequestKey === issueKey || (seed.moreSamples || []).includes(issueKey));
}

// A request filed by "Seed a follow-up question" (src/seed/sample.js FOLLOW_UP). It has no labels, so no answer key.
export const isFollowUp = (seed, issueKey) => !!seed && (seed.followUps || []).includes(issueKey);

// The page titles of the labeled responsive pages for one request (the corpus refs in labels.responsive).
export function keyTitles(labels, corpus, id = 'R4') {
  const row = labels.find(l => l.id === id);
  const byRef = new Map(corpus.pages.map(p => [p.ref, p.title]));
  return (row?.responsive || []).map(ref => byRef.get(ref)).filter(t => t !== undefined);
}

// What the searches on this request have found of the key, from the ledger alone.
// records: ledger.records (ari -> record). ran: { graph, keyword }, whether each search has run on this request.
// index: why the keyword count may be incomplete (indexState in ./searchindex.js); then the line gives that reason and
// no keyword number, because a page that isn't indexed can't be found by keyword.
// A record counts as a graph find only while the graph still returns it (stillFound), the same rule as its lozenge.
// Returns the line the panel shows and the aris of the keyed records, which the panel marks until they are decided.
export function answerKey({ records, titles, ran, index = null }) {
  const total = titles.length;
  const found = new Map(titles.map(t => [t, { graph: false, keyword: false }]));
  const keyed = [];
  for (const [ari, r] of Object.entries(records)) {
    const f = found.get(r.candidate.title);
    if (!f) continue;
    keyed.push(ari);
    if (r.stillFound !== false && r.candidate.paths.length > 0) f.graph = true;
    if (r.keyword) f.keyword = true;
  }
  const count = pick => [...found.values()].filter(pick).length;
  const noKeyword = (ran.keyword && INDEX_NO_KEY[index]) || null;
  const parts = [];
  if (ran.graph) parts.push(`Graph found ${count(f => f.graph)} of ${total}`);
  if (ran.keyword && !noKeyword) parts.push(`keyword ${count(f => f.keyword)} of ${total}`);
  if (ran.graph && ran.keyword && !noKeyword) parts.push(`either search ${count(f => f.graph || f.keyword)} of ${total}`);
  const searched = [parts.length ? `${parts.join(', ')}.` : null, noKeyword].filter(Boolean).join(' ') || 'Nothing is searched yet.';
  const head = total === 1 ? '1 record answers it' : `${total} records answer it`;
  // counts: for the setup page's tracker (src/setup/journey.js), which prints its own shorter line.
  return { total, keyed, noKeyword, counts: { graph: count(f => f.graph), keyword: count(f => f.keyword) }, line: `Answer key for this seeded request: ${head}. ${searched} We wrote the key.` };
}
