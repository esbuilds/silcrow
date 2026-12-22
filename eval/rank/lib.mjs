// Scratch only. Rebuilds graph candidates and their paths from the seed corpus (read-only) and
// exposes features that the app already has in memory after a search. Nothing here is app code.
import { readFileSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname; // worktree root
export const J = f => JSON.parse(readFileSync(ROOT + f));
export const CORPUS = J('src/seed/corpus.json');

const STOP = new Set(('a an and any all are as at be by city citys done for from how i in including is it its kept krs long made of on or ' +
  'our please provide record records request requested since staff that the their this to under use was what which with about to date ' +
  'september october november december 2026 2027 fall winter').split(/\s+/));
export const stem = w => w.replace(/(ing|ings|ed|es|s)$/,'').replace(/(.)\1$/,'$1');
export const terms = s => [...new Set((s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
  .filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem))];
export const overlap = (a, b) => { const B = new Set(b); return a.filter(x => B.has(x)).length; };

// Candidates as the app builds them: custodian -> assigned/reported work item -> page (smart link or remote link).
export function candidates(scope) {
  const by = new Map();
  for (const c of scope.custodians) for (const w of CORPUS.workItems) for (const rel of ['assigned', 'reported']) {
    if ((rel === 'assigned' ? w.assignee : w.reporter) !== c) continue;
    for (const p of CORPUS.pages) {
      const via = p.linksFrom.includes(w.ref) ? 'content_link' : p.remoteLinkFrom.includes(w.ref) ? 'remote_link' : null;
      if (!via) continue;
      if (!by.has(p.ref)) by.set(p.ref, { ref: p.ref, title: p.title, paths: [] });
      by.get(p.ref).paths.push({ custodian: c, relation: rel, wi: w.ref, summary: w.summary, via });
    }
  }
  return [...by.values()];
}
export function features(req, c, keywordHits, scopeItemsPerCustodian) {
  const q = terms(req.requestText);
  const wis = [...new Set(c.paths.map(p => p.wi))];
  return {
    kw: keywordHits.includes(c.ref) ? 1 : 0,
    title: overlap(q, terms(c.title)),
    wi: Math.max(0, ...c.paths.map(p => overlap(q, terms(p.summary)))),
    custodians: new Set(c.paths.map(p => p.custodian)).size,
    paths: c.paths.length,
    workItems: wis.length,
    assigned: c.paths.some(p => p.relation === 'assigned') ? 1 : 0,
    both: c.paths.some(p => p.relation === 'assigned') && c.paths.some(p => p.relation === 'reported') ? 1 : 0,
    remoteOnly: c.paths.every(p => p.via === 'remote_link') ? 1 : 0,
    // share of the custodian's queue this path represents: 1 / (work items the custodian touches). Rare custodian = stronger.
    rarity: Math.max(...c.paths.map(p => 1 / scopeItemsPerCustodian[p.custodian])),
  };
}
export function itemsPerCustodian(scope) {
  return Object.fromEntries(scope.custodians.map(c => [c, CORPUS.workItems.filter(w => w.assignee === c || w.reporter === c).length]));
}
