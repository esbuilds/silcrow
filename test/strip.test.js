import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueDate } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';
import { RULINGS } from '../src/statewide/rulings.js';
import { stripDays, pickStrip, STRIP_VERIFIED } from '../src/statewide/strip.js';
import { stripSvg, stripSvgUri, stripAlt } from '../src/frontend/stripsvg.js';

const H = new Set(KY_HOLIDAYS.dates);

test('day five is the clock due date', () => {
  const s = stripDays({ received: '2025-12-22', answered: '2025-12-29', noResponse: false, decided: '2026-01-21' }, H);
  assert.equal(s.due, dueDate('2025-12-22', H));
  assert.equal(s.days.find(d => d.date === s.due).n, 5);
});

test('weekends and KRS 18A.190 holidays are not counted', () => {
  const s = stripDays({ received: '2025-12-22', answered: '2025-12-29', noResponse: false, decided: '2026-01-21' }, H);
  const by = Object.fromEntries(s.days.map(d => [d.date, d]));
  assert.ok(H.has('2025-12-25'));
  assert.deepEqual([by['2025-12-25'].kind, by['2025-12-25'].n], ['holiday', null]);
  assert.deepEqual([by['2025-12-26'].kind, by['2025-12-26'].n], ['holiday', null]); // the day after Christmas is a holiday too
  assert.deepEqual([by['2025-12-27'].kind, by['2025-12-27'].n], ['weekend', null]);
  assert.deepEqual([by['2025-12-28'].kind, by['2025-12-28'].n], ['weekend', null]);
  // Dec 22 is day zero; 23 and 24 are days 1 and 2; both holidays and the weekend are skipped; 29 is day 3.
  assert.deepEqual(['2025-12-23', '2025-12-24', '2025-12-29', '2025-12-30', '2025-12-31'].map(d => by[d].n), [1, 2, 3, 4, 5]);
});

test('a request received on a weekend starts counting on the next business day', () => {
  const s = stripDays({ received: '2026-03-07', answered: '2026-03-20', noResponse: false, decided: '2026-04-01' }, H);
  assert.equal(s.days.find(d => d.date === s.due).n, 5);
});

test('far-late answer is cut and flagged', () => {
  const s = stripDays({ received: '2026-09-07', answered: '2026-12-03', noResponse: false, decided: '2026-10-27' }, H);
  assert.equal(s.offStrip, true);
  assert.ok(s.days.length <= 22);
  assert.ok(s.lateBy > 20);
});

test('no response runs to the as-of date, not the decision date', () => {
  const s = stripDays({ received: '2026-06-26', answered: null, noResponse: true, noResponseAsOf: '2026-07-10', decided: '2026-08-07' }, H);
  assert.equal(s.endKind, 'asOf');
  assert.equal(s.end, '2026-07-10');
  assert.equal(s.due, '2026-07-06'); // Jul 3 is the observed holiday
  assert.equal(s.lateBy, 4);
});

test('pickStrip skips a no response with no as-of date', () => {
  const rows = [
    { ord: 'A', agency: 'A', decided: '2026-11-01', received: '2026-06-01', answered: null, noResponse: true, noResponseAsOf: null },
    { ord: 'B', agency: 'B', decided: '2026-10-01', received: '2026-06-01', answered: null, noResponse: true, noResponseAsOf: '2026-06-20' },
  ];
  assert.deepEqual(pickStrip(rows, H, ['A', 'B']).map(r => r.ord), ['B']);
});

test('an answer on time is not late', () => {
  const s = stripDays({ received: '2026-03-02', answered: '2026-03-06', noResponse: false, decided: '2026-04-01' }, H);
  assert.equal(s.lateBy, 0);
});

test('pickStrip draws only STRIP_VERIFIED rulings', () => {
  const rows = [
    { ord: 'A', agency: 'A', decided: '2026-11-01', received: '2026-06-01', answered: '2026-06-20', noResponse: false },
    { ord: 'B', agency: 'B', decided: '2026-10-01', received: '2026-06-01', answered: '2026-06-20', noResponse: false },
  ];
  assert.deepEqual(pickStrip(rows, H, ['B']).map(r => r.ord), ['B']);
  assert.deepEqual(STRIP_VERIFIED, ['26-ORD-495', '26-ORD-342', '26-ORD-193']);
  assert.ok(!STRIP_VERIFIED.includes('26-ORD-311') && !STRIP_VERIFIED.includes('26-ORD-520') && !STRIP_VERIFIED.includes('26-ORD-533'));
});

test('pickStrip: the verified rulings, three agencies, newest first', () => {
  const p = pickStrip(RULINGS, H);
  assert.deepEqual(p.map(r => r.ord), ['26-ORD-495', '26-ORD-342', '26-ORD-193']);
  assert.equal(p.length, 3);
  assert.equal(new Set(p.map(r => r.agency)).size, 3);
  assert.deepEqual(p.map(r => r.decided), [...p.map(r => r.decided)].sort().reverse());
  for (const r of p) assert.ok(stripDays(r, H).lateBy > 0);
});

test('svg small, escaped, alt carries the facts', () => {
  const p = pickStrip(RULINGS, H);
  const rows = p.map(r => stripDays(r, H));
  const svg = stripSvg(rows, p), alt = stripAlt(rows, p);
  assert.ok(svg.length < 100_000);
  for (const r of p) assert.match(alt, new RegExp(r.ord));
  assert.doesNotMatch(svg, /<script/);
  assert.doesNotMatch(alt + svg, /violat/i);
  assert.match(svg, /Silcrow&#39;s clock/);
  assert.match(stripSvgUri(rows, p), /^data:image\/svg\+xml;charset=utf-8,/);
});

test('svg escapes agency names and says what the dark mark means', () => {
  const r = { ord: '26-ORD-9', agency: 'A & B <Dept>', received: '2026-06-26', answered: null, noResponse: true, noResponseAsOf: '2026-08-07', decided: '2026-09-30' };
  const rows = [stripDays(r, H)];
  const svg = stripSvg(rows, [r]);
  assert.match(svg, /A &amp; B &lt;Dept&gt;/);
  assert.match(svg, /No response as of Aug 7, per the decision/);
  assert.match(stripAlt(rows, [r]), /no response as of Aug 7, 2026, per the decision, \d+ business days after the due date/);
  assert.doesNotMatch(svg + stripAlt(rows, [r]), /Sep 30|AG's decision/);
});

test('the strip alt text is pinned to what each decision says, so regenerating the data cannot change a public claim', () => {
  const p = pickStrip(RULINGS, H);
  const rows = p.map(r => stripDays(r, H));
  assert.equal(stripAlt(rows, p), [
    "26-ORD-495, Fern Creek Fire Protection District: request dated Sep 13, 2026; due Sep 21 by Silcrow's clock; no response as of Oct 2, 2026, per the decision, 9 business days after the due date.",
    "26-ORD-342, Cabinet for Health and Family Services: request dated Apr 16, 2026; due Apr 23 by Silcrow's clock; answered Jul 14, 2026, per the decision, 56 business days after the due date.",
    "26-ORD-193, Bullitt County Fiscal Court: request dated Feb 24, 2026; due Mar 3 by Silcrow's clock; no response as of Apr 2, 2026, per the decision, 22 business days after the due date.",
  ].join(' '));
});

test('an answer off the strip is an arrow at the right edge, never the answered mark on a day', () => {
  const r = { ord: '26-ORD-9', agency: 'Far Late', received: '2026-09-07', answered: '2026-12-03', noResponse: false, decided: '2026-12-10' };
  const s = stripDays(r, H);
  assert.equal(s.offStrip, true);
  const svg = stripSvg([s], [r]);
  assert.doesNotMatch(svg, /l-6 10 h12 z/);
  assert.match(svg, /data-off-strip="arrow"/);
  assert.match(svg, /off the strip/);
  // an on-strip answer still draws the mark
  const on = { ...r, answered: '2026-09-16' };
  assert.match(stripSvg([stripDays(on, H)], [on]), /l-6 10 h12 z/);
});

test('Rcv is drawn on the actual received date even on a weekend', () => {
  const r = { ord: '26-ORD-9', agency: 'Weekend', received: '2026-03-07', answered: null, noResponse: true, noResponseAsOf: '2026-03-20', decided: '2026-04-01' };
  const s = stripDays(r, H);
  assert.equal(s.days[0].date, '2026-03-07');
  assert.equal(s.days.find(d => d.n === 0).date, '2026-03-09'); // numbering unchanged
  const svg = stripSvg([s], [r]);
  const labels = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
  assert.equal(labels.filter(l => l === 'Rcv').length, 1);
  // the Rcv label sits in the first cell (x = 10 + 15 = 25), not the Monday cell (x = 10 + 2 * 30 + 14 = 84)
  assert.match(svg, /<text x="24" y="\d+" font-size="10"[^>]*>Rcv<\/text>/);
});

test('day zero after a weekend receipt is blank, not 0', () => {
  const r = { ord: '26-ORD-9', agency: 'Weekend', received: '2026-03-07', answered: null, noResponse: true, noResponseAsOf: '2026-03-20', decided: '2026-04-01' };
  const svg = stripSvg([stripDays(r, H)], [r]);
  const labels = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
  assert.ok(!labels.includes('0'));
  assert.ok(labels.includes('1'));
});
