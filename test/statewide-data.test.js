import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULINGS, RULINGS_SOURCE } from '../src/statewide/rulings.js';

const byOrd = (o) => RULINGS.find((r) => r.ord === o);

test('146 rulings, one per decision, sorted', () => {
  assert.equal(RULINGS.length, 146);
  assert.equal(new Set(RULINGS.map((r) => r.ord)).size, 146);
  assert.deepEqual(RULINGS.map((r) => r.ord), [...RULINGS.map((r) => r.ord)].sort());
});

test('source metadata', () => {
  assert.equal(RULINGS_SOURCE.through, '26-ORD-542');
  assert.equal(RULINGS_SOURCE.decidedThrough, '2026-11-25');
  assert.ok(RULINGS.every((r) => r.decided <= RULINGS_SOURCE.decidedThrough));
});

test('quotes are verbatim', () =>
  assert.equal(
    byOrd('26-ORD-027').finding,
    'The Kentucky Personnel Board (“the Board”) subverted the intent of the Open Records Act (“the Act”), within the meaning of KRS 61.880(4), when it delayed access to requested records without proper justification.'
  ));

test('dates', () => {
  const r = byOrd('26-ORD-027');
  assert.equal(r.received, '2025-12-22');
  assert.equal(r.answered, '2025-12-29');
  assert.equal(r.decided, '2026-01-21');
});

test('an explicit "received" date wins over the submitted date', () => {
  const r = byOrd('26-ORD-529');
  assert.equal(r.received, '2026-08-31');
  assert.equal(r.answered, '2026-09-04');
});

test('a year-less first date borrows the year of the date that follows', () => {
  // "Requests Feb 25 and Feb 26, 2026, no responses; ..."
  const rows = RULINGS.filter((r) => r.received === '2026-02-25');
  assert.ok(rows.length >= 1);
  // "Requests Dec 25 to Dec 30, 2025; response dates disputed, not stated"
  assert.ok(RULINGS.some((r) => r.received === '2025-12-25' && r.answered === null));
});

test('[sic] dates are dropped, not guessed', () => {
  for (const o of ['26-ORD-087', '26-ORD-522']) assert.equal(byOrd(o).received, null);
});

test('no response', () => {
  const r = byOrd('26-ORD-356');
  assert.equal(r.noResponse, true);
  assert.equal(r.answered, null);
});

test('"two requests Sep 10 ... no response as of Sep 17"', () => {
  const r = RULINGS.find((x) => x.received === '2026-09-10' && x.noResponse);
  assert.ok(r);
  assert.equal(r.answered, null);
});

test('noResponseAsOf is the "as of" date, null for a bare "no response" and for rows with a response', () => {
  assert.equal(byOrd('26-ORD-536').noResponseAsOf, '2026-08-17');
  const bare = RULINGS.filter(r => r.noResponse && !r.noResponseAsOf);
  assert.ok(bare.length > 0);
  for (const r of RULINGS) if (!r.noResponse) assert.equal(r.noResponseAsOf, null, r.ord);
  for (const r of RULINGS) if (r.noResponseAsOf) assert.ok(r.received === null || r.noResponseAsOf >= r.received, r.ord);
});

test('an answer never precedes its request', () => {
  for (const r of RULINGS) if (r.received && r.answered) assert.ok(r.answered >= r.received, r.ord);
});

test('counties are real or state or null, few unplaced', () => {
  const svg = readFileSync(new URL('../eval/ag-2026/ky-counties.svg', import.meta.url), 'utf8');
  const names = new Set([...svg.matchAll(/data-name="([^"]*)"/g)].map((m) => m[1]));
  assert.equal(names.size, 120);
  for (const r of RULINGS) {
    assert.ok(r.county === null || r.county === 'state' || names.has(r.county), `${r.ord}: ${r.county}`);
  }
  assert.ok(RULINGS.filter((r) => r.county === null).length <= 10);
});

test('no requester names', () => assert.ok(RULINGS.every((r) => !('parties' in r))));

test('urls', () =>
  assert.ok(RULINGS.every((r) => r.url === `https://www.ag.ky.gov/Resources/orom/2026/${r.ord}.pdf`)));

test('26-ORD-457: "response after Sep 21" is not an answer date', () => {
  const r = byOrd('26-ORD-457');
  assert.equal(r.received, '2026-08-29');
  assert.equal(r.answered, null);
});
