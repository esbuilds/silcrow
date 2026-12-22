import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderAppeal, APPEAL_HEADING, APPEAL_FOOTER } from '../src/ledger/appeal.js';

// A realistic answered request: two custodians, a keyword phrase, one graph run with a query that was not
// searched, a keyword run, a withheld record, a redacted release, a released record, and records that were
// never responsive or never decided, which the note must not name.
const fixture = (over = {}) => ({
  requestKey: 'REC-7', received: '2026-11-16', receivedAfterHours: false,
  scope: {
    custodians: [{ name: 'Dana Ruiz', accountId: 'acc-dana' }, { name: 'Sam Okafor', accountId: 'acc-sam' }],
    from: '2026-09-01', to: '2026-11-13', keywordPhrase: 'signal timing',
  },
  runs: [{
    at: '2026-11-17T14:02:00.000Z',
    queries: [
      { opName: 'atlassianUserAssignedJiraWorkItems', custodian: 'Dana Ruiz', params: {}, rows: 12, errors: [] },
      { opName: 'reportedToLinkingPages', custodian: 'Sam Okafor', params: {}, rows: 0, errors: ['GRAPH_DOWN'] },
    ],
    coverage: { workItems: 19, unreadable: [], unresolvedLinks: 1, outOfWindow: 2, notSearched: [{ query: 'reportedToLinkingPages', custodian: 'Sam Okafor', errors: ['GRAPH_DOWN'] }] },
  }],
  keywordRun: { at: '2026-11-17T14:05:00.000Z', cql: 'text ~ "signal timing" AND type = page', hits: 4 },
  records: {
    'ari:signal-1': { candidate: { pageAri: 'ari:signal-1', pageId: '101', title: 'Main Street signal timing', webUrl: 'https://example.atlassian.net/wiki/x/1', paths: [{ custodian: 'Dana Ruiz', relation: 'assigned', workItemKey: 'PWIT-12', via: 'content_link' }] }, keyword: true, stillFound: true, relevance: { responsive: true, reason: 'Names the corridor' }, disclosure: { release: true } },
    'ari:vendor-2': { candidate: { pageAri: 'ari:vendor-2', pageId: '102', title: 'Signal cabinet vendor quote', webUrl: 'https://example.atlassian.net/wiki/x/2', paths: [{ custodian: 'Sam Okafor', relation: 'reported', workItemKey: 'PWIT-19', via: 'content_link' }] }, keyword: false, stillFound: true, relevance: { responsive: true, reason: 'Same contract' }, disclosure: { release: false, exemptionId: '61.878(1)(c)1', explanation: 'Vendor pricing that would give competitors an advantage.' } },
    'ari:drafts-3': { candidate: { pageAri: 'ari:drafts-3', pageId: '103', title: '5th and Main drafting notes', webUrl: 'https://example.atlassian.net/wiki/x/3', paths: [{ custodian: 'Dana Ruiz', relation: 'assigned', workItemKey: 'PWIT-12', via: 'content_link' }] }, keyword: true, stillFound: true, relevance: { responsive: true, reason: 'Same corridor' }, disclosure: { release: true, redactions: ['draft cost estimate'], exemptionId: '61.878(1)(i)', explanation: 'Preliminary drafts, redacted where the estimate appears.' } },
    'ari:lunch-4': { candidate: { pageAri: 'ari:lunch-4', pageId: '104', title: 'Team lunch order', webUrl: 'https://example.atlassian.net/wiki/x/4', paths: [] }, keyword: false, stillFound: true, relevance: { responsive: false, reason: 'Not about signals' }, disclosure: null },
    'ari:memo-5': { candidate: { pageAri: 'ari:memo-5', pageId: '105', title: 'Undecided budget memo', webUrl: 'https://example.atlassian.net/wiki/x/5', paths: [] }, keyword: true, stillFound: true, relevance: null, disclosure: null },
  },
  delay: null,
  collectionTasks: [{ source: 'Email', status: 'Not collected' }, { source: 'Paper files', status: 'Not collected' }],
  responded: {
    at: '2026-11-20T18:00:00.000Z',
    logPageUrl: 'https://example.atlassian.net/wiki/spaces/PW/pages/9001',
    ledgerHash: 'c4f0a9d2e7b13a58c6d904f1e2a7b3c8d5e6f7a8b9c0d1e2f3a4b5c6d7e8f901',
    commentId: '10042', resolved: true,
  },
  ...over,
});

const delayed = () => fixture({
  delay: { explanation: 'The drafts are in storage at the district office and must be retrieved.', availableOn: '2026-12-02' },
  delivered: { at: '2026-12-02T16:00:00.000Z', by: 'acc-clerk' },
});

test('the note opens with the heading and closes with the footer', () => {
  const lines = renderAppeal(fixture()).split('\n');
  assert.equal(lines[0], 'Response to the Attorney General, 40 KAR 1:030 section 2');
  assert.equal(APPEAL_HEADING, lines[0]);
  assert.equal(lines.at(-1), 'Under KRS 61.880(2), the Attorney General decides within 20 days, not counting weekends and legal holidays, and may extend that by up to 30 more work days. The burden of proof rests with the agency. Review before sending to the Attorney General.');
  assert.equal(APPEAL_FOOTER, lines.at(-1));
});

test('sections come in order: timeline, how we searched, withheld and redacted records, then the log and hash', () => {
  const t = renderAppeal(fixture());
  const at = s => t.indexOf(s);
  assert.ok(at('\nTimeline\n') > 0);
  assert.ok(at('\nHow we searched\n') > at('\nTimeline\n'));
  assert.ok(at('\nWithheld and redacted records\n') > at('\nHow we searched\n'));
  assert.ok(at('Production log page: https://example.atlassian.net/wiki/spaces/PW/pages/9001') > at('\nWithheld and redacted records\n'));
  assert.ok(at('Search record hash: c4f0a9d2') > at('Production log page:'));
});

test('the timeline has the received, due, answered dates and no delay line without a delay', () => {
  const t = renderAppeal(fixture());
  assert.match(t, /- Received 2026-11-16\./);
  assert.match(t, /- Decision due 2026-11-23 under KRS 61\.880\(1\)\./);
  assert.match(t, /- Answered 2026-11-20\./);
  assert.ok(!/Delay under KRS 61\.872/.test(t));
});

test('a delay shows its explanation, the promised date and the delivered date', () => {
  const t = renderAppeal(delayed());
  assert.match(t, /- Delay under KRS 61\.872\(5\): The drafts are in storage/);
  assert.match(t, /- Records promised for 2026-12-02\./);
  assert.match(t, /- Delayed records delivered 2026-12-02\./);
});

test('a delay not yet marked delivered says so', () => {
  const t = renderAppeal(fixture({ delay: { explanation: 'In storage.', availableOn: '2026-12-02' } }));
  assert.match(t, /- Delayed records not yet marked delivered\./);
  assert.ok(!/delivered 2026-/.test(t));
});

test('how we searched names the custodians, range, phrase, both runs and the coverage, including Not searched', () => {
  const t = renderAppeal(fixture());
  assert.match(t, /- Custodians: Dana Ruiz, Sam Okafor\./);
  assert.match(t, /- Date range 2026-09-01 to 2026-11-13\./);
  assert.match(t, /- Keyword phrase: signal timing\./);
  assert.match(t, /- Graph search 2026-11-17 14:02 UTC: 2 queries\./);
  assert.match(t, /- Keyword search 2026-11-17 14:05 UTC: text ~ "signal timing" AND type = page, 4 hits\./);
  assert.match(t, /- Coverage of the last search:/);
  assert.match(t, /- Not searched: pages linked from work items Sam Okafor reported/);
  assert.match(t, /- Email: not searched, because no mail archive is connected\. Shared drives and paper: not searched, because Silcrow can't reach them\./);
  assert.match(t, /- Collection task Email: Not collected\./);
});

test('each withheld or redacted record gets its exemption and explanation', () => {
  const t = renderAppeal(fixture());
  assert.match(t, /- Signal cabinet vendor quote\. Withheld under KRS 61\.878\(1\)\(c\)1\.: Vendor pricing that would give competitors an advantage\./);
  assert.match(t, /- 5th and Main drafting notes\. Released with redactions under KRS 61\.878\(1\)\(i\): Preliminary drafts, redacted where the estimate appears\./);
});

test('nothing that is not in the ledger reaches the note', () => {
  const l = fixture();
  const t = renderAppeal(l);
  const stored = JSON.stringify(l);
  // Records that were never responsive, or never decided, are not named.
  assert.ok(!t.includes('Team lunch order'));
  assert.ok(!t.includes('Undecided budget memo'));
  // Every date in the note appears in the ledger, except the statutory due date computed from the received date.
  const dates = new Set([...t.matchAll(/\d{4}-\d{2}-\d{2}/g)].map(m => m[0]));
  const notInLedger = [...dates].filter(d => !stored.includes(d));
  assert.deepEqual(notInLedger, ['2026-11-23']);
  // Printed house style: no em dashes, no exclamation marks, no leaked undefined or null values.
  assert.ok(!/[—!]/.test(t));
  assert.ok(!/undefined|null/.test(t));
});

test('no search record hash or log page means no line for them, and it still renders', () => {
  const l = fixture();
  delete l.responded.logPageUrl;
  delete l.responded.ledgerHash;
  const t = renderAppeal(l);
  assert.ok(!t.includes('Production log page'));
  assert.ok(!t.includes('Search record hash'));
  assert.equal(t.split('\n').at(-1), APPEAL_FOOTER);
});

test('a request with no withheld or redacted record says so', () => {
  const l = fixture();
  delete l.records['ari:vendor-2'];
  delete l.records['ari:drafts-3'];
  const t = renderAppeal(l);
  assert.match(t, /Withheld and redacted records\n- None\./);
});

test('the note cannot be written before the response is sent', () => {
  const l = fixture();
  delete l.responded;
  assert.throws(() => renderAppeal(l), /Send the response first/);
});
