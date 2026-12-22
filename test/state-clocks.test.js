// State clocks (lane N2): golden cases counted by hand from each statute's wording (eval/jurisdictions/golden/<id>.json)
// and the holiday table against each state's official calendar, 2024 to 2027 (eval/jurisdictions/calendars/<id>.json).
// The three properties over every received date run for every built jurisdiction in jurisdiction-clocks.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { jurisdiction, dueDate, extendedDue, holidaySet, isBuilt } from '../src/clock/engine.js';
import { validateJurisdiction } from '../src/clock/schema.js';

const read = dir => readdirSync(new URL(`../eval/jurisdictions/${dir}/`, import.meta.url)).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync(new URL(`../eval/jurisdictions/${dir}/${f}`, import.meta.url))));
const files = readdirSync(new URL('../src/clock/jurisdictions/', import.meta.url)).filter(f => f.endsWith('.json'));

test('every state file fits the schema and is named for its id', () => {
  for (const f of files) {
    const j = JSON.parse(readFileSync(new URL(`../src/clock/jurisdictions/${f}`, import.meta.url)));
    assert.deepEqual(validateJurisdiction(j), [], f);
    assert.equal(`${j.id}.json`, f);
  }
});

// One test per check, each looping over every state, so the count node reports is the count the README states
// (test/copy.test.js counts test( lines). The states and cases each covers are in the test's name.
const GOLDEN = read('golden'), CALS = read('calendars');
const builtGolden = GOLDEN.filter(g => isBuilt(jurisdiction(g.id)));
const nCases = builtGolden.reduce((n, g) => n + g.cases.length + (g.extended?.length || 0), 0);

test(`golden cases from each statute: ${builtGolden.length} built states, ${nCases} cases (${GOLDEN.length - builtGolden.length} unbuilt skipped)`, () => {
  for (const g of builtGolden) {
    const j = jurisdiction(g.id);
    assert.equal(j.id, g.id);
    for (const c of g.cases) assert.equal(dueDate(j, c.received, !!c.afterHours), c.due, `${g.id}: ${c.why}`);
    for (const c of g.extended || []) assert.equal(extendedDue(j, c.received, !!c.afterHours), c.due, `${g.id}: ${c.why}`);
  }
});

// openForLocalBodies: days the State closes and a local body can work through. The clock counts them, so it never gives
// a local clerk a later date than the body's own count; the official list stays in the file as published.
test(`holiday tables match each state's official calendar, less the State-only closures a local body can work through: ${CALS.length} states`, () => {
  for (const cal of CALS) {
    const j = jurisdiction(cal.id);
    assert.equal(j.id, cal.id);
    const H = holidaySet(j), localOpen = new Set(cal.openForLocalBodies?.dates || []);
    if (localOpen.size) assert.ok(cal.openForLocalBodies.why, `${cal.id}: says why`);
    for (const [y, { dates }] of Object.entries(cal.years)) assert.deepEqual([...H].filter(d => d.startsWith(`${y}-`)).sort(), dates.filter(d => !localOpen.has(d)), `${cal.id} ${y}`);
  }
});
