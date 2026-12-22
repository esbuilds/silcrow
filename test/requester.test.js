import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { requesterView, REQUESTER_FIELDS } from '../src/ledger/requester.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({
  pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', workItemSummary: 'Retime signals on the Main corridor', via: 'content_link' }],
});
const run = { at: '2026-11-30T15:00:00.000Z', ms: 900, queries: [{ opName: 'assignedToLinkingPages', params: { userId: 'ari:cloud:identity::user/acc-cassi' }, custodian: 'Cassi Owens', rows: 3, errors: [] }], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
// Received Monday 2026-11-30 (the ticket says 2026-12-01, to show which one wins once the clerk logs it).
const REQUEST = { ok: true, status: 200, json: { issueKey: 'REC-1', createdDate: { epochMillis: Date.parse('2026-12-01T15:00:00Z'), iso8601: '2026-12-01T10:00:00-0500' } } };

// Everything a clerk writes, so the test can prove none of it reaches the requester.
const SECRETS = ['Corridor retiming field notes', 'Complaint reply draft, 5th and Main', 'Badge printer vendor notes', 'Main Street signal timing plan',
  'Cassi Owens', 'acc-cassi', 'PWIT-11', 'Retime signals', 'Field notes on the corridor', 'Names a private driver', 'Dolores Whitfield',
  'A preliminary draft', 'Lunch schedule', 'Backup tapes are offsite', 'Asked by phone', 'Main Street signal timing', 'wiki/pages', '61.878'];

function full() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-11-30', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' } });
  l = mergeRun(l, run, [cand('1', 'Corridor retiming field notes'), cand('2', 'Complaint reply draft, 5th and Main'), cand('3', 'Badge printer vendor notes'), cand('5', 'Witness list')]);
  l = mergeKeywordHits(l, [{ ...cand('4', 'Main Street signal timing plan'), paths: undefined }]);
  l = setRelevance(l, ari('1'), true, 'Field notes on the corridor');
  l = setDisclosure(l, ari('1'), true, '61.878(1)(a)', 'Names a private driver.', ['Dolores Whitfield']);
  l = setRelevance(l, ari('2'), true, 'Reply to a complaint');
  l = setDisclosure(l, ari('2'), false, '61.878(1)(i)', 'A preliminary draft not adopted as final action.');
  l = setRelevance(l, ari('3'), false, 'Lunch schedule');
  l = setRelevance(l, ari('4'), true, 'The plan itself');
  l = setDisclosure(l, ari('4'), true);
  l = setRelevance(l, ari('5'), true, 'Witness list for the crash');
  l = setDisclosure(l, ari('5'), true);
  return {
    ...l,
    delay: { explanation: 'Backup tapes are offsite.', availableOn: '2026-12-20' },
    collectionTasks: [{ source: 'Email', status: 'Collected', note: 'Asked by phone' }],
    suggestions: { people: [{ name: 'Cassi Owens', accountId: 'acc-cassi', workItems: [{ key: 'PWIT-11', relations: ['assigned'] }] }] },
  };
}
const sent = l => ({ ...l, responded: { at: '2026-12-03T16:00:00.000Z', logPageUrl: 'https://x/wiki/pages/900', logPageId: '900', ledgerHash: ledgerHash(l), files: [{ name: 'REC-1 - Corridor retiming field notes.html', sha256: 'ab'.repeat(32) }] } });

test('the requester view of a full ledger contains only received, due, status, counts and hash prefix', () => {
  const l = sent(full());
  const v = requesterView(REQUEST, l);
  assert.deepEqual(Object.keys(v).sort(), [...REQUESTER_FIELDS].sort());
  assert.deepEqual(REQUESTER_FIELDS, ['received', 'due', 'dueIfAfterHours', 'status', 'counts', 'hash', 'notice', 'jurisdiction']);
  assert.deepEqual(v, {
    received: '2026-11-30', due: '2026-12-07', dueIfAfterHours: null, status: { state: 'answered', on: '2026-12-03' },
    counts: { released: 2, redacted: 1, withheld: 1 }, hash: ledgerHash(full()).slice(0, 16), notice: null, jurisdiction: 'ky',
  });
  const out = JSON.stringify(v);
  for (const s of SECRETS) assert.ok(!out.includes(s), `requester view leaks "${s}"`);
});

test('the hash is the one the letter carried, even if the stored record changed after the send', () => {
  const l = sent(full());
  const changed = { ...setDisclosure({ ...l, responded: undefined }, ari('2'), true), responded: l.responded }; // an edit made outside the app
  assert.equal(requesterView(REQUEST, changed).hash, l.responded.ledgerHash.slice(0, 16));
});

test('no ledger yields the not-logged message, counted from the ticket date', () => {
  assert.deepEqual(requesterView(REQUEST, null), { received: '2026-12-01', due: '2026-12-08', dueIfAfterHours: '2026-12-09', status: { state: 'not-started', on: null }, counts: null, hash: null, notice: null, jurisdiction: 'ky' });
});

test('outside the service project setup built, a request with no ledger shows nothing, and docket estimates stay home', () => {
  assert.deepEqual(requesterView(REQUEST, null, false), {}, 'a help desk ticket elsewhere gets no "records request" panel');
  assert.equal(requesterView(REQUEST, null, true).status.state, 'not-started');
  const src = readFileSync(new URL('../src/requester.js', import.meta.url), 'utf8');
  assert.match(src, /requesterView\(request, ledger \?\? null, issueKey\?\.split\('-'\)\[0\] === seed\?\.target\?\.jsmProjectKey, new Date\(\)\.toISOString\(\), jurisdiction\(site \|\| DEFAULT_JURISDICTION\)\)/);
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /notStarted: known \? notStarted\.json\.issues \|\| \[\] : \[\]/, 'the docket lists unstarted tickets only in the known project');
});

test('a saved scope shows the clerk\'s received date and the due date, nothing decided', () => {
  const v = requesterView(REQUEST, full());
  assert.deepEqual(v, { received: '2026-11-30', due: '2026-12-07', dueIfAfterHours: null, status: { state: 'in-progress', on: null }, counts: null, hash: null, notice: null, jurisdiction: 'ky' });
});

// Overdue: the first business day after the due date, never the due date itself, never a weekend after it.
test('an unanswered request reads as overdue only from the first business day after its due date', () => {
  const l = full(); // received Mon Nov 30, due Mon Dec 7 (no holidays in the window)
  const at = iso => requesterView(REQUEST, l, true, iso).status;
  assert.equal(at('2026-12-07T15:00:00Z').state, 'in-progress', 'the due date itself is not overdue');
  assert.deepEqual(at('2026-12-08T15:00:00Z'), { state: 'overdue', on: null, by: '2026-12-07' }, 'Tuesday, the business day after');
  // Friday received, due the Friday after: Saturday is not overdue; Monday is.
  const fri = { ...full(), received: '2026-12-04' }; // due Fri Dec 11
  assert.equal(requesterView(REQUEST, fri, true, '2026-12-12T15:00:00Z').status.state, 'in-progress', 'Saturday');
  assert.equal(requesterView(REQUEST, fri, true, '2026-12-14T15:00:00Z').status.state, 'overdue', 'Monday');
});

test('no overdue state without a clock time, once answered, or for a request not yet logged', () => {
  assert.equal(requesterView(REQUEST, full(), true).status.state, 'in-progress', 'no nowIso, no overdue');
  assert.equal(requesterView(REQUEST, sent(full()), true, '2027-01-20T15:00:00Z').status.state, 'answered');
  assert.equal(requesterView(REQUEST, null, true, '2027-01-20T15:00:00Z').status.state, 'not-started');
});

test('after a delay notice, the promised date is the deadline the requester holds the agency to', () => {
  const l = { ...full(), delayNotice: { at: '2026-12-03T16:00:00.000Z', ground: 'in storage', explanation: 'Backup tapes are offsite.', availableOn: '2026-12-20', commentId: '77' } };
  const v = requesterView(REQUEST, l, true, '2026-12-07T15:00:00Z');
  assert.deepEqual(v.notice, { on: '2026-12-03', promised: '2026-12-20' }, 'the notice line: the day it went out and the promised date');
  assert.equal(v.status.state, 'in-progress', 'the statutory due date has passed but the promise has not');
  assert.deepEqual(requesterView(REQUEST, l, true, '2026-12-22T15:00:00Z').status, { state: 'overdue', on: null, by: '2026-12-20' });
  const out = JSON.stringify(requesterView(REQUEST, l, true, '2026-12-22T15:00:00Z'));
  assert.ok(!out.includes('offsite') && !out.includes('in storage') && !out.includes('77'), 'ground, explanation and comment id stay out');
});

test('a promised date with no delay notice sent is not shown to the requester', () => {
  assert.equal(requesterView(REQUEST, full(), true, '2026-12-22T15:00:00Z').notice, null);
});

test('a failed request read yields an empty view', () => {
  assert.deepEqual(requesterView({ ok: false, status: 403, json: {} }, sent(full())), {});
  assert.deepEqual(requesterView(undefined, sent(full())), {});
  assert.deepEqual(requesterView({ ok: true, status: 200, json: { issueKey: 'REC-9' } }, sent(full())), {}, 'a ledger for another request is never shown');
});

// The portal module runs for customers. It must never reach the clerk's resolver (decide, respond, ...).
test('the portal module has its own function, with one resolver definition, for customers only', () => {
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  const block = name => { const i = m.indexOf(`  ${name}:\n`); assert.notEqual(i, -1, `${name} missing`); return m.slice(i, m.slice(i + 3).search(/\n  \S/) + i + 4); }; // through the newline before the next module
  const fnOf = b => b.match(/function: (\S+)/)[1];
  const portal = block('jiraServiceManagement:portalRequestDetailPanel'), panel = block('jira:issuePanel');
  assert.equal(fnOf(portal), 'requester-resolver');
  assert.notEqual(fnOf(portal), fnOf(panel));
  assert.match(portal, /unlicensedAccess:\n\s+- customer\n/);
  assert.ok(!/- (anonymous|unlicensed)\b/.test(portal));
  assert.match(m, /- key: requester-resolver\n\s+handler: requester\.handler\n/);
  assert.equal((m.match(/function: requester-resolver/g) || []).length, 1, 'no other module uses the requester function');
  const src = readFileSync(new URL('../src/requester.js', import.meta.url), 'utf8');
  assert.deepEqual([...src.matchAll(/resolver\.define\('([^']+)'/g)].map(x => x[1]), ['requesterView']);
  assert.ok(!/from '\.\/index\.js'/.test(src), 'never imports the clerk resolver');
  assert.ok(!/payload/.test(src.replace(/\/\/.*$/gm, '')), 'the request key comes from the context, never the payload');
});

test('the manifest asks for both request type scopes', () => {
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  for (const s of ['read:requesttype:jira-service-management', 'write:requesttype:jira-service-management']) assert.match(m, new RegExp(`- ${s}\\n`));
});

import { intakeDue } from '../src/ledger/requester.js';
test('clock at intake: today\'s due date, plus the after-hours date only when it differs', () => {
  // Monday 10am Eastern: due the next Monday; arriving after hours, Tuesday is day zero.
  assert.deepEqual(intakeDue('2026-12-07T15:00:00Z'), { today: '2026-12-07', due: '2026-12-14', dueIfAfterHours: '2026-12-15' });
  // Friday: due the next Friday; after hours, Monday is day zero.
  assert.deepEqual(intakeDue('2026-12-11T15:00:00Z'), { today: '2026-12-11', due: '2026-12-18', dueIfAfterHours: '2026-12-21' });
  // Saturday is already after hours: one date.
  assert.deepEqual(intakeDue('2026-12-12T15:00:00Z'), { today: '2026-12-12', due: '2026-12-21', dueIfAfterHours: null });
  // 11pm Eastern Friday is still Friday in Kentucky's eastern time, though UTC says Saturday.
  assert.equal(intakeDue('2026-12-12T04:00:00Z').today, '2026-12-11');
});
