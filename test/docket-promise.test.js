import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docketRows, markDelivered } from '../src/ledger/docket.js';
import { ledgerHash } from '../src/ledger/state.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

// F1: a response that promised records later stays on the docket until the clerk marks them delivered.
const H = new Set(KY_HOLIDAYS.dates);
const TODAY = '2026-12-03'; // Thursday
const issue = (key, created, done = false) => ({ key, fields: { summary: `Public records request ${key}`, created, status: { statusCategory: { key: done ? 'done' : 'indeterminate' } } } });
const base = (key, received, { responded, delay, delivered, resolved = true } = {}) => ({
  requestKey: key, received, scope: { custodians: [] }, runs: [{}], collectionTasks: [], delay: delay ?? null,
  records: { p1: { candidate: { title: 'x', paths: [] }, relevance: { responsive: false, reason: 'r' }, disclosure: null } },
  ...(responded ? { responded: { at: responded, logPageUrl: 'https://example.atlassian.net/wiki/spaces/PW/pages/9', ledgerHash: 'b'.repeat(64) } } : {}),
  ...(delivered ? { delivered: { at: delivered, by: 'acc-1' } } : {}),
});

const WITH_DUE = [
  issue('REC-9', '2026-11-16T15:00:00Z', true), // promised Dec 9: four business days left
  issue('REC-10', '2026-11-16T15:00:00Z', true), // promised Dec 1: missed
  issue('REC-11', '2026-11-16T15:00:00Z', true), // promised Dec 9 but delivered Dec 2
  issue('REC-12', '2026-11-16T15:00:00Z', true), // answered with no delay: not on the docket
  issue('REC-13', '2026-11-16T15:00:00Z', true), // promised Dec 3: due today
];
const LEDGERS = {
  'REC-9': base('REC-9', '2026-11-16', { responded: '2026-11-20T18:00:00.000Z', delay: { explanation: 'In storage.', availableOn: '2026-12-09' } }),
  'REC-10': base('REC-10', '2026-11-16', { responded: '2026-11-20T18:00:00.000Z', delay: { explanation: 'In storage.', availableOn: '2026-12-01' } }),
  'REC-11': base('REC-11', '2026-11-16', { responded: '2026-11-20T18:00:00.000Z', delay: { explanation: 'In storage.', availableOn: '2026-12-09' }, delivered: '2026-12-02T16:00:00.000Z' }),
  'REC-12': base('REC-12', '2026-11-16', { responded: '2026-11-20T18:00:00.000Z' }),
  'REC-13': base('REC-13', '2026-11-16', { responded: '2026-11-20T18:00:00.000Z', delay: { explanation: 'In storage.', availableOn: '2026-12-03' } }),
};
const docket = () => docketRows({ withDue: WITH_DUE, notStarted: [], ledgers: LEDGERS, today: TODAY });

test('a responded request with a promised date stays on the docket with the date and business days left', () => {
  const r = docket().rows.find(x => x.key === 'REC-9');
  assert.ok(r, 'row kept');
  assert.equal(r.daysLeft, 4);
  assert.equal(r.state, 'promised');
  assert.equal(r.due, '2026-12-09');
  assert.deepEqual(r.delayed, { answered: '2026-11-20', promised: '2026-12-09', missed: false });
  assert.equal(r.undecided, null);
});

test('past the promised date the row is missed', () => {
  const r = docket().rows.find(x => x.key === 'REC-10');
  assert.equal(r.daysLeft, -2);
  assert.equal(r.state, 'promise-missed');
  assert.equal(r.delayed.missed, true);
});

test('the promised date due today is due soon, not missed', () => {
  const r = docket().rows.find(x => x.key === 'REC-13');
  assert.equal(r.daysLeft, 0);
  assert.equal(r.state, 'promise-soon');
  assert.equal(r.delayed.missed, false);
});

test('delivered records drop the row; a response without a delay never had one', () => {
  const keys = docket().rows.map(r => r.key);
  assert.ok(!keys.includes('REC-11'), 'delivered request is dropped');
  assert.ok(!keys.includes('REC-12'), 'answered without a delay is not open');
});

test('the answered-on-time count is unchanged by promised rows', () => {
  assert.deepEqual(docket().answered, { days: 30, total: 5, onTime: 5 });
});

test('markDelivered stores who and when, outside the search record hash', () => {
  const before = ledgerHash(LEDGERS['REC-9']);
  const next = markDelivered(LEDGERS['REC-9'], 'acc-2', '2026-12-03T14:00:00.000Z');
  assert.deepEqual(next.delivered, { at: '2026-12-03T14:00:00.000Z', by: 'acc-2' });
  assert.equal(ledgerHash(next), before, 'ledgerHash is unchanged');
  assert.ok(!LEDGERS['REC-9'].delivered, 'the input is not mutated');
});

test('markDelivered refuses when there is nothing delayed to deliver', () => {
  assert.throws(() => markDelivered(base('REC-1', '2026-11-16'), 'a', 'now'), /Send the response first/);
  assert.throws(() => markDelivered(LEDGERS['REC-12'], 'a', 'now'), /no delayed records/);
  assert.throws(() => markDelivered(LEDGERS['REC-11'], 'a', 'now'), /already marked delivered/);
});
