// The clerk's clock events: closures and tolls are skipped days named in the trace; the federal extension adds ten
// working days; each is checked, and none can change a sent request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addClockEvent, removeClockEvent, kindsFor, clockEventError } from '../src/ledger/clockevents.js';
import { dueOf, traceOf, closedDays } from '../src/clock/law.js';

const fed = { requestKey: 'REC-9', received: '2026-12-14', jurisdiction: 'us-federal', records: {} };
const ky = { requestKey: 'REC-1', received: '2026-12-14', records: {} };

test('kinds follow the law: closures everywhere, tolls and the extension only where the law has them', () => {
  assert.deepEqual(kindsFor(ky), ['agency-closure', 'emergency-closure']);
  assert.deepEqual(kindsFor(fed), ['agency-closure', 'emergency-closure', 'toll-information', 'toll-fees', 'unusual-circumstances']);
});

test('a closure day moves the date, keeps its reason in the trace, and Kentucky still counts through the frozen clock', () => {
  const k = addClockEvent(ky, { kind: 'agency-closure', from: '2026-12-16', note: 'Flooding closed the office' });
  assert.equal(dueOf(ky), '2026-12-21');
  assert.equal(dueOf(k), '2026-12-22');
  assert.deepEqual(traceOf(k).skipped.find(s => s.date === '2026-12-16'), { date: '2026-12-16', why: 'Office closed: Flooding closed the office' });
  assert.equal(removeClockEvent(k, 0).clockEvents.length, 0);
});

test('federal: a toll range pauses the count, and the unusual-circumstances notice adds ten working days', () => {
  assert.equal(dueOf(fed), '2027-01-13');
  const t = addClockEvent(fed, { kind: 'toll-information', from: '2026-12-15', to: '2026-12-17', note: 'Asked which permits' });
  assert.equal(closedDays(t).length, 3);
  assert.equal(dueOf(t), '2027-01-19', 'three working days later, MLK Day (Jan 18) skipped');
  assert.equal(dueOf(addClockEvent(fed, { kind: 'unusual-circumstances', from: '2026-12-20', note: 'Records in two field offices' })), '2027-01-28');
});

test('each event is checked: a note, a day inside the request, one information toll, nothing after the send', () => {
  assert.match(clockEventError(fed, { kind: 'agency-closure', from: '2026-12-16', note: ' ' }), /Say what happened/);
  assert.match(clockEventError(fed, { kind: 'agency-closure', from: '2026-12-01', note: 'x' }), /before the request/);
  assert.match(clockEventError(ky, { kind: 'toll-fees', from: '2026-12-16', note: 'x' }), /Pick what happened/);
  const once = addClockEvent(fed, { kind: 'toll-information', from: '2026-12-15', note: 'x' });
  assert.match(clockEventError(once, { kind: 'toll-information', from: '2026-12-20', note: 'y' }), /one pause/);
  assert.throws(() => addClockEvent({ ...fed, responded: { at: 'x' } }, { kind: 'agency-closure', from: '2026-12-16', note: 'x' }), /sealed/);
});
