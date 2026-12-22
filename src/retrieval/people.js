// "Who worked on this?": the graph walked backwards. From each keyword hit, the work items the page
// links and the people assigned to or reporting them, offered to the clerk as possible custodians.
// Pure. A suggestion is never a scope: nothing here searches or saves.
//
// traced: one entry per keyword hit and relation, as the suggestCustodians resolver ran it:
//   { page: { pageAri, title }, relation: 'assigned' | 'reported', nodes, errors }
// nodes are customQuery result nodes with columns i (work item) and u (user). Each column value is
// { id, data }; data is null when the clerk cannot read the node. The user's account id comes from
// the node id (a user ARI), so no user fields are read from the graph.

export const PEOPLE_QUERIES = { assigned: 'pageToAssignees', reported: 'pageToReporters' };
// Kept simple: traces the first 20 keyword hits (40 graph calls) to stay inside one resolver call; resume like runSearch if phrases return more.
export const MAX_TRACED = 20;

// The last line of the panel's People box. It's true only while the saved scope has no custodian: the keyword search
// has run, and the graph search can't until a person is in the saved scope. Once one is saved it is left out
// (a fresh test site, 2026-12-05: it sat above 12 graph results). saved: ledger.scope.custodians.
export const SUGGESTION_NOTE = 'A suggestion is not a scope. Nothing is searched until you add a person and save the scope.';
export const suggestionNote = saved => ((saved || []).length ? null : SUGGESTION_NOTE);

export const accountIdOf = ari => (typeof ari === 'string' && ari.match(/^ari:cloud:identity::user\/(.+)$/)?.[1]) || null;

const cols = n => Object.fromEntries((n.columns || []).map(c => [c.key, c.value]));
const readable = i => i?.data?.__typename === 'JiraWorkItem';

// Account ids worth looking up: only people reached through a work item the clerk can read.
export const accountIds = traced => [...new Set(traced.flatMap(t => t.nodes.map(cols))
  .filter(r => readable(r.i)).map(r => accountIdOf(r.u?.id)).filter(Boolean))];

// names: accountId -> display name, or null when the lookup failed or the account is not a person.
export function suggestPeople(traced, names, scope) {
  const byPerson = new Map(), unreadable = new Set(), unnamed = new Set();
  const linked = new Set(), failed = new Set();
  for (const t of traced) {
    if (t.errors?.length) failed.add(t.page.title);
    for (const r of t.nodes.map(cols)) {
      linked.add(t.page.title);
      if (!readable(r.i)) { unreadable.add(r.i?.id); continue; }
      const id = accountIdOf(r.u?.id);
      if (!id || !names[id]) { unnamed.add(id || r.u?.id); continue; }
      const p = byPerson.get(id) || { accountId: id, name: names[id], pages: [], items: new Map() };
      byPerson.set(id, p);
      if (!p.pages.includes(t.page.title)) p.pages.push(t.page.title);
      const rel = p.items.get(r.i.data.key) || [];
      if (!rel.includes(t.relation)) rel.push(t.relation);
      p.items.set(r.i.data.key, rel);
    }
  }
  const inScope = new Set((scope?.custodians || []).map(c => c.accountId));
  const people = [...byPerson.values()].map(({ items, ...p }) => ({
    ...p, hits: p.pages.length, inScope: inScope.has(p.accountId),
    workItems: [...items].map(([key, relations]) => ({ key, relations: relations.sort() })),
  })).sort((a, b) => b.hits - a.hits || a.name.localeCompare(b.name));
  const titles = [...new Set(traced.map(t => t.page.title))];
  return {
    people,
    unlinked: titles.filter(x => !linked.has(x) && !failed.has(x)), // "No work item links this record"
    untraced: titles.filter(x => failed.has(x)),
    unreadable: unreadable.size,
    unnamed: unnamed.size,
  };
}

// Traces that ran in the clerk's browser, kept only where they are what the server would have traced: one of this
// request's keyword hits, a known relation and query, and rows as a list.
export function keepTraced(traced, hitAris) {
  const hits = new Set(hitAris), queries = new Set(Object.values(PEOPLE_QUERIES)), seen = new Set();
  return (Array.isArray(traced) ? traced : []).filter(t =>
    hits.has(t?.page?.pageAri) && typeof t.page.title === 'string' && t.relation in PEOPLE_QUERIES && queries.has(t.opName)
    && Array.isArray(t.nodes) && t.nodes.length <= 200 && Array.isArray(t.errors)
    && !seen.has(`${t.page.pageAri} ${t.opName}`) && seen.add(`${t.page.pageAri} ${t.opName}`)).slice(0, 2 * MAX_TRACED);
}
