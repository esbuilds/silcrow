// F2: the delay notice under KRS 61.872(5). Its text, its send guard, the explanation check, the Delay form's
// save, the docket rows it leaves behind, and what the letter, log page and appeal note say about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { delayNoticeText, delayNoticeError, isWeakExplanation, setDelayFor, clearDelayNoticeSending, unfinishedDelayNotice, WEAK_WARNING, GROUNDS } from '../src/ledger/delaynotice.js';
import { docketRows, markDelivered } from '../src/ledger/docket.js';
import { ledgerHash } from '../src/ledger/state.js';
import { renderLetter } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { renderAppeal } from '../src/ledger/appeal.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const AGENCY = 'City of Ashford, Kentucky, Public Works IT (fictional)';
const H = new Set(KY_HOLIDAYS.dates);
const EXPLANATION = 'The 2019 board minutes are in a sealed box at the county archive, and pulling them needs an off-site pickup scheduled for Dec 3.';
const DELAY = { ground: 'in storage', explanation: EXPLANATION, availableOn: '2026-12-09' };
const rec = (responsive, disclosure = null, relevance = true) => ({
  candidate: { title: 'Signal timing memo', pageAri: 'p1', pageId: '1', webUrl: 'https://example.atlassian.net/wiki/x', paths: [] },
  relevance: relevance ? { responsive, reason: 'on topic' } : null, disclosure, stillFound: true,
});
// A search has run, one record is decided and released, the delay is saved. Not sent.
const open = (extra = {}) => ({
  requestKey: 'REC-7', received: '2026-11-16', scope: { custodians: [{ name: 'Dana Ortiz', accountId: 'acc-1' }], from: '2026-01-01', to: '2026-11-16', keywordPhrase: 'signal' },
  runs: [{ at: '2026-11-17T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 0, unreadable: [], notSearched: [], crosscheck: [] } }], collectionTasks: [],
  records: { p1: rec(true, { release: true }) }, delay: DELAY, ...extra,
});
const NOTICE = { at: '2026-11-20T18:00:00.000Z', ground: 'in storage', explanation: EXPLANATION, availableOn: '2026-12-09', commentId: '10042' };
const sentNotice = (extra = {}) => open({ delayNotice: NOTICE, ...extra });

// ---------- the notice text ----------
test('the notice carries the agency, request, ground, explanation, promised date, received date and five-day date', () => {
  const t = delayNoticeText(sentNotice(), AGENCY);
  assert.ok(t.startsWith(`${AGENCY}\nDelay notice for open records request REC-7\n`));
  assert.ok(t.includes('This notice is issued on 2026-11-20.'));
  assert.ok(t.includes('We received your request on 2026-11-16. KRS 61.880(1) gives the agency five business days, ending 2026-11-23, to decide whether to comply.'));
  assert.ok(t.includes('Ground under KRS 61.872(5): the records are in storage.'));
  assert.ok(t.includes(`Explanation: ${EXPLANATION}`));
  assert.ok(t.includes('The records will be available on 2026-12-09.'));
});

test('the notice has no em dashes, no exclamation marks and no emojis', () => {
  const t = delayNoticeText(sentNotice(), AGENCY);
  assert.equal(/—|–/.test(t), false);
  assert.equal(t.includes('!'), false);
  assert.equal(/\p{Extended_Pictographic}/u.test(t), false);
});

test('a received-after-hours request gives the after-hours wording in the notice', () => {
  const t = delayNoticeText(sentNotice({ receivedAfterHours: true }), AGENCY);
  assert.ok(t.includes('We received your request on 2026-11-16, after business hours.'));
});

// ---------- the guard ----------
const DELAY_OK = { ground: 'in active use', explanation: EXPLANATION, availableOn: '2026-12-09' };

test('the guard allows a notice once a search exists and ground, explanation and date are filled', () => {
  assert.equal(delayNoticeError(open({ delay: null }), DELAY_OK), null);
});

test('the guard refuses a second notice, and says when the first went out', () => {
  assert.equal(delayNoticeError(sentNotice(), DELAY_OK), 'A delay notice was already sent on 2026-11-20. One notice per request.');
});

test('the guard refuses while a response is being sent or after one was sent', () => {
  assert.equal(delayNoticeError(open({ sending: { at: 'x', by: 'y' } }), DELAY_OK), 'A response is being sent.');
  assert.match(delayNoticeError(open({ responded: { at: '2026-11-25T10:00:00.000Z' } }), DELAY_OK), /^A response was already sent\./);
});

test('the guard refuses an unfinished notice (a press during a timeout) until it is cleared', () => {
  const stuck = open({ delay: null, sendingDelay: { at: '2026-11-20T18:00:00.000Z', by: 'acc-1' } });
  assert.equal(delayNoticeError(stuck, DELAY_OK), "A delay notice started at 2026-11-20 18:00 UTC and didn't finish. Check the request's comments before sending again.");
  assert.equal(unfinishedDelayNotice(stuck), delayNoticeError(stuck, DELAY_OK));
  const cleared = clearDelayNoticeSending(stuck);
  assert.equal(cleared.sendingDelay, undefined);
  assert.equal(delayNoticeError(cleared, DELAY_OK), null);
  assert.throws(() => clearDelayNoticeSending(open()), /no unfinished delay notice/);
});

test('the guard needs a search, a ground, an explanation and a date', () => {
  assert.equal(delayNoticeError(open({ runs: [] }), DELAY_OK), 'Run a search before sending a delay notice.');
  assert.match(delayNoticeError(open({ delay: null }), { ...DELAY_OK, ground: undefined }), /Choose the ground under KRS 61\.872\(5\)/);
  assert.equal(delayNoticeError(open({ delay: null }), { ...DELAY_OK, explanation: '   ' }), 'A delay notice needs a detailed explanation (KRS 61.872(5)).');
  assert.equal(delayNoticeError(open({ delay: null }), { ...DELAY_OK, availableOn: null }), 'A delay notice needs the earliest date the records will be available (KRS 61.872(5)).');
});

// ---------- the Delay form's save ----------
test('the Delay form requires one of the three grounds, and stores the ground with the delay', () => {
  assert.deepEqual(GROUNDS.map(g => g.value), ['in active use', 'in storage', 'not otherwise available']);
  assert.throws(() => setDelayFor(open({ delay: null }), { explanation: 'x', availableOn: '2026-12-09' }), /Choose the ground/);
  const saved = setDelayFor(open({ delay: null }), { ground: 'not otherwise available', explanation: '  Sealed box.  ', availableOn: '2026-12-09' });
  assert.deepEqual(saved.delay, { explanation: 'Sealed box.', availableOn: '2026-12-09', ground: 'not otherwise available' });
  assert.equal(setDelayFor(open(), null).delay, null);
});

test('once a notice is out, the delay cannot change or be removed', () => {
  assert.throws(() => setDelayFor(sentNotice(), DELAY_OK), /stay as sent/);
  assert.throws(() => setDelayFor(sentNotice(), null), /stay as sent/);
  assert.throws(() => setDelayFor(open({ responded: { at: '2026-11-25T10:00:00.000Z' } }), DELAY_OK), /already sent/);
});

// ---------- the explanation check ----------
test('a short explanation, or one that restates the statute and processing words, is weak', () => {
  assert.equal(isWeakExplanation('records must be reviewed and redacted'), true);
  assert.equal(isWeakExplanation('Records must be gathered, reviewed and redacted before they can be released.'), true);
  assert.equal(isWeakExplanation('Reviewing the records.'), true);
  assert.equal(isWeakExplanation('Records are in active use, in storage, or not otherwise available under KRS 61.872(5).'), true);
});

test('a detailed explanation is not weak, and an empty one is left to the required check', () => {
  assert.equal(isWeakExplanation(EXPLANATION), false);
  assert.equal(isWeakExplanation(''), false);
  assert.equal(isWeakExplanation('   '), false);
});

test('the weak-explanation warning reads as the panel shows it', () => {
  assert.equal(WEAK_WARNING, 'The Attorney General has held that this is not a detailed explanation (25-ORD-169). Say what makes these records unavailable.');
});

// ---------- the search record hash ----------
test('ledgerHash of an existing sent ledger is unchanged (pinned from the code before F2)', () => {
  const sentBefore = {
    requestKey: 'REC-7', received: '2026-11-16', scope: { custodians: [{ name: 'A', accountId: 'acc-1' }], from: '2026-01-01', to: '2026-11-16', keywordPhrase: 'signal' },
    runs: [], collectionTasks: [], records: { p1: { candidate: { title: 'Signal timing', paths: [] }, relevance: { responsive: true, reason: 'on topic' }, disclosure: { release: true } } },
    delay: { explanation: 'The drafts are in storage at the district office.', availableOn: '2026-12-02' }, responded: { at: '2026-11-20T18:00:00.000Z' },
  };
  assert.equal(ledgerHash(sentBefore), '08c8e732408f9136ea4c6917122568011dbb2a22885a799bd9c592908602c8a3');
  // The new top-level delayNotice and delivered fields sit outside the hash.
  assert.equal(ledgerHash({ ...sentBefore, delayNotice: NOTICE, delivered: { at: '2026-12-02T16:00:00.000Z', by: 'acc-1' } }), ledgerHash(sentBefore));
});

// ---------- the docket ----------
const issue = (key, created, done = false) => ({ key, fields: { summary: `Public records request ${key}`, created, status: { statusCategory: { key: done ? 'done' : 'indeterminate' } } } });
const docket = (ledgers, today, keys = Object.keys(ledgers)) => docketRows({
  withDue: keys.map(k => issue(k, '2026-11-16T15:00:00Z')), notStarted: [], ledgers, today, holidays: H,
}).rows;
const byKey = (rows, key) => rows.find(r => r.key === key);

test('a notice sent on time keeps the request on the docket against the promised date, not the statutory clock', () => {
  // Received Nov 16, five business days end Nov 23. Notice Nov 20. Today Nov 24 is past Nov 23.
  const rows = docket({ 'REC-7': open({ delayNotice: NOTICE }) }, '2026-11-24');
  const r = byKey(rows, 'REC-7');
  assert.equal(r.state, 'promised');
  assert.equal(r.due, '2026-12-09');
  assert.equal(r.delayed.noticed, '2026-11-20');
  assert.equal(r.delayed.late, false);
  assert.equal(r.delayed.missed, false);
});

test('a notice sent after the five-day date is shown as late', () => {
  const late = { ...NOTICE, at: '2026-11-24T18:00:00.000Z' };
  const r = byKey(docket({ 'REC-7': open({ delayNotice: late }) }, '2026-11-25'), 'REC-7');
  assert.equal(r.delayed.noticed, '2026-11-24');
  assert.equal(r.delayed.late, true);
  assert.equal(r.delayed.due, '2026-11-23');
});

test('a notice on the five-day date itself is on time', () => {
  const onDue = { ...NOTICE, at: '2026-11-23T18:00:00.000Z' };
  assert.equal(byKey(docket({ 'REC-7': open({ delayNotice: onDue }) }, '2026-11-24'), 'REC-7').delayed.late, false);
});

test('a promised date that passes with no response is flagged as missed', () => {
  const r = byKey(docket({ 'REC-7': open({ delayNotice: NOTICE }) }, '2026-12-10'), 'REC-7');
  assert.equal(r.state, 'promise-missed');
  assert.equal(r.delayed.missed, true);
});

test('with no notice, a request past its five-day date is still overdue', () => {
  const r = byKey(docket({ 'REC-7': open({ delay: null }) }, '2026-11-24'), 'REC-7');
  assert.equal(r.state, 'overdue');
  assert.equal(r.delayed, undefined);
});

test('a request answered after a notice is still tracked against the promise, with the answer date', () => {
  const responded = open({ delayNotice: NOTICE, responded: { at: '2026-12-01T18:00:00.000Z', logPageUrl: 'x', ledgerHash: 'b'.repeat(64) } });
  const r = byKey(docket({ 'REC-7': responded }, '2026-12-03'), 'REC-7');
  assert.equal(r.delayed.answered, '2026-12-01');
  assert.equal(r.delayed.noticed, undefined);
  // Once the records are delivered, the request leaves the open docket.
  const delivered = markDelivered(responded, 'acc-1', '2026-12-08T16:00:00.000Z');
  assert.deepEqual(docket({ 'REC-7': delivered }, '2026-12-09', []), []);
});

// ---------- the letter, the log page and the appeal note ----------
const decidedWith = extra => open({ delayNotice: NOTICE, responded: undefined, ...extra });

test('the letter says the notice went out on its date and does not repeat the explanation', () => {
  const t = renderLetter(decidedWith(), { agency: AGENCY, today: '2026-12-01', files: [] });
  assert.ok(t.includes('Delay (KRS 61.872(5)): A delay notice was sent on 2026-11-20. The records will be available on 2026-12-09.'));
  assert.equal(t.includes(EXPLANATION), false);
});

test('without a notice the letter keeps the delay text it always had', () => {
  const t = renderLetter(open({ delay: { ground: 'in storage', explanation: 'Backup tapes are offsite.', availableOn: '2026-04-30' } }), { agency: AGENCY, today: '2026-12-01', files: [] });
  assert.ok(t.includes('Delay (KRS 61.872(5)): Backup tapes are offsite. The records will be available on 2026-04-30.'));
});

test('the log page lists the notice with its date and its text', () => {
  const html = renderLogPage(decidedWith(), { agency: AGENCY, today: '2026-12-01', files: [] });
  assert.ok(html.includes('<h3>Delay notice</h3>'));
  assert.ok(html.includes('Sent 2026-11-20. Public reply 10042.'));
  assert.ok(html.includes('<p>Ground under KRS 61.872(5): the records are in storage.</p>'));
  assert.ok(html.includes('<p>The records will be available on 2026-12-09.</p>'));
});

test('the appeal note timeline includes the notice date', () => {
  const t = renderAppeal(decidedWith({ responded: { at: '2026-12-01T18:00:00.000Z', logPageUrl: 'https://example.atlassian.net/wiki/x', ledgerHash: 'b'.repeat(64) } }));
  assert.ok(t.includes('- Delay notice sent 2026-11-20 under KRS 61.872(5).'));
});
