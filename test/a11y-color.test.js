// Status is never shown by color alone (EXTRACTION #48), the static half: every colored status in the frontend carries
// its meaning in words. The live half runs on the video site after 10.22.0 (eval/results/2026-12-1x-keyboard.md).
// The .jsx files can't be imported under node, so their source is read as text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import fc from 'fast-check';
import { dueTitle, coverageTone } from '../src/ledger/copy.js';

const dir = new URL('../src/frontend/', import.meta.url);
const jsx = Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.jsx')).map(f => [f, readFileSync(new URL(f, dir), 'utf8')]));

test('every Lozenge has visible text, and none is self-closing', () => {
  let n = 0;
  for (const [f, src] of Object.entries(jsx)) {
    assert.ok(!/<Lozenge[^>]*\/>/.test(src), `${f}: a Lozenge with no text`);
    for (const m of src.matchAll(/<Lozenge\b[^>]*>([\s\S]*?)<\/Lozenge>/g)) { n++; assert.ok(m[1].trim().length > 0, `${f}: empty Lozenge`); }
  }
  assert.ok(n >= 15, `found ${n} lozenges`);
});

test('every colored SectionMessage says what it means in a title or text', () => {
  for (const [f, src] of Object.entries(jsx)) for (const m of src.matchAll(/<SectionMessage\b([^>]*)>([\s\S]{0,400})/g)) {
    if (!/appearance=/.test(m[1])) continue;
    assert.ok(/title=/.test(m[1]) || /<Text>/.test(m[2]), `${f}: ${m[1].trim().slice(0, 80)}`);
  }
});

test('the docket states: each color has its own words', () => {
  const body = jsx['docket.jsx'].match(/const STATE = \{([\s\S]*?)\};/)[1];
  const rows = [...body.matchAll(/'?([\w-]+)'?: \['(\w+)', '([^']+)'\]/g)].map(m => ({ state: m[1], color: m[2], words: m[3] }));
  assert.ok(rows.length >= 7);
  assert.equal(new Set(rows.map(r => r.words)).size, rows.length, 'two states share words');
  for (const r of rows) assert.ok(r.words.trim(), r.state);
});

test('property: the clock box title says late in words exactly when it turns red, and how many days', () => {
  fc.assert(fc.property(fc.integer({ min: -400, max: 400 }), fc.constantFrom('business days', 'working days', 'days'), (n, unit) => {
    const t = dueTitle('2026-12-18', n, unit);
    assert.equal(/ late$/.test(t), n < 0, t);
    assert.ok(t.includes(String(Math.abs(n))), t);
  }), { seed: 20261215, numRuns: 500 });
  assert.equal(dueTitle(null, null), 'No due date counted');
});

test('the coverage box turns amber only when a line says in words that a query was refused', () => {
  assert.equal(coverageTone(['Searched as you.']), 'information');
  assert.equal(coverageTone(['Not searched: work items for Alana Grant (the graph refused the query).']), 'warning');
  fc.assert(fc.property(fc.array(fc.string()), lines => {
    if (coverageTone(lines) === 'warning') assert.ok(lines.some(l => /refused/.test(l)));
  }), { seed: 20261215, numRuns: 500 });
});
