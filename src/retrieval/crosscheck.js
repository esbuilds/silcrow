// The graph checked against Jira. Atlassian documents that a graph permission an admin turns off for
// the app returns an empty success, not an error (developer.atlassian.com/platform/teamwork-graph/
// call-the-teamwork-graph-api/), so a failed query is not the only way a search comes back short.
// After each search, the same custodian's work items are listed with JQL as the clerk and the two key
// sets are compared. Reads only: it never adds, drops or reorders a record, and it is no claim that
// the search was complete.

export const CAP = 300; // keys read per custodian; past this the sets are not compared
const SHOWN = 10;
const byKey = (a, b) => a.localeCompare(b, 'en', { numeric: true }); // PWIT-2 before PWIT-10

export const crosscheckJql = accountId => `assignee = "${accountId}" OR reporter = "${accountId}"`;

// graphItems: [{ custodian, key }] from the curated queries (src/retrieval/run.js), before the date window.
// jira: { [custodian name]: { ok, status, keys, capped } }. exclude: the app's own custodian tasks,
// left out of both sides, so a task made a minute ago and not yet in the graph is no mismatch.
export function crosscheck(custodians, graphItems, jira, exclude = []) {
  const skip = new Set(exclude);
  return custodians.map(({ name }) => {
    const graph = [...new Set(graphItems.filter(w => w.custodian === name && w.key && !skip.has(w.key)).map(w => w.key))];
    const j = jira[name];
    if (!j?.ok) return { custodian: name, checked: false, status: j?.status ?? null, graph: graph.length };
    const keys = [...new Set(j.keys)].filter(k => !skip.has(k));
    if (j.capped) return { custodian: name, checked: false, capped: true, graph: graph.length };
    const g = new Set(graph), J = new Set(keys);
    return {
      custodian: name, checked: true, graph: graph.length, jira: keys.length,
      missingFromGraph: keys.filter(k => !g.has(k)).sort(byKey), onlyInGraph: graph.filter(k => !J.has(k)).sort(byKey),
    };
  });
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = ks => ks.length > SHOWN ? `${ks.slice(0, SHOWN).join(', ')} and ${ks.length - SHOWN} more` : ks.join(', ');

export function crosscheckLines(checks = []) {
  return checks.map(c => {
    if (c.capped) return `Jira lists more than ${CAP} work items for ${c.custodian}, so the graph result was not compared with Jira.`;
    if (!c.checked) return `The Jira comparison for ${c.custodian} did not run${c.status ? ` (status ${c.status})` : ''}. The graph result was not checked against Jira.`;
    const head = `Jira lists ${plural(c.jira, 'work item', 'work items')} assigned to or reported by ${c.custodian}`;
    const extra = c.onlyInGraph.length ? ` The graph also returned ${list(c.onlyInGraph)}, which the Jira search did not list.` : '';
    if (!c.missingFromGraph.length) return `${head}. The graph returned ${c.onlyInGraph.length ? plural(c.graph, 'work item', 'work items') : `the same ${plural(c.graph, 'work item', 'work items')}`}.${extra}`;
    const one = c.missingFromGraph.length === 1;
    return `${head} and the graph returned ${c.graph}. Not returned by the graph: ${list(c.missingFromGraph)}. Pages linked to ${one ? 'it' : 'them'} were not searched. The graph can trail Jira by a few minutes, and an administrator can turn a graph permission off for this app without an error. Search again later, or check ${one ? 'that work item' : 'those work items'} by hand.${extra}`;
  });
}
