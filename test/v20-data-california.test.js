// California's rule changed on January 1, 2027: 10 days before it, 10 business days from it (Gov. Code 7922.535, AB 1821).
// The date a request was received picks the rule. Every date below was counted by hand from the two texts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jurisdiction, jurisdictionIds, jurisdictionList, ruleOn, offered, isBuilt, counts, dueDate, extendedDue, dueTrace, holidaySet, NOT_BUILT } from '../src/clock/engine.js';
import { law, lawOf, jurisdictionOf, dueOf, daysLeftOf } from '../src/clock/law.js';
import { validateJurisdiction } from '../src/clock/schema.js';
import { docketRows } from '../src/ledger/docket.js';
import { requestClockWith } from '../src/agents/tools.js';

const ca = jurisdiction('ca');
const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const weekday = d => new Date(`${d}T00:00:00Z`).getUTCDay();
const ledger = (received, more = {}) => ({ requestKey: 'REC-1', jurisdiction: 'ca', received, records: {}, runs: [], ...more });
const EXTENDED = { clockEvents: [{ kind: 'unusual-circumstances', from: '2026-12-28', to: null, note: 'Records at a field office.' }] };

test('California: both versions are built from verified quotes, the file itself has no clock, and no other state changed', () => {
  assert.deepEqual(validateJurisdiction(ca), []);
  assert.equal(isBuilt(ca), false);
  assert.equal(counts(ca), false);
  assert.ok(offered(ca) && jurisdictionList().find(x => x.id === 'ca').built, 'the setup list offers it');
  for (const v of ca.versions) assert.ok(isBuilt(ruleOn(ca, v.from || v.through)), v.applies);
  for (const id of jurisdictionIds()) if (id !== 'ca') assert.equal(ruleOn(jurisdiction(id), '2027-01-01'), jurisdiction(id), id);
  const broken = change => { const j = structuredClone(ca); change(j.versions); return validateJurisdiction(j); };
  assert.ok(broken(v => { v[1].from = '2027-01-02'; }).some(x => x.startsWith('versions[1].from')), 'a gap');
  assert.ok(broken(v => { v[1].from = '2026-12-31'; }).some(x => x.startsWith('versions[1].from')), 'an overlap');
  assert.ok(broken(v => { delete v[0].applies; }).some(x => x.startsWith('versions[0].applies')));
  const half = structuredClone(ca); half.versions[1].rules[0].status = 'unverified';
  assert.equal(offered(half), false, 'one unverified version and the state is not offered');
});

test('California: due dates and extensions on both sides of January 1, 2027', () => {
  for (const [received, due, extended, why] of [
    ['2025-03-03', '2025-03-13', '2025-03-27', 'the 10-day rule, before the 2026 wording'],
    ['2026-12-17', '2026-12-27', '2027-01-10', 'a Sunday, left where it falls'],
    ['2026-12-22', '2027-01-01', '2027-01-15', 'the extension crosses the change and stays in calendar days'],
    ['2026-12-31', '2027-01-10', '2027-01-24', 'the last day of the 10-day rule'],
    ['2027-01-01', '2027-01-15', '2027-02-04', 'the first day of the 10-business-day rule'],
    ['2027-01-11', '2027-01-25', '2027-02-12', 'Martin Luther King, Jr. Day, January 18, counts'],
    ['2027-02-08', '2027-02-23', '2027-03-15', "Lincoln Day counts, Presidents' Day, February 15, doesn't"],
    ['2027-06-28', '2027-07-13', '2027-08-02', 'July 4 is a Sunday, so Monday, July 5 is skipped'],
    ['2027-11-01', '2027-11-16', '2027-12-07', 'Veterans Day skipped; the extension skips Thanksgiving and counts the Friday after'],
    ['2027-12-20', '2028-01-03', '2028-01-21', 'Christmas and New Year\'s Day are Saturdays, so no weekday is skipped'],
  ]) {
    assert.equal(dueDate(ca, received), due, why);
    assert.equal(extendedDue(ca, received), extended, `extension: ${why}`);
    assert.equal(dueOf(ledger(received)), due, why);
    assert.equal(dueOf(ledger(received, EXTENDED)), extended, why);
  }
  assert.equal(dueDate(ca, '2026-12-31', true), '2027-01-10', 'after hours on December 31 keeps the old rule');
  assert.equal(dueOf(ledger('2026-12-31', { receivedAfterHours: true })), '2027-01-10');
  assert.equal(dueOf(ledger('2027-01-11', { clockEvents: [{ kind: 'agency-closure', from: '2027-01-18', to: '2027-01-18', note: 'Closed for the holiday.' }] })), '2027-01-26', 'an office that closes on the King holiday enters it');
  assert.equal(daysLeftOf(ledger('2026-12-31'), '2027-01-04'), 6, 'calendar days left');
  assert.equal(daysLeftOf(ledger('2027-01-01'), '2027-01-04'), 9, 'business days left');
});

test('California: every received date 2024 to 2028 moves forward, agrees with its trace, and the old rule is the earlier one', () => {
  const rule2027 = ruleOn(ca, '2027-01-01'), only = { ...rule2027, versions: undefined };
  let last = '';
  for (let d = '2024-01-01'; d <= '2028-12-31'; d = add(d, 1)) {
    const due = dueDate(ca, d);
    assert.ok(due > d && due >= last, `${d} due ${due}, the day before ${last}`);
    assert.equal(dueTrace(ca, d).due, due, d);
    if (d < '2027-01-01') {
      assert.equal(due, add(d, 10), d);
      assert.ok(due <= dueDate(only, d) && extendedDue(ca, d) <= extendedDue(only, d), `${d}: the old rule is never the later one`);
    } else assert.ok(weekday(due) % 6 !== 0 && !holidaySet(rule2027).has(due), `${d} due ${due}`);
    last = due;
  }
});

test('California: the panel, letters and the clock tool say which rule applied; a caller that picks none shows no date', async () => {
  const before = lawOf(ledger('2026-12-31')), after = lawOf(ledger('2027-01-01'));
  assert.ok(before.panelLine('2026-12-31', false).startsWith('10 days after receipt on 2026-12-31, under Gov. Code 7922.535(a) (in force through December 31, 2026). Received before January 1, 2027, so the 10-day rule applies.'));
  assert.ok(after.panelLine('2027-01-01', false).startsWith('10 business days after receipt on 2027-01-01, under Gov. Code 7922.535(a) (as amended January 1, 2027). Received on or after January 1, 2027, so the 10-business-day rule applies'));
  assert.match(before.panelLine('2026-12-31', false), /Silcrow's choice\. It gives the earlier date\./);
  assert.equal(before.gives('2027-01-10'), 'Gov. Code 7922.535(a) (in force through December 31, 2026) gives the agency 10 days, ending 2027-01-10, to decide whether to comply.');
  assert.match(before.logDueLine('REC-1', 'a', 'b'), /10 days, counting every day\.$/);
  assert.match(after.logDueLine('REC-1', 'a', 'b'), /10 business days, not counting weekends and eight California holidays\.$/);
  for (const line of [law(ca).panelLine('2026-12-31', false), law(ca).lawGivesUntil('2027-01-10'), law(ca).gives('2027-01-10')]) assert.ok(line.includes(NOT_BUILT), line);
  assert.equal(jurisdictionOf(ledger(undefined)).clock, undefined, 'no received date, no rule');
  const told = async received => JSON.parse(JSON.stringify(await requestClockWith({ requestKey: 'REC-1' }, { visible: async () => true, ledger: async () => ledger(received) })));
  assert.match(JSON.stringify(await told('2026-12-31')), /so the 10-day rule applies/);
  assert.match(JSON.stringify(await told('2027-01-01')), /so the 10-business-day rule applies/);
});

test('California: an unstarted ticket on the docket counts under the rule for its own date, whatever rule is in force today', () => {
  const row = (created, site) => docketRows({ withDue: [], notStarted: [{ key: 'REC-2', fields: { summary: 's', created, status: { statusCategory: { key: 'new' } } } }], ledgers: {}, today: '2027-01-05', site }).rows[0];
  for (const site of [ca, ruleOn(ca, '2027-01-05'), ruleOn(ca, '2026-12-17')]) {
    assert.equal(row('2026-12-30T17:00:00.000Z', site).due, '2027-01-09');
    assert.equal(row('2027-01-04T17:00:00.000Z', site).due, '2027-01-18');
  }
});

test("the verifier reads one section of a remote zip by byte range, and refuses a damaged one", async () => {
  const { mkdtempSync, writeFileSync, readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { createServer } = await import('node:http');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { openZip } = await import('../eval/jurisdictions/verify.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'zip-range-')), names = ['LAW_SECTION_TBL.dat', 'LAW_SECTION_TBL_1.lob', 'OTHER.dat'];
  for (const n of names) writeFileSync(join(dir, n), `${n} `.repeat(500));
  execFileSync('zip', ['-q', '-j', join(dir, 'a.zip'), ...names.map(n => join(dir, n))]);
  let zip = readFileSync(join(dir, 'a.zip'));
  const server = createServer((req, res) => {
    const m = /bytes=(\d+)-(\d+)/.exec(req.headers.range || '');
    if (req.method === 'HEAD' || !m) { res.writeHead(200, { 'content-length': zip.length }); return res.end(); }
    res.writeHead(206); res.end(zip.subarray(Number(m[1]), Number(m[2]) + 1));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${server.address().port}/a.zip`, z = await openZip(url);
    assert.equal((await z.read('LAW_SECTION_TBL_1.lob')).toString(), 'LAW_SECTION_TBL_1.lob '.repeat(500));
    await assert.rejects(z.read('OTHER.dat'), /not in the zip/);
    zip = Buffer.from(zip); const at = zip.indexOf('LAW_SECTION_TBL_1.lob') + 'LAW_SECTION_TBL_1.lob'.length + 40;
    zip[at] ^= 0xff;
    await assert.rejects(z.read('LAW_SECTION_TBL_1.lob'));
  } finally { server.close(); }
});
