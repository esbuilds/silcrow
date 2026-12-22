// Pages the graph reaches from a person (WAVE-1217 item 5): the ones a custodian created, contributed to or is mentioned
// in, whether or not a work item links them. Pure. Confluence's own creator, contributor and mention filters find the
// same pages; what this adds is the path, in the same list and with the same decision as every other record.
//
// A page is listed only when no work item reaches it and its title shares PERSON_WORDS words with the request and its
// phrase, nearly the rule work items use (./workitems.js). The rest are counted, never listed. A page found here is a
// record to decide like any other: one found and left to the side could go out of the door undecided.
// A page the demo's Build made is nobody's work: whoever pressed Build is its author, and often stands in for the
// custodian. It is counted, never listed here; a work item that links it still brings it in.
// Only the request's own search asks (scope.personPages, the request's text): the benchmark never does.
import { terms } from './rank.js';
import { isLogPageTitle } from '../ledger/copy.js';

export const PERSON_QUERIES = { userCreatedPages: 'created', userContributedPages: 'contributed', userMentionedPages: 'mentioned' };
export const PERSON_WORDS = 2;
const LISTED = new Set(['CURRENT', 'ARCHIVED']);
const day = t => (t || '').slice(0, 10);
const idOf = ari => String(ari || '').match(/:page\/(\d+)$/)?.[1] || null;

// One query's nodes for one custodian, sorted as they arrive, so a long list never sits in the resume state: whole rows
// only for pages that could be listed, page ids for the rest. nodes: ConfluencePage data, or { id, data: null } for a
// page the clerk can't open. text: the request's words and its keyword phrase. skip: ids of the pages Build made.
export function personRows(nodes, { custodian, relation, text, skip = [] }) {
  const q = new Set(terms(text)), out = { match: [], rest: [], hidden: [], notCurrent: [], built: [] };
  for (const n of nodes) {
    const pageId = idOf(n?.id);
    if (!pageId) continue;
    if (skip.includes(pageId)) { out.built.push(pageId); continue; }
    if (n.__typename !== 'ConfluencePage') { out.hidden.push(pageId); continue; }
    // Kept simple: a page titled like Silcrow's own search record is skipped by its title alone, so whoever sends the
    // responses isn't shown a count of them; a person's page with that exact title shape would be skipped too.
    if (isLogPageTitle(n.title)) continue;
    if (n.status && !LISTED.has(n.status)) { out.notCurrent.push(pageId); continue; }
    if (terms(n.title).filter(t => q.has(t)).length < PERSON_WORDS) { out.rest.push(pageId); continue; }
    out.match.push({ custodian, relation, pageAri: n.id, pageId, title: n.title, webUrl: n.webUrl ?? null, lastUpdatedAt: n.lastUpdatedAt ?? null, archived: n.status === 'ARCHIVED' });
  }
  return out;
}

// parts: what personRows returned for every query. known: ids of the pages the work item paths reached, which keep the
// paths they have. Each page counts once. A match outside the dates joins the search's own outOfWindow count.
export function personCandidates(parts, known, { from, to }) {
  const by = new Map(), ids = key => new Set(parts.flatMap(p => p[key] || []).filter(id => !known.has(id)));
  for (const { custodian, relation, archived, ...page } of parts.flatMap(p => p.match || [])) {
    if (known.has(page.pageId)) continue;
    const c = by.get(page.pageId) || { ...page, ...(archived ? { archived: true } : {}), paths: [] };
    if (!c.paths.some(p => p.custodian === custodian && p.relation === relation)) c.paths.push({ custodian, relation, via: 'person' });
    by.set(page.pageId, c);
  }
  const all = [...by.values()], candidates = all.filter(c => day(c.lastUpdatedAt) >= from && day(c.lastUpdatedAt) <= to);
  return { candidates, outOfWindow: all.length - candidates.length, listed: candidates.length, rest: ids('rest').size, hidden: ids('hidden').size, notCurrent: ids('notCurrent').size, built: ids('built').size };
}
