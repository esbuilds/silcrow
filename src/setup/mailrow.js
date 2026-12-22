// The setup page's Mail archive row (card T5): whether the app's connector is connected on this site, what its last
// load put into the Teamwork Graph, and a check that asks the graph for the fictional emails as the person on the page.
// Pure, apart from the graph function passed to mailCheckRuns. The data comes from src/connector/entry.js through KV
// (CONNECTIONS_KEY, STATUS_KEY) and the mailArchive and mailCheck resolvers in src/index.js.
import { paginate, MAIL_QUERY, rowsOf } from '../graph/client.js';
import { QUERY_KEYS } from '../graph/keys.js';
import { FIXTURE_SOURCE, MAIL_THREADS } from '../connector/fixtures.js';

export const MAIL_TITLE = 'Mail archive (optional, about 2 minutes, needs an organization admin)';
// The clicks from JUDGES.md, More to try 18. Plain steps: the app doesn't know the organization's id, so no link.
export const MAIL_STEPS = [
  'As an organization admin, open admin.atlassian.com and pick your organization.',
  'Open Connectors, then press Add connector.',
  'Pick "Silcrow records archive (fictional sample)" (under Other), give it a name and press Connect.',
  'Come back here and press Check the mail archive.',
];
// Shown with the steps while nothing is connected (a fresh test site, 2026-12-05: a new Free site without Rovo had no Add connector).
export const MAIL_NEEDS_ROVO = 'This needs Rovo on your organization. Without Rovo, the Connectors page has no Add connector (it lists only Code context, Atlassian MCP server and Teamwork Graph CLI), and you can skip this row. Everything else works without it.';
export const MAIL_NOT_YET = 'No connection yet. This row changes a few seconds after you press Connect.';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = a => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

// "10:02 AM" on the same day, "Dec 4 at 10:02 AM" on another. timeZone: the browser's when left out.
export function whenText(at, now, timeZone) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  const fmt = o => new Intl.DateTimeFormat('en-US', { ...o, timeZone }).format(d);
  const day = x => new Intl.DateTimeFormat('en-CA', { timeZone }).format(x);
  const time = fmt({ hour: 'numeric', minute: '2-digit' });
  return day(d) === day(new Date(now)) ? time : `${fmt({ month: 'short', day: 'numeric' })} at ${time}`;
}

// The row: { state, text, steps }. state is a lozenge key on the setup page (off, on, warn); steps says whether the
// clicks are listed under it. connections: how many connections the site has; status: connectionStatus() of the
// last event, or null on a site connected before the status was kept; when: whenText of status.at.
export function mailArchiveRow({ connections, status } = {}, when = '') {
  if (!connections) return { state: 'off', steps: true, text: 'Not connected. Do this after Build: each fictional email is tied to one of the demo work items.' };
  if (!status || !status.documents || status.action === 'DELETED') return { state: 'on', steps: false, text: 'Connected. The counts show here the next time the connector is added or edited.' };
  const start = status.action === 'UPDATED' ? `Connected, and loaded again ${when}`.trimEnd() : `Connected ${when}`.trimEnd();
  if (status.error) return { state: 'warn', steps: false, text: `${start}, but the load stopped: ${status.error}` };
  const counts = `${plural(status.documents.accepted, 'document', 'documents')}, ${plural(status.conversations.accepted, 'conversation', 'conversations')} and ${plural(status.messages.accepted, 'email', 'emails')} accepted.`;
  const rejected = status.rejected ? ` ${status.rejected} rejected.` : '';
  if (!status.messages.sent) return { state: 'warn', steps: false, text: `${start}. ${counts}${rejected} No email went in, because the demo agency wasn't built first. Press Build the demo agency, then open the connector under Connectors, press Edit connector, change its name and save it.` };
  return { state: status.rejected ? 'warn' : 'on', steps: false, text: `${start}. ${counts}${rejected} The graph usually has them in about 5 minutes.` };
}

// The seeded work items the fictional emails are tied to, from the setup page's seed state: [{ key, issueAri,
// expected }]. A thread whose work item wasn't seeded here (a site with one person gets a slice) is left out, the
// same rule the connector loads by (src/connector/objects.js, buildMailRequests).
export function mailWorkItems(seed, cloudId, threads = MAIL_THREADS) {
  const items = seed?.map?.items || {};
  return threads.filter(t => items[t.workItem]?.key && items[t.workItem]?.id).map(t => ({
    key: items[t.workItem].key, issueAri: `ari:cloud:jira:${cloudId}:issue/${items[t.workItem].id}`, expected: t.messages.length,
  }));
}

// One messages walk per work item, the same stored query the search runs (src/retrieval/run.js). tgFn: forge.tg on
// the server, or the browser's graph function when the graph refuses the server. Both run as the person on the page.
export const mailCheckRuns = (tgFn, items) => Promise.all(items.map(i =>
  paginate(tgFn, 'custom:workItemMessages', MAIL_QUERY, { queryKey: QUERY_KEYS.workItemMessages, queryParams: { issueAri: i.issueAri } }, 'customQuery')));

// Counts the connector's own fictional emails in what the walks returned, each once. A message another connector
// loaded, or a response letter the app wrote back, is not counted.
export function mailCheckResult(items, runs) {
  const ids = new Set(), keys = [], errors = [];
  runs.forEach((r, k) => {
    errors.push(...(r.errors || []).map(String));
    const before = ids.size;
    for (const row of rowsOf(r.rows || [])) {
      const n = Object.values(row)[0];
      if (n?.__typename === 'ExternalMessage' && typeof n.id === 'string' && String(n.externalId || '').startsWith(`${FIXTURE_SOURCE}:`)) ids.add(n.id);
    }
    if (ids.size > before) keys.push(items[k].key);
  });
  return { found: ids.size, expected: items.reduce((n, i) => n + i.expected, 0), keys, failed: runs.filter(r => r.errors?.length).length, walks: runs.length, error: errors[0] ? errors[0].slice(0, 200) : null };
}

// What the Check button reports.
export function mailCheckText(r) {
  if (!r || r.error && !r.walks) return `The mail check didn't run: ${r?.error || 'the call did not return'}. Press Check the mail archive again.`;
  if (!r.expected) return 'There is nothing to check yet: the demo work items the emails are tied to are not on this site. Press Build the demo agency first.';
  const got = `The graph returns ${r.found} of ${plural(r.expected, 'email', 'emails')}`;
  if (r.failed) return `${got}. ${r.failed} of ${plural(r.walks, 'mail query', 'mail queries')} failed: ${r.error}`;
  if (r.found >= r.expected) return `${got}, on ${list(r.keys)}. Press Search the graph on the sample request to see them.`;
  return `${got} so far. A new mail archive usually reaches the graph in about 5 minutes. Check again in a minute or two.`;
}
