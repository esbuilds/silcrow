// Card T5: the mail archive on the setup page. The connector's stored status, the row, the check, the tracker line
// and the panel's pointer to the setup page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleConnectionChange, connectionStatus, STATUS_KEY, CONNECTIONS_KEY } from '../src/connector/handler.js';
import { MAIL_TITLE, MAIL_STEPS, MAIL_NEEDS_ROVO, mailArchiveRow, whenText, mailWorkItems, mailCheckRuns, mailCheckResult, mailCheckText } from '../src/setup/mailrow.js';
import { journeyLines } from '../src/setup/journey.js';
import { coverageLines, panelCoverage, emailLines } from '../src/ledger/copy.js';
import { FIXTURE_SOURCE } from '../src/connector/fixtures.js';
import { QUERY_KEYS } from '../src/graph/keys.js';

const AT = '2026-12-05T15:02:00Z';
const SEED = { map: { items: { W11: { key: 'PWIT-11', id: '10011' }, W12: { key: 'PWIT-12', id: '10012' }, W13: { key: 'PWIT-13', id: '10013' } } } };
const accepting = { setObjects: async req => ({ success: true, results: { accepted: req.objects.map(o => ({ id: o.id })), rejected: [] } }) };
const USERS = { 'Cassi Owens': 'acc-1' };
const KEYS = { W11: 'PWIT-11', W12: 'PWIT-12', W13: 'PWIT-13' };

test('connectionStatus: what the graph accepted of each kind, from the handler\'s own result', async () => {
  const event = { action: 'CREATED', connectionId: 'c-1' };
  const out = await handleConnectionChange(event, accepting, undefined, USERS, KEYS);
  const s = connectionStatus(event, out, AT);
  assert.deepEqual(s, { action: 'CREATED', at: AT, documents: { sent: 5, accepted: 5 }, conversations: { sent: 3, accepted: 3 }, messages: { sent: 3, accepted: 3 }, rejected: 0 });
  assert.ok(!JSON.stringify(s).includes('c-1'), 'the connection id is not kept');
  assert.notEqual(STATUS_KEY, CONNECTIONS_KEY);
});

test('connectionStatus: no seed means no mail, a rejection is counted, and a failed load keeps a short error', async () => {
  const event = { action: 'UPDATED', connectionId: 'c-1' };
  const unseeded = connectionStatus(event, await handleConnectionChange(event, accepting), AT);
  assert.deepEqual([unseeded.documents.accepted, unseeded.messages.sent, unseeded.conversations.sent], [5, 0, 0]);
  const picky = { setObjects: async req => ({ success: true, results: { accepted: req.objects.slice(1).map(o => ({ id: o.id })), rejected: [{ key: { entityId: { id: req.objects[0].id } }, errors: [{ key: 'bad' }] }] } }) };
  const some = connectionStatus(event, await handleConnectionChange(event, picky, undefined, USERS, KEYS), AT);
  assert.equal(some.rejected, 3);
  assert.equal(some.messages.accepted, 2);
  const failed = connectionStatus(event, null, AT, 'x'.repeat(500));
  assert.equal(failed.error.length, 200);
  assert.deepEqual(failed.documents, { sent: 0, accepted: 0 });
  assert.deepEqual(connectionStatus({ action: 'DELETED' }, { action: 'DELETED', ingested: 0, calls: 0 }, AT).action, 'DELETED');
});

test('the connector function stores its status where the setup resolver reads it', () => {
  const entry = readFileSync(new URL('../src/connector/entry.js', import.meta.url), 'utf8');
  assert.match(entry, /kv\.set\(STATUS_KEY, status\)/);
  assert.match(entry, /keep\(connectionStatus\(event, null, at, e\.message\)\);\s+throw e;/, 'a failed load is stored, then still thrown');
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const def = index.slice(index.indexOf("resolver.define('mailArchive'"), index.indexOf("resolver.define('mailCheck'"));
  assert.match(def, /isSetupCall\(context\)/, 'only the setup page reads it');
  assert.match(def, /kv\.get\(STATUS_KEY\)/);
});

test('mail archive row: not connected lists the clicks; connected shows the counts', () => {
  assert.equal(MAIL_TITLE, 'Mail archive (optional, about 2 minutes, needs an organization admin)');
  assert.deepEqual(mailArchiveRow({ connections: 0, status: null }), { state: 'off', steps: true, text: 'Not connected. Do this after Build: each fictional email is tied to one of the demo work items.' });
  assert.equal(MAIL_STEPS.length, 4);
  assert.match(MAIL_NEEDS_ROVO, /^This needs Rovo on your organization\. Without Rovo, the Connectors page has no Add connector/);
  assert.match(MAIL_STEPS[2], /^Pick "Silcrow records archive \(fictional sample\)" \(under Other\)/);
  const status = { action: 'CREATED', at: AT, documents: { sent: 5, accepted: 5 }, conversations: { sent: 3, accepted: 3 }, messages: { sent: 3, accepted: 3 }, rejected: 0 };
  assert.deepEqual(mailArchiveRow({ connections: 1, status }, '10:02 AM'), { state: 'on', steps: false,
    text: 'Connected 10:02 AM. 5 documents, 3 conversations and 3 emails accepted. The graph usually has them in about 5 minutes.' });
  assert.match(mailArchiveRow({ connections: 1, status: { ...status, action: 'UPDATED' } }, '10:02 AM').text, /^Connected, and loaded again 10:02 AM\. 5 documents/);
  const one = { ...status, messages: { sent: 1, accepted: 1 }, conversations: { sent: 1, accepted: 1 } };
  assert.match(mailArchiveRow({ connections: 1, status: one }, '10:02 AM').text, /1 conversation and 1 email accepted\./);
});

test('mail archive row: the cases that need a second look are amber and say what to do', () => {
  const status = { action: 'CREATED', at: AT, documents: { sent: 5, accepted: 5 }, conversations: { sent: 0, accepted: 0 }, messages: { sent: 0, accepted: 0 }, rejected: 0 };
  const early = mailArchiveRow({ connections: 1, status }, '10:02 AM');
  assert.equal(early.state, 'warn');
  assert.match(early.text, /No email went in, because the demo agency wasn't built first\. Press Build the demo agency, then open the connector under Connectors, press Edit connector, change its name and save it\.$/);
  const rejected = mailArchiveRow({ connections: 1, status: { ...status, messages: { sent: 3, accepted: 2 }, conversations: { sent: 3, accepted: 3 }, rejected: 1 } }, '10:02 AM');
  assert.equal(rejected.state, 'warn');
  assert.match(rejected.text, /2 emails accepted\. 1 rejected\./);
  const failed = mailArchiveRow({ connections: 1, status: { ...status, error: 'setObjects failed: nope' } }, '10:02 AM');
  assert.deepEqual(failed, { state: 'warn', steps: false, text: 'Connected 10:02 AM, but the load stopped: setObjects failed: nope' });
  // A site connected before the status was kept, and a site whose last event removed one of two connections.
  const old = 'Connected. The counts show here the next time the connector is added or edited.';
  assert.equal(mailArchiveRow({ connections: 1, status: null }).text, old);
  assert.equal(mailArchiveRow({ connections: 1, status: { action: 'DELETED', at: AT } }).text, old);
  assert.equal(mailArchiveRow({ connections: 0, status }).state, 'off', 'a removed connection reads as not connected, whatever was stored');
  for (const r of [early, rejected, failed]) assert.doesNotMatch(r.text, /!|—/);
});

test('whenText: the time on the same day, the date too on another', () => {
  assert.equal(whenText(AT, Date.parse('2026-12-05T20:00:00Z'), 'America/New_York'), '10:02 AM');
  assert.equal(whenText(AT, Date.parse('2026-12-07T20:00:00Z'), 'America/New_York'), 'Dec 5 at 10:02 AM');
  assert.equal(whenText('nonsense', Date.now(), 'UTC'), '');
});

test('mailWorkItems: only the seeded work items an email is tied to, as issue ARIs on this site', () => {
  assert.deepEqual(mailWorkItems(SEED, 'cloud-1'), [
    { key: 'PWIT-11', issueAri: 'ari:cloud:jira:cloud-1:issue/10011', expected: 1 },
    { key: 'PWIT-12', issueAri: 'ari:cloud:jira:cloud-1:issue/10012', expected: 1 },
    { key: 'PWIT-13', issueAri: 'ari:cloud:jira:cloud-1:issue/10013', expected: 1 },
  ]);
  assert.deepEqual(mailWorkItems({ map: { items: { W12: { key: 'PWIT-3', id: '7' }, W1: { key: 'PWIT-1', id: '1' } } } }, 'c').map(i => i.key), ['PWIT-3']);
  assert.deepEqual(mailWorkItems(null, 'c'), []);
});

// One graph page holding the given nodes, in the shape customQuery answers.
const page = nodes => ({ data: { customQuery: { edges: nodes.map(n => ({ node: { columns: [{ key: 'm', value: { data: n } }] } })), pageInfo: { hasNextPage: false } } } });
const msg = (id, ext) => ({ __typename: 'ExternalMessage', id: `ari:cloud:graph::message/${id}`, externalId: ext });

test('the check runs the stored messages walk once per work item and counts only the connector\'s own emails', async () => {
  const items = mailWorkItems(SEED, 'cloud-1');
  const calls = [];
  const tgFn = async (opName, query, variables) => {
    calls.push({ opName, ...variables });
    const k = items.findIndex(i => i.issueAri === variables.queryParams.issueAri);
    return page([msg(k, `${FIXTURE_SOURCE}:MAIL-${k}`), ...(k === 0 ? [msg('letter', 'responsive-letter:REC-1'), msg('slack', 'slack:1'), { __typename: 'ExternalConversation', id: 'c' }] : [])]);
  };
  const r = mailCheckResult(items, await mailCheckRuns(tgFn, items));
  assert.deepEqual(calls.map(c => [c.opName, c.queryKey, c.queryParams.issueAri]), items.map(i => ['custom:workItemMessages', QUERY_KEYS.workItemMessages, i.issueAri]));
  assert.deepEqual(r, { found: 3, expected: 3, keys: ['PWIT-11', 'PWIT-12', 'PWIT-13'], failed: 0, walks: 3, error: null });
  assert.equal(mailCheckText(r), 'The graph returns 3 of 3 emails, on PWIT-11, PWIT-12 and PWIT-13. Press Search the graph on the sample request to see them.');
});

test('the check says so when the graph has fewer yet, when a query fails, and when nothing ran', async () => {
  const items = mailWorkItems(SEED, 'cloud-1');
  const none = mailCheckResult(items, await mailCheckRuns(async () => page([]), items));
  assert.equal(mailCheckText(none), 'The graph returns 0 of 3 emails so far. A new mail archive usually reaches the graph in about 5 minutes. Check again in a minute or two.');
  const broken = mailCheckResult(items, await mailCheckRuns(async (op, q, v) => (v.queryParams.issueAri.endsWith('10012') ? { errors: [{ message: 'boom' }] } : page([msg(v.queryParams.issueAri, `${FIXTURE_SOURCE}:x`)])), items));
  assert.equal(mailCheckText(broken), 'The graph returns 2 of 3 emails. 1 of 3 mail queries failed: boom');
  assert.equal(mailCheckText(mailCheckResult([], [])), 'There is nothing to check yet: the demo work items the emails are tied to are not on this site. Press Build the demo agency first.');
  assert.equal(mailCheckText({ error: 'timed out' }), "The mail check didn't run: timed out. Press Check the mail archive again.");
  assert.match(mailCheckText(null), /^The mail check didn't run: the call did not return\./);
  const one = mailCheckResult(items.slice(0, 1), await mailCheckRuns(async () => page([msg(1, `${FIXTURE_SOURCE}:x`)]), items.slice(0, 1)));
  assert.equal(mailCheckText(one), 'The graph returns 1 of 1 email, on PWIT-11. Press Search the graph on the sample request to see them.');
});

test('Your run: the email line counts what the last graph search found, and is left out when the caller has no mail state', () => {
  const base = { key: 'REC-1', ruleOk: true };
  const last = l => l.at(-1);
  assert.equal(journeyLines({ ...base, ledger: null }).length, 6, 'callers that pass no mail state get the six lines they had');
  assert.deepEqual(last(journeyLines({ ...base, ledger: null, mail: { connections: 0 } })),
    { done: false, text: 'Email found through the graph: not connected. This part is optional: see the Mail archive row above.' });
  assert.deepEqual(last(journeyLines({ ...base, ledger: { runs: [{ coverage: {} }], records: {} }, mail: { connections: 1 } })),
    { done: false, text: 'Email found through the graph: not yet. A mail archive is connected. Press Search the graph on REC-1.' });
  const ran = kept => ({ runs: [{ coverage: {} }, { coverage: { mail: { archives: 1, kept } } }], records: {} });
  assert.deepEqual(last(journeyLines({ ...base, ledger: ran(3), mail: { connections: 1 } })), { done: true, text: 'Email found through the graph: 3 on REC-1.' });
  assert.deepEqual(last(journeyLines({ ...base, ledger: ran(0), mail: { connections: 1 } })),
    { done: false, text: 'Email found through the graph: 0 on REC-1. A new mail archive usually reaches the graph in about 5 minutes. Press Search the graph on REC-1 again.' });
  assert.equal(journeyLines({ key: null, mail: { connections: 0 } }).length, 1, 'before Build there is still one line');
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /journeyLines\(\{[^\n]*mail: \{ connections: \(connections \|\| \[\]\)\.length \}/, 'the journey resolver passes the connector\'s list');
});

test('the panel\'s coverage box says where to go while no mail archive is connected, and nowhere else does', () => {
  const lines = ['Searched as you.', ...emailLines(null)];
  assert.deepEqual(panelCoverage(lines, 0), ['Searched as you.',
    'Email: not searched. No mail archive is connected on this site (see the setup page). Shared drives and paper: not searched, because Silcrow can\'t reach them. Track them as collection tasks below.']);
  assert.deepEqual(panelCoverage(lines, 1), lines, 'connected, but the last search ran before: the plain line');
  const searched = emailLines({ archives: 1, kept: 3, threads: 3, failed: 0, walks: 6 });
  assert.deepEqual(panelCoverage(searched, 0), searched);
  // The search record page, the exhibit and the appeal note call coverageLines, which never carries the pointer.
  assert.ok(!coverageLines({ workItems: 0, pages: 0, unreadable: [], notSearched: [] }).some(l => l.includes('setup page')));
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.equal(index.split('panelCoverage(').length - 1, 1, 'used once, in the panel view');
  for (const f of ['logpage.js', 'exhibit.js', 'appeal.js', 'letter.js']) assert.ok(!readFileSync(new URL(`../src/ledger/${f}`, import.meta.url), 'utf8').includes('panelCoverage'), f);
});

test('the setup page shows the row, its steps, the check and its answer', () => {
  const ui = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(ui, /<Row title=\{MAIL_TITLE\} row=\{mailRow\} \/>/);
  assert.match(ui, /mailRow\.steps && MAIL_STEPS\.map/);
  assert.match(ui, /mailRow\.steps && <Text>\{MAIL_NEEDS_ROVO\}<\/Text>/);
  assert.match(ui, />Check the mail archive<\/Button>/);
  assert.match(ui, /off: \['default', 'Not connected'\], on: \['success', 'Connected'\]/);
  assert.match(ui, /r\?\.graphRefused\) r = mailCheckResult\(r\.items, await mailCheckRuns\(browserTg, r\.items\)\)/, 'a refused server hands the walks to the browser');
  // The row is optional: it is not one of the rows the progress bar and the ready banner count.
  assert.doesNotMatch(ui.slice(ui.indexOf('const list = ['), ui.indexOf('const progress =')), /mail/i);
});
