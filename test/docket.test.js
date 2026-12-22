import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { docketRows, docketLedgers, settled, DOCKET_SENT } from '../src/ledger/docket.js';
import { canRespond } from '../src/ledger/state.js';
import { dueOf, daysLeftOf } from '../src/clock/law.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const H = new Set(KY_HOLIDAYS.dates);
const TODAY = '2026-12-03'; // Thursday
const issue = (key, created, done = false) => ({ key, fields: { summary: `Public records request ${key}`, created, status: { statusCategory: { key: done ? 'done' : 'indeterminate' } } } });
const rec = (decided) => ({ candidate: { title: 'x', paths: [] }, relevance: decided ? { responsive: false, reason: 'r' } : null, disclosure: null });
const ledger = (key, received, { records = 0, decided = 0, responded } = {}) => ({
  requestKey: key, received, scope: { custodians: [] }, runs: records ? [{}] : [], delay: null, collectionTasks: [],
  records: Object.fromEntries(Array.from({ length: records }, (_, i) => [`p${i}`, rec(i < decided)])),
  ...(responded ? { responded: { at: responded } } : {}),
});

const WITH_DUE = [
  issue('REC-1', '2026-11-16T15:00:00Z', true), issue('REC-2', '2026-11-16T15:00:00Z', true), issue('REC-0', '2026-09-20T15:00:00Z', true),
  issue('REC-3', '2026-11-19T15:00:00Z'), issue('REC-4', '2026-11-24T15:00:00Z'), issue('REC-5', '2026-12-01T15:00:00Z'), issue('REC-7', '2026-11-16T15:00:00Z', true),
];
const NOT_STARTED = [issue('REC-6', '2026-12-02T15:00:00Z'), issue('REC-8', '2026-12-01T15:00:00Z')];
const LEDGERS = {
  'REC-1': ledger('REC-1', '2026-11-16', { records: 3, decided: 3, responded: '2026-11-20T18:00:00.000Z' }), // due Nov 23, on time
  'REC-2': ledger('REC-2', '2026-11-16', { records: 3, decided: 3, responded: '2026-11-24T18:00:00.000Z' }), // due Nov 23, a day late
  'REC-0': ledger('REC-0', '2026-09-20', { records: 1, decided: 1, responded: '2026-09-25T18:00:00.000Z' }), // outside the 30 days
  'REC-3': ledger('REC-3', '2026-11-19', { records: 5, decided: 5 }), // due Nov 30: overdue
  'REC-4': ledger('REC-4', '2026-11-24', { records: 12 }), // due Dec 3: today, 12 undecided
  'REC-5': ledger('REC-5', '2026-12-01'), // due Dec 8, no search yet
  'REC-8': ledger('REC-8', '2026-12-01', { records: 2, decided: 1 }), // ledger saved, property not indexed yet
  // REC-7 was resolved by hand, with no ledger and no response through the app
};
const docket = () => docketRows({ withDue: WITH_DUE, notStarted: NOT_STARTED, ledgers: LEDGERS, today: TODAY });

test('rows sort by due date with overdue first', () => {
  const d = docket();
  assert.deepEqual(d.rows.map(r => [r.key, r.due, r.daysLeft, r.state]), [
    ['REC-3', '2026-11-30', -3, 'overdue'],
    ['REC-4', '2026-12-03', 0, 'due-soon'],
    ['REC-5', '2026-12-08', 3, 'on-track'],
    ['REC-8', '2026-12-08', 3, 'on-track'],
    ['REC-6', '2026-12-09', 4, 'on-track'],
  ]);
  assert.ok(!d.rows.some(r => ['REC-0', 'REC-1', 'REC-2', 'REC-7'].includes(r.key)), 'answered and resolved requests are not open');
});

test('the undecided count is the panel\'s: records without relevance plus responsive records without disclosure', () => {
  const r4 = docket().rows.find(r => r.key === 'REC-4');
  assert.equal(r4.undecided, 12);
  assert.deepEqual(canRespond(LEDGERS['REC-4']).reasons, ['12 records have no relevance decision.']);
  assert.equal(docket().rows.find(r => r.key === 'REC-5').searched, false);
  assert.equal(docket().rows.find(r => r.key === 'REC-8').undecided, 1, 'a ledger found through the plain project search is still read');
});

test('a request with no ledger is counted from its created date and marked estimate', () => {
  const r6 = docket().rows.find(r => r.key === 'REC-6');
  assert.deepEqual([r6.received, r6.due, r6.estimate, r6.undecided], ['2026-12-02', '2026-12-09', true, null]);
  assert.equal(docket().rows.filter(r => r.estimate).length, 1);
});

test('answered on time counts only responses dated on or before the due date', () => {
  assert.deepEqual(docket().answered, { days: 30, total: 2, onTime: 1 });
  const none = docketRows({ withDue: [], notStarted: [], ledgers: {}, today: TODAY });
  assert.deepEqual(none, { rows: [], answered: { days: 30, total: 0, onTime: 0 } });
});

test('the docket reads only, through the clerk\'s function, on an agents-only queue page', () => {
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  const i = m.indexOf('  jiraServiceManagement:queuePage:\n');
  assert.notEqual(i, -1, 'queue page module missing');
  const block = m.slice(i, m.slice(i + 3).search(/\n  \S/) + i + 4);
  assert.match(block, /function: resolver\n/);
  assert.ok(!/unlicensedAccess/.test(block));
  assert.ok(!/scheduledTrigger/.test(m), 'no scheduled trigger: nothing runs without a person');
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = src.indexOf("resolver.define('docket'");
  assert.notEqual(start, -1);
  const body = src.slice(start, src.indexOf('resolver.define(', start + 1));
  for (const w of ["'PUT'", "'DELETE'", 'kv.set', 'save(', '/issue/']) assert.ok(!body.includes(w), `docket contains ${w}`);
  assert.match(body, /\^\[A-Z\]\[A-Z0-9_\]\*\$/, 'the project key is checked before it goes into JQL');
});

// KVS reads are billed by size (Dec 7 storage audit): an answered request's ledger is read once.
test('docketLedgers reads a settled ledger once, then only the small docket:sent key, and the docket is the same', async () => {
  const store = new Map(Object.entries(LEDGERS).map(([k, l]) => [`ledger:${k}`, l]));
  const reads = [];
  const kv = { get: async k => { reads.push(k); return store.get(k); }, set: async (k, v) => { store.set(k, structuredClone(v)); } };
  const keys = [...WITH_DUE, ...NOT_STARTED, ...WITH_DUE.slice(0, 2)].map(i => i.key); // a key in both searches is read once
  const rows = ledgers => docketRows({ withDue: WITH_DUE, notStarted: NOT_STARTED, ledgers, today: TODAY });

  const first = await docketLedgers(keys, kv, k => `ledger:${k}`);
  assert.deepEqual(first, LEDGERS, 'the first open reads every ledger, as before');
  assert.equal(reads.length, 1 + new Set(keys).size);
  assert.deepEqual(Object.keys(store.get(DOCKET_SENT)).sort(), ['REC-0', 'REC-1', 'REC-2']);
  assert.deepEqual(store.get(DOCKET_SENT)['REC-1'], { received: '2026-11-16', responded: { at: '2026-11-20T18:00:00.000Z' } });

  reads.length = 0;
  const second = await docketLedgers(keys, kv, k => `ledger:${k}`);
  assert.ok(!reads.some(k => ['ledger:REC-0', 'ledger:REC-1', 'ledger:REC-2'].includes(k)), 'answered ledgers are not read again');
  assert.ok(reads.includes('ledger:REC-3') && reads.includes('ledger:REC-7'), 'open requests and requests with no ledger are read every time');
  assert.deepEqual(rows(second), rows(LEDGERS));
  assert.deepEqual(rows(second), docket());
});

// DATA, Dec 17: the kept entry dropped the request's law, so the second open counted everyone by Kentucky's clock.
test('an answered federal request counts the same on the second docket open as on the first', async () => {
  const l = { ...ledger('REC-9', '2026-11-30', { responded: '2026-12-16T18:00:00.000Z' }), jurisdiction: 'us-federal' }; // inside 20 working days, past Kentucky's five
  const stale = { 'REC-9': { received: '2026-11-30', responded: { at: '2026-12-16T18:00:00.000Z' } } }; // what earlier versions kept, with no law
  const store = new Map([['ledger:REC-9', l], ['docket:sent', stale]]);
  const kv = { get: async k => store.get(k), set: async (k, v) => { store.set(k, structuredClone(v)); } };
  const open = async () => docketRows({ withDue: [issue('REC-9', '2026-11-30T15:00:00Z', true)], notStarted: [], ledgers: await docketLedgers(['REC-9'], kv, k => `ledger:${k}`), today: '2026-12-17' });
  const first = await open(), second = await open();
  assert.deepEqual(first.answered, { days: 30, total: 1, onTime: 1 }, 'an entry an earlier version kept is not used');
  assert.deepEqual(second, first);
});

// The panel and the letter count the clerk's closures, pauses and extension notice (dueOf); the docket has to agree.
test('the docket shows the same due date as the panel when the clerk added days, on both opens', async () => {
  const closed = { clockEvents: [{ kind: 'agency-closure', from: '2026-12-08', to: '2026-12-09', note: 'Flood' }] };
  const open = { ...ledger('REC-9', '2026-12-04'), ...closed };
  const { rows } = docketRows({ withDue: [issue('REC-9', '2026-12-04T15:00:00Z')], notStarted: [], ledgers: { 'REC-9': open }, today: '2026-12-10' });
  assert.deepEqual([rows[0].due, rows[0].daysLeft], [dueOf(open), daysLeftOf(open, '2026-12-10')]);
  assert.notEqual(dueOf(open), dueOf({ ...open, clockEvents: [] }), 'the closure moved the date');
  const sent = { ...open, responded: { at: `${dueOf(open)}T17:00:00.000Z` } };
  const store = new Map([['ledger:REC-9', sent]]);
  const kv = { get: async k => store.get(k), set: async (k, v) => { store.set(k, structuredClone(v)); } };
  for (const nth of ['first', 'second']) {
    const ledgers = await docketLedgers(['REC-9'], kv, k => `ledger:${k}`);
    assert.equal(docketRows({ withDue: [issue('REC-9', '2026-12-04T15:00:00Z', true)], notStarted: [], ledgers, today: '2026-12-17' }).answered.onTime, 1, nth);
  }
});

test('a request that still owes delayed records is not settled, and a failed write of docket:sent changes nothing', async () => {
  const owed = { ...LEDGERS['REC-1'], delay: { availableOn: '2026-12-10' } };
  assert.equal(settled(owed), false);
  assert.equal(settled({ ...owed, delivered: { at: '2026-12-09T15:00:00.000Z', by: 'u1' } }), true);
  assert.equal(settled(LEDGERS['REC-3']), false);
  assert.equal(settled(undefined), false);
  const kv = { get: async k => (k === 'ledger:REC-1' ? LEDGERS['REC-1'] : undefined), set: async () => { throw new Error('storage is down'); } };
  assert.deepEqual(await docketLedgers(['REC-1'], kv, k => `ledger:${k}`), { 'REC-1': LEDGERS['REC-1'] });
});
