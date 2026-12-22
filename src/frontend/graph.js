// The graph called from the clerk's browser, as the clerk: the fallback when the graph refuses the app's server
// (src/graph/client.js, REFUSED). Same shape as forge.js tg, so the pure search code runs unchanged.
import { requestTeamworkGraph } from '@forge/bridge';
import { untilNotRefused } from '../graph/client.js';

// Kept simple: fixed waits (about 7 s worst case per refused call); widen if fresh sites stay refused longer.
const WAITS = [1000, 2000, 4000];

export async function browserTg(opName, query, variables) {
  const t0 = Date.now();
  const r = await untilNotRefused(() => requestTeamworkGraph(query, variables).catch(e => ({ errors: [{ message: String(e?.message || e) }] })), WAITS);
  return { ...(r || {}), status: 200, ms: Date.now() - t0 };
}
