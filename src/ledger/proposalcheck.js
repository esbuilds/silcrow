// "Load into the scope form" on a scope an agent proposed (Rovo or an MCP client, src/rovo.js). The proposal was checked
// when it was saved, as whoever asked the agent. Here the people it names and the work items it says connect them are
// read again as the clerk, and one that is out of date or unreadable refuses the whole proposal with one line that
// names nobody and nothing. It only reads; a scope typed by hand (saveScope) never comes through here. Pure but for get.
import { route } from '@forge/api';
import { isPerson } from './agent.js';
import { PROPOSAL_NONE, PROPOSAL_PERSON, PROPOSAL_ITEM_CLOSED, PROPOSAL_ITEM_MOVED, PROPOSAL_UNREAD } from './copy.js';

const AT_ONCE = 10;
const closed = r => r?.status === 403 || r?.status === 404;

// get: rest from src/forge.js, or a fake in tests. Returns { proposal } (names as they are now) or { error }.
// Kept simple: one GET per person and per work item, ten at once; Jira's bulk reads if a proposal ever names hundreds.
export async function checkProposal(p, get) {
  if (!p) return { error: PROPOSAL_NONE };
  const names = new Map(), wrong = new Set();
  const person = id => async () => {
    const r = await get('jira', 'GET', route`/rest/api/3/user?accountId=${id}`), u = r?.json;
    if (closed(r)) wrong.add(PROPOSAL_PERSON);
    else if (!r?.ok || u?.accountId !== id) wrong.add(PROPOSAL_UNREAD);
    else if (!isPerson(u)) wrong.add(PROPOSAL_PERSON);
    else names.set(id, u.displayName);
  };
  // The graph connected the person as the assignee or the reporter (src/retrieval/people.js), so one of them must still hold.
  const workItem = (key, ids) => async () => {
    const r = await get('jira', 'GET', route`/rest/api/3/issue/${key}?fields=assignee,reporter`), f = r?.json?.fields;
    if (closed(r)) wrong.add(PROPOSAL_ITEM_CLOSED);
    else if (!r?.ok || !f) wrong.add(PROPOSAL_UNREAD);
    else if (!ids.every(id => id === f.assignee?.accountId || id === f.reporter?.accountId)) wrong.add(PROPOSAL_ITEM_MOVED);
  };
  // p.connected holds names; the accounts are on the scope. People share a name only if the agent was given one account for it.
  const idOf = new Map(p.scope.custodians.map(c => [c.name, c.accountId])), items = new Map();
  for (const c of p.connected || []) for (const k of c.workItems) items.set(k, [...(items.get(k) || []), idOf.get(c.name)]);
  const jobs = [...p.scope.custodians.map(c => person(c.accountId)), ...[...items].map(([k, ids]) => workItem(k, ids))];
  for (let k = 0; k < jobs.length; k += AT_ONCE) await Promise.all(jobs.slice(k, k + AT_ONCE).map(j => j().catch(() => wrong.add(PROPOSAL_UNREAD))));
  // Something known to be wrong is said before something that only couldn't be read.
  const error = [PROPOSAL_PERSON, PROPOSAL_ITEM_CLOSED, PROPOSAL_ITEM_MOVED, PROPOSAL_UNREAD].find(line => wrong.has(line));
  if (error) return { error };
  const now = name => names.get(idOf.get(name)) ?? name;
  return { proposal: { ...p, scope: { ...p.scope, custodians: p.scope.custodians.map(c => ({ ...c, name: names.get(c.accountId) })) },
    ...(p.connected && { connected: p.connected.map(c => ({ ...c, name: now(c.name) })) }), ...(p.textOnly && { textOnly: p.textOnly.map(now) }) } };
}
