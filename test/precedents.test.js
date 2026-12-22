import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUOTABLE, searchPrecedents, windowPrecedents } from '../src/ledger/precedents.js';
import { precedentLine } from '../src/ledger/copy.js';
import { dueDate } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const H = new Set(KY_HOLIDAYS.dates);

test('every quotable row was located in the decision text and the clock counts it the way the AG did', () => {
  for (const r of QUOTABLE) {
    assert.equal(dueDate(r.received, H, !!r.afterHours), r.due, r.ord);
    assert.ok(r.url.startsWith('https://www.ag.ky.gov/'), r.ord);
  }
});

test('rows the clock counts differently, and hand-recounted rows, are never quoted', () => {
  const ords = new Set(QUOTABLE.map(r => r.ord));
  for (const ord of ['24-ORD-058', '25-ORD-082 (as submitted)', '24-ORD-058 (as submitted)', '26-ORD-030', '26-ORD-214 (as submitted)']) {
    assert.equal(ords.has(ord), false, ord);
  }
});

test('search needs every word to appear in the sentence, and returns only the public fields', () => {
  const hits = searchPrecedents('holiday');
  const ords = hits.map(h => h.ord);
  assert.ok(ords.includes('24-ORD-275'), 'election day decision');
  assert.ok(ords.includes('26-ORD-363 (sixth day)'), 'observed July 3 decision');
  assert.deepEqual(Object.keys(hits[0]).sort(), ['due', 'ord', 'received', 'sentence', 'url']);
  assert.deepEqual(searchPrecedents('zzz-no-such-word'), []);
  assert.deepEqual(searchPrecedents(''), []);
});

test('Good Friday has no quotable decision yet: its only row is a hand recount, so the lookup says nothing', () => {
  assert.deepEqual(searchPrecedents('Good Friday'), []);
});

test('after-hours receipt: one line, the after-hours decision', () => {
  const lines = windowPrecedents({ received: '2025-03-31', due: '2025-04-08', afterHours: true, holidays: H });
  assert.deepEqual(lines.map(l => l.situation), ['after-hours']);
  assert.equal(lines[0].ord, '25-ORD-115 (as submitted)');
});

test('received on a closed day (the day after Thanksgiving) cites the Saturday-receipt decision', () => {
  const lines = windowPrecedents({ received: '2026-11-27', due: '2026-12-07', holidays: H });
  assert.deepEqual(lines.map(l => l.situation), ['closed-receipt']);
  assert.equal(lines[0].ord, '26-ORD-370 (as submitted)');
});

test('a holiday inside the window adds a holiday line citing the decision that counted it', () => {
  const lines = windowPrecedents({ received: '2024-10-30', due: '2024-11-07', holidays: H });
  const holiday = lines.find(l => l.situation === 'holiday');
  assert.ok(holiday, 'holiday line present');
  assert.equal(holiday.ord, '24-ORD-275');
});

test('a plain weekday window gets no lines', () => {
  const lines = windowPrecedents({ received: '2025-06-10', due: '2025-06-17', holidays: H });
  assert.deepEqual(lines, []);
});

test('no received or due date means no lines', () => {
  assert.deepEqual(windowPrecedents({ received: null, due: null, holidays: H }), []);
});

test('the panel line names the decision without the variant label and quotes the sentence', () => {
  const line = precedentLine({ situation: 'holiday', ord: '26-ORD-363 (sixth day)', sentence: 'Excluding the weekend.' });
  assert.equal(line, 'The window includes a day state offices are closed. Decision 26-ORD-363: "Excluding the weekend."');
});
