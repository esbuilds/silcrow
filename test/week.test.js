import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planWeek, ledgerFor, dueProperty, indexWeek } from '../src/seed/week.js';
import { docketRows } from '../src/ledger/docket.js';
import { scopeError } from '../src/ledger/state.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const H = new Set(KY_HOLIDAYS.dates);
const TODAY = '2026-11-28';
const specs = planWeek(TODAY, H);

// The docket as the seeded week reads it: every planned request is an unstarted open ticket with a ledger
// where the plan has one, and the ticket date is the day the week was seeded.
const issues = specs.map(s => ({ key: s.ref, fields: { summary: s.summary, created: `${TODAY}T15:00:00Z`, status: { statusCategory: { key: 'indeterminate' } } } }));
const ledgers = Object.fromEntries(specs.filter(s => s.ledger).map(s => [s.ref, ledgerFor(s.ref, s)]));
const docket = () => docketRows({ withDue: [], notStarted: issues, ledgers, today: TODAY, holidays: H });
const count = (rows, state) => rows.filter(r => r.state === state).length;

test('the week is eighteen fictional requests with unique keys', () => {
  assert.equal(specs.length, 18);
  assert.equal(new Set(specs.map(s => s.ref)).size, 18);
  for (const s of specs) assert.match(s.text, /^Fictional sample request\./);
  // The setup page's intro and the judge guide state the count and the keys a fresh Build gives (REC-1 is the sample).
  const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.ok(read('../src/frontend/setup.jsx').includes(`one sample records request and ${specs.length} other fictional requests for the Records docket`));
  assert.ok(read('../JUDGES.md').includes(`${specs.length} other fictional requests (REC-2 to REC-${specs.length + 1} on a new site)`));
});

test('every delay notice goes out after receipt and promises a date after the notice', () => {
  for (const s of specs.filter(x => x.ledger?.delayNotice)) {
    const sent = s.ledger.delayNotice.at.slice(0, 10);
    assert.ok(sent > s.ledger.received, `${s.ref} notice after receipt`);
    assert.ok(s.ledger.delay.availableOn > sent, `${s.ref} promised ${s.ledger.delay.availableOn} after notice ${sent}`);
  }
});

test('the week is the same for the same day', () => {
  assert.deepEqual(planWeek(TODAY, H), specs);
});

test('the docket shows overdue, due-soon, on-track, and promised rows in the planned counts', () => {
  const { rows } = docket();
  assert.equal(rows.length, 13, 'open rows');
  assert.equal(count(rows, 'overdue'), 4);
  assert.equal(count(rows, 'due-soon'), 3);
  assert.equal(count(rows, 'on-track'), 4);
  assert.equal(count(rows, 'promise-missed'), 1);
  assert.equal(count(rows, 'promise-soon'), 1);
});

test('two open requests have no ledger yet and show as estimates from the ticket date', () => {
  const { rows } = docket();
  assert.equal(rows.filter(r => r.estimate).length, 2);
  for (const r of rows.filter(r => r.estimate)) assert.equal(r.received, TODAY);
});

test('the answered count is five in the last 30 days, four on time', () => {
  assert.deepEqual(docket().answered, { days: 30, total: 5, onTime: 4 });
});

test('every ledger passes the scope check the saved scope uses', () => {
  for (const l of Object.values(ledgers)) assert.equal(scopeError(l.received, l.scope), null);
});

test('no seeded copy uses an em dash, an exclamation mark or a question', () => {
  for (const s of specs) {
    for (const t of [s.summary, s.text, s.ledger?.delay?.explanation].filter(Boolean)) {
      assert.ok(!/[—!?]/.test(t), `copy has a banned mark: ${t}`);
    }
  }
});

test('every open docket request gets the responsive property in the shape save() writes; answered ones get none', () => {
  // Judge run Dec 7: the responsiveDue JQL found none of the 18 docket requests.
  const props = specs.filter(s => s.ledger).map(s => [s, dueProperty(ledgerFor(s.ref, s), H)]);
  const open = props.filter(([s]) => !s.ledger.responded);
  assert.equal(open.length, 11);
  for (const [s, p] of open) {
    assert.deepEqual(Object.keys(p), ['received', 'due', 'ready']);
    assert.equal(p.received, s.ledger.received);
    assert.equal(p.ready, 'no');
  }
  assert.ok(props.filter(([s]) => s.ledger.responded).every(([, p]) => p === null));
  assert.equal(dueProperty(null, H), null);
  // The due date each property carries is the docket's: the four overdue rows are past TODAY, as the docket shows them.
  const rows = Object.fromEntries(docket().rows.map(r => [r.key, r]));
  for (const [s, p] of open) if (rows[s.ref].state !== 'promised' && rows[s.ref].state !== 'promise-missed' && rows[s.ref].state !== 'promise-soon') assert.equal(p.due, rows[s.ref].due);
});

test('the backfill puts the property on open docket requests only, and counts a failed PUT so it runs again', async () => {
  const byKey = Object.fromEntries(specs.map(s => [s.ref, s.ledger ? ledgerFor(s.ref, s) : null]));
  const put = [];
  const r = await indexWeek(Object.keys(byKey), async k => byKey[k], async (k, p) => { put.push([k, p]); return { ok: k !== 'WK01' }; }, H);
  assert.deepEqual(r, { indexed: 10, failed: 1 });
  assert.equal(put.length, 11);
  assert.ok(put.every(([k]) => byKey[k] && !byKey[k].responded));
  const again = await indexWeek(Object.keys(byKey), async k => byKey[k], async () => ({ ok: true }), H);
  assert.deepEqual(again, { indexed: 11, failed: 0 }, 'a second run writes the same values again');
});

test('the seeder writes the property after each docket ledger, never throws on it, and the setup page runs the backfill', () => {
  const seeder = readFileSync(new URL('../src/seed/seeder.js', import.meta.url), 'utf8');
  assert.match(seeder, /await kv\.set\(ledgerKeyFor\(key\), ledger\);\n.*\n\s+const prop = dueProperty\(ledger, H\);\n\s+if \(prop\) \{ const r = await putDue\(key, prop\); if \(!r\.ok\) log\(/);
  assert.match(seeder, /route`\/rest\/api\/3\/issue\/\$\{key\}\/properties\/responsive`/);
  assert.match(seeder, /if \(!r\.failed\) await kv\.set\(DUE_INDEXED, true\)/);
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /properties\/responsive`, \{\n\s+received: ledger\.received, due: dueOf\(ledger\), ready: check\.ok \? 'yes' : 'no',/, 'save() still writes the shape dueProperty copies');
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /if \(o\.seed\?\.sampleRequestKey && o\.seed\.done >= o\.seed\.total\) invoke\('indexDue'\)/);
});
