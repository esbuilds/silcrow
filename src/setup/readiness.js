// The setup page's readiness panel (EXTRACTION #44): one honest row per thing a clerk needs. Pure; the setup page and
// the readiness resolver (src/index.js) supply what was checked. A row is 'ok' only from a result the app read itself.
// What the app can't read from inside Forge (whether Rovo is on, whether the MCP tools are exposed) says so and how to
// check, as 'unknown', never as done.
//
// Graph scopes. An admin can switch single Teamwork Graph scopes off after install (Connected apps > the app >
// Permissions), and a switched-off scope returns an empty success, not an error
// (https://developer.atlassian.com/platform/teamwork-graph/scopes/#what-happens-when-a-scope-is-missing). Two probes
// tell the cases apart as far as they can be told: the seeded work items (curated query) and one seeded page (pageByAri).
// Every seeded work item visible means the graph has caught up with the seed, so a page that still comes back empty
// points to the page scope being off. Some work items missing means the graph may still be indexing, so nothing is green.
export const READINESS_STATES = ['ok', 'warn', 'fail', 'working', 'unknown'];

export const SCOPES_OFF_LINE = 'Teamwork Graph: some scopes look switched off in Connected apps > Silcrow > Permissions, so those record types are not searched.';

export function graphRow({ graph, pageProbe }) {
  if (!graph) return { state: 'unknown', text: 'Teamwork Graph: not checked yet. Build the demo agency, then check again.' };
  if (graph.graphRefused || pageProbe?.refused) return { state: 'warn', text: "Teamwork Graph: the graph refused the app's server. Searches run from the clerk's browser instead, as the clerk." };
  if (pageProbe?.errors?.length) return { state: 'warn', text: `Teamwork Graph: the page check failed (${pageProbe.errors[0]}), so Confluence pages may not be searched.` };
  const items = graph.expected ? `${graph.visible} of ${graph.expected} seeded work items visible` : 'no seeded work items to check';
  if (!graph.expected) return { state: 'unknown', text: `Teamwork Graph: ${items}.` };
  if (graph.visible === 0) return { state: 'warn', text: `Teamwork Graph: ${items}. Either the graph hasn't indexed them yet or the work item scope is switched off in Connected apps > Silcrow > Permissions; work items are not searched until it returns them.` };
  if (graph.visible < graph.expected) return { state: 'working', text: `Teamwork Graph: ${items}. The graph is still catching up; check again in a few minutes.` };
  if (!pageProbe) return { state: 'unknown', text: `Teamwork Graph: ${items}. Confluence pages not checked.` };
  if (!pageProbe.rows) return { state: 'warn', text: `${SCOPES_OFF_LINE} Every seeded work item is visible, but a seeded Confluence page came back empty.` };
  return { state: 'ok', text: `Teamwork Graph: ${items}, and a seeded Confluence page reads back.` };
}

// setupRows: the build rows (state per step); seed: the setup page's seed summary; jur: { name, built, rules, verified }.
export function readinessRows({ setupRows = {}, seed = null, jur = null, graph = null, pageProbe = null }) {
  const from = (k, title) => {
    const r = setupRows[k];
    return r?.state === 'ok' ? { state: 'ok', text: `${title}: ready.` } : r ? { state: r.state === 'fail' ? 'fail' : 'warn', text: `${title}: ${r.text || 'see the build rows below.'}` } : { state: 'unknown', text: `${title}: not built or picked yet.` };
  };
  return [
    { key: 'jsm', title: 'Service project', ...from('jsm', 'Service project') },
    { key: 'confluence', title: 'Confluence', ...from('space', 'Confluence space') },
    { key: 'clock', title: 'Clock', ...(!jur ? { state: 'unknown', text: 'Clock: not read yet.' }
      : jur.built ? { state: 'ok', text: `Clock: ${jur.name}, ${jur.verified} of ${jur.rules} rules found word for word on the official text.` }
        : { state: 'fail', text: `Clock: ${jur.name}, ${jur.verified} of ${jur.rules} rules verified, so no due date is shown. Silcrow won't guess a deadline.` }) },
    { key: 'graph', title: 'Teamwork Graph', ...graphRow({ graph, pageProbe }) },
    { key: 'rovo', title: 'Rovo agent', state: 'unknown', text: "Rovo agent: the app can't see whether Rovo is on for this site. Open Rovo Chat and look for the Silcrow agent; sites on the Free plan don't have Rovo." },
    { key: 'mcp', title: 'MCP tools', state: 'unknown', text: "MCP tools: the app can't see this setting. An admin turns them on at admin.atlassian.com > Connected apps > Silcrow > Expose tools to MCP-compatible apps." },
    { key: 'sample', title: 'Sample request', ...(seed?.sampleRequestKey ? { state: 'ok', text: `Sample request: ${seed.sampleRequestKey} is ready to open.` } : { state: 'unknown', text: 'Sample request: none yet. Build the demo agency to make one.' }) },
  ];
}
