// The jurisdiction engine (src/clock/engine.js): every file is valid and verified, the generated index matches the
// files, and Kentucky in the engine is the frozen kentucky.js on every date 2024 to 2027.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateJurisdiction } from '../src/clock/schema.js';
import INDEX from '../src/clock/jurisdictions/index.js';
import { jurisdiction, dueDate, isBuilt, NOT_BUILT } from '../src/clock/engine.js';
import { dueDate as kyDue } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';
import { normalize, zipSection } from '../eval/jurisdictions/verify.mjs';

const DIR = new URL('../src/clock/jurisdictions/', import.meta.url);
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(f, DIR), 'utf8')));
const addDay = d => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
const DATES = (() => { const out = []; for (let d = '2024-01-01'; d <= '2027-12-31'; d = addDay(d)) out.push(d); return out; })();

test('every jurisdiction file passes the schema, and the generated index is exactly the files', () => {
  for (const j of files) assert.deepEqual(validateJurisdiction(j), [], j.id);
  assert.deepEqual(INDEX, Object.fromEntries(files.map(j => [j.id, j])));
});

test('the schema rejects a file with no verified-quote fields and a bad unit', () => {
  const bad = validateJurisdiction({ id: 'XX', name: '', clock: { unit: 'fortnights', count: 0 }, receipt: {}, rules: [] });
  for (const want of ['id:', 'name:', 'clock.unit', 'clock.count', 'receipt:', 'rules: at least one']) assert.ok(bad.some(x => x.startsWith(want)), want);
});

test('Kentucky and federal FOIA are built: every rule verified against the official text', () => {
  for (const id of ['ky', 'us-federal']) assert.ok(isBuilt(jurisdiction(id)), id);
});

test('a jurisdiction with one unverified rule has no clock at all', () => {
  const j = structuredClone(jurisdiction('us-federal'));
  j.rules[1].status = 'unverified';
  assert.equal(isBuilt(j), false);
  assert.equal(dueDate(j, '2026-12-14'), null);
  assert.match(NOT_BUILT, /won't guess a deadline/);
});

test("Kentucky in the engine is kentucky.js on all 2,922 cases (every date 2024 to 2027, in and after hours)", () => {
  const ky = jurisdiction('ky'), H = new Set(KY_HOLIDAYS.dates);
  let n = 0;
  for (const d of DATES) for (const after of [false, true]) { assert.equal(dueDate(ky, d, after), kyDue(d, H, after), `${d} ${after}`); n++; }
  assert.equal(n, 2922);
});

test('quote matching ignores only typography, so one changed word fails', () => {
  const page = normalize('determine within 20 days (excepting Saturdays, Sundays, and legal public holidays) after the receipt');
  assert.ok(page.includes(normalize('determine within 20 days (excepting Saturdays, Sundays, and legal public holidays)')));
  assert.ok(normalize('New Year’s Day — January 1').includes(normalize("New Year's Day -- January 1")));
  assert.ok(!page.includes(normalize('determine within 30 days (excepting Saturdays')));
});

test('holiday rule features: offset, even years, Easter, and a per-holiday observed shift', async () => {
  const { holidaysFor, easter } = await import('../src/clock/engine.js');
  assert.deepEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28'].map((d, i) => easter(2024 + i) === d), [true, true, true, true]);
  const j = { id: 'xx-test', holidays: {
    fixed: [{ name: 'Fixed, no shift', month: 7, day: 4, observed: { saturday: 0, sunday: 0 } }],
    nth: [{ name: 'Day after Thanksgiving', month: 11, weekday: 4, n: 4, offset: 1 }, { name: 'Election Day', month: 11, weekday: 1, n: 1, offset: 1, years: 'even' }],
    easter: [{ name: 'Good Friday', offset: -2 }], observed: { saturday: -1, sunday: 1 } } };
  assert.deepEqual(holidaysFor(j, 2026), ['2026-04-03', '2026-07-04', '2026-11-03', '2026-11-27']); // July 4 2026 is a Saturday, not moved
  assert.deepEqual(holidaysFor(j, 2027), ['2027-03-26', '2027-07-04', '2027-11-26']); // odd year: no Election Day
});

test('a conditional clock counts no date; agency closure days are skipped, Kentucky included, frozen files untouched', async () => {
  const { counts } = await import('../src/clock/engine.js');
  const fed = structuredClone(jurisdiction('us-federal'));
  assert.equal(dueDate(fed, '2026-12-14', false, ['2026-12-15']), '2027-01-14', 'one closed day moves the date one working day');
  fed.clock.kind = 'conditional'; fed.clock.condition = 'only for records in active use.';
  assert.equal(counts(fed), false);
  assert.equal(dueDate(fed, '2026-12-14'), null);
  assert.deepEqual(validateJurisdiction({ ...fed, clock: { ...fed.clock, condition: undefined } }).filter(x => x.startsWith('clock.condition')).length, 1);
  // 25-ORD-115: flooding closed the offices, and the Attorney General moved the deadline. One closed day, one day later.
  assert.equal(dueDate(jurisdiction('ky'), '2026-12-14'), '2026-12-21');
  assert.equal(dueDate(jurisdiction('ky'), '2026-12-14', false, ['2026-12-16']), '2026-12-22');
});

test("a closure day on day zero moves it, in dueDate as in dueTrace (lane e2's property case)", async () => {
  const { dueTrace } = await import('../src/clock/engine.js');
  const j = { id: 'xx-dz', name: 'X', law: 'x', clock: { count: 1, unit: 'business', words: 'one', unitWords: 'business day', citation: 'x', requires: 'decide-and-notify' },
    receipt: { afterHoursNextDay: true, closedDayMovesDayZero: true }, holidays: { fixed: [], nth: [{ name: 'Presidents', month: 2, weekday: 1, n: 3 }] },
    rules: [{ id: 'clock', citation: 'x', quote: 'x', urls: ['https://x'], status: 'verified' }] };
  // Sat 2024-02-17 received; Mon the 19th a holiday; office closed Tue the 20th: day zero Wed the 21st, due Thu the 22nd.
  assert.equal(dueDate(j, '2024-02-17', false, ['2024-02-20']), '2024-02-22');
  assert.equal(dueTrace(j, '2024-02-17', false, ['2024-02-20']).due, '2024-02-22');
});

test("a section is read from the Legislature's bulk zip: the active row's .lob, tags stripped, the old version ignored", async () => {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'zipsection-'));
  const row = (code, sec, lob, active) => [`GOV${sec}`, code, sec, '2026', '899', '1', 'NULL', 'id', 'NULL', 'NULL', 'NULL', 'NULL', 'NULL', 'Amended', lob, active, 'LEG_ESI', 'NULL'].map(f => f === 'NULL' || f === lob ? f : `\`${f}\``).join('\t');
  writeFileSync(join(dir, 'LAW_SECTION_TBL.dat'), [row('GOV', '7922.535.', 'LAW_SECTION_TBL_1.lob', 'N'), row('GOV', '7922.535.', 'LAW_SECTION_TBL_2.lob', 'Y'), row('CCP', '12.', 'LAW_SECTION_TBL_3.lob', 'Y')].join('\n') + '\n');
  writeFileSync(join(dir, 'LAW_SECTION_TBL_1.lob'), '<caml:Content><p>(a) within 10 days</p></caml:Content>');
  writeFileSync(join(dir, 'LAW_SECTION_TBL_2.lob'), '<caml:Content><p>(a) within 10 business days from receipt of the request, determine</p></caml:Content>');
  writeFileSync(join(dir, 'LAW_SECTION_TBL_3.lob'), '<p>other code</p>');
  execFileSync('zip', ['-q', '-j', join(dir, 'pubinfo.zip'), ...['LAW_SECTION_TBL.dat', 'LAW_SECTION_TBL_1.lob', 'LAW_SECTION_TBL_2.lob', 'LAW_SECTION_TBL_3.lob'].map(f => join(dir, f))]);
  const s = zipSection(join(dir, 'pubinfo.zip'), 'GOV', '7922.535');
  assert.equal(s.member, 'LAW_SECTION_TBL_2.lob');
  assert.equal(normalize(s.text), '(a) within 10 business days from receipt of the request, determine');
  assert.throws(() => zipSection(join(dir, 'pubinfo.zip'), 'GOV', '6700'), /not an active section/);
});
