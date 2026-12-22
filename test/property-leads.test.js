// Property tests for the search lead ledger (lane Q, EXTRACTION #50; lane 6d's src/ledger/leads.js). fast-check, fixed seed.
// Oracle, from Valencia-Lucena (lanes/declare/CITATIONS.md) as the file states it: every person the graph connected to
// the keyword hits who isn't a custodian, and every space with linked pages the clerk couldn't open, is a lead; any
// lead without a disposition keeps the gate closed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { leadsOf, openLeads, leadReasons, setDisposition, clearDisposition, markOpenLeadsOutOfScope, DISPOSITIONS, DISPOSITION_HELP, dispositionLine } from '../src/ledger/leads.js';

const SEED = 20261215, RUNS = 1000;
const ran = {};
const check = (name, prop, runs = RUNS) => { fc.assert(prop, { seed: SEED, numRuns: runs }); ran[name] = runs; };
after(() => console.log(`[property-leads] seed ${SEED}; ${Object.keys(ran).length} properties; generated runs: ${Object.values(ran).reduce((a, b) => a + b, 0)}`));

const IDS = ['a1', 'a2', 'a3', 'a4'], SPACES = ['HR', 'ROADS', 'LEGAL'];
const KINDS = ['searched', 'out-of-scope', 'inaccessible', 'unavailable'];
const arb = fc.record({
  custodians: fc.subarray(IDS),
  people: fc.subarray(IDS),
  itemPeople: fc.subarray(IDS),
  blind: fc.option(fc.subarray(SPACES).map(s => s.map(spaceKey => ({ spaceKey, count: 2 }))), { nil: null }),
  disposed: fc.subarray([...IDS.map(i => `person:${i}`), ...SPACES.map(s => `space:${s}`)]),
  kind: fc.constantFrom(...KINDS),
}).map(s => ({
  s,
  ledger: {
    requestKey: 'REC-9', received: '2026-12-01', runs: [{}], records: { r1: { candidate: { workItem: { key: 'PWIT-1', people: s.itemPeople.map(accountId => ({ accountId, name: accountId, role: 'reporter' })) } } } },
    scope: { custodians: s.custodians.map(accountId => ({ accountId, name: accountId })) },
    suggestions: { people: s.people.map(accountId => ({ accountId, name: `Person ${accountId}`, hits: 1, workItems: [{ key: 'ISR-1' }] })) },
    leadDispositions: Object.fromEntries(s.disposed.map(id => [id, { kind: s.kind, note: 'Checked.', at: '2026-12-02' }])),
  },
}));
const oracleOpen = ({ s }) => [
  ...[...new Set([...s.people, ...s.itemPeople])].filter(p => !s.custodians.includes(p)).map(p => `person:${p}`),
  ...(s.blind || []).map(b => `space:${b.spaceKey}`),
].filter(id => !s.disposed.includes(id)).sort();

test('property: an unresolved lead keeps the gate closed, and the gate line names exactly the open leads', () => {
  check('open leads match oracle', fc.property(arb, c => {
    const open = openLeads(c.ledger, c.s.blind).map(l => l.id).sort();
    assert.deepEqual(open, oracleOpen(c));
    assert.equal(leadReasons(c.ledger, c.s.blind).length > 0, open.length > 0);
  }));
});

test('property: disposing of every open lead opens the lead gate; clearing one closes it again', () => {
  check('dispose and clear', fc.property(arb, fc.nat(), (c, k) => {
    if (!oracleOpen(c).length) return;
    const done = markOpenLeadsOutOfScope(c.ledger, c.s.blind, 'Not part of the request.', 'acc1', '2026-12-02');
    assert.deepEqual(leadReasons(done, c.s.blind), []);
    const all = leadsOf(done, c.s.blind);
    const again = clearDisposition(done, all[k % all.length].id);
    assert.equal(openLeads(again, c.s.blind).length, 1, 'clearing one lead keeps the others');
    assert.equal(leadReasons(again, c.s.blind).length, 1);
  }));
});

test('property: a disposition needs a known kind, a reason for out of scope, and never lands after a send', () => {
  check('disposition rules', fc.property(arb, fc.constantFrom(...KINDS, 'resolved', ''), fc.constantFrom('', '  ', 'Asked the clerk.'), fc.boolean(), (c, kind, note, sent) => {
    const l = sent ? { ...c.ledger, responded: { at: '2026-12-03' } } : c.ledger;
    const id = leadsOf(l, c.s.blind)[0]?.id || 'person:zz';
    let out = null;
    try { out = setDisposition(l, id, kind, note, 'acc1', '2026-12-02'); } catch { /* refused */ }
    const allowed = !sent && KINDS.includes(kind) && (kind !== 'out-of-scope' || note.trim());
    assert.equal(!!out, !!allowed, `${kind} ${JSON.stringify(note)} sent=${sent}`);
    if (out) assert.equal(out.leadDispositions[id].by, 'acc1');
  }));
});

// Mutants that survived run 1 in leads.js.
test('leads from a ledger with missing parts: no scope, no suggestions, no ledger, blind-spot rows without a space', () => {
  assert.deepEqual(leadsOf(null), []);
  assert.deepEqual(leadsOf({}), []);
  const people = { suggestions: { people: [{ accountId: 'a1', name: 'Pat', hits: 2, workItems: [{ key: 'ISR-1' }, { key: 'ISR-2' }] }, { name: 'No id' }] } };
  const l = leadsOf(people, [null, { count: 3 }, { spaceKey: 'HR', count: 1 }]);
  assert.deepEqual(l.map(x => [x.id, x.label, x.via]), [
    ['person:a1', 'Pat', 'connected to 2 keyword hits through ISR-1, ISR-2'],
    ['space:HR', 'Space HR', "1 linked page the clerk can't open (restricted or deleted)"],
  ]);
  assert.deepEqual(leadsOf({ scope: {}, suggestions: { people: [{ accountId: 'a1', name: 'Pat', hits: 1 }] } }).map(x => x.via), ['connected to 1 keyword hit through ']);
});

test('the gate line names the first three open leads and counts the rest', () => {
  const people = n => ({ suggestions: { people: Array.from({ length: n }, (_, i) => ({ accountId: `a${i}`, name: `P${i}`, hits: 1, workItems: [] })) } });
  assert.match(leadReasons(people(1))[0], /^1 lead from the graph has no disposition \(P0\): mark it /);
  assert.match(leadReasons(people(3))[0], /^3 leads from the graph have no disposition \(P0, P1, P2\): mark each /);
  assert.match(leadReasons(people(6))[0], /\(P0, P1, P2 and 3 more\)/);
});

test('a disposition: a note up to 500 characters, a well-formed lead id, and nothing cleared after a send', () => {
  const l = { requestKey: 'REC-9', leadDispositions: { 'person:a1': { kind: 'searched' }, 'person:a2': { kind: 'searched' } } };
  assert.ok(setDisposition(l, 'person:a3', 'searched', 'x'.repeat(500), 'acc1'));
  assert.throws(() => setDisposition(l, 'person:a3', 'searched', 'x'.repeat(501), 'acc1'), /under 500/);
  for (const id of ['xperson:a', 'person:a b', 'person:', 'space:HR x', 'team:a', '']) assert.throws(() => setDisposition(l, id, 'searched', '', 'acc1'), /Unknown lead/, id);
  assert.deepEqual(Object.keys(clearDisposition(l, 'person:a1').leadDispositions), ['person:a2']);
  assert.deepEqual(clearDisposition({ requestKey: 'REC-9' }, 'person:a1').leadDispositions, {});
  assert.throws(() => clearDisposition({ ...l, responded: { at: 'x' } }, 'person:a1'), /already sent/);
  assert.throws(() => clearDisposition({ ...l, sending: { at: 'x' } }, 'person:a1'), /already sent/);
});

test('every disposition has help text for the panel', () => {
  for (const k of Object.keys(DISPOSITIONS)) assert.ok(DISPOSITION_HELP[k]?.length > 10, k);
  assert.match(DISPOSITION_HELP['out-of-scope'], /reason is required/);
});

test('a person the graph names twice is one lead with both reasons; a missing name, a null suggestion and a record without a work item are handled', () => {
  const ledger = {
    scope: { custodians: [{ accountId: 'c1' }] },
    suggestions: { people: [null, { accountId: 'a1', name: 'Pat', hits: 1, workItems: [{ key: 'ISR-1' }] }, { accountId: 'a2', hits: 3 }, { accountId: 'c1', name: 'Custodian', hits: 2 }] },
    records: {
      r1: { candidate: { workItem: { key: 'PWIT-1', people: [{ accountId: 'a1', name: 'Pat', role: 'reporter' }, { accountId: 'a1', name: 'Pat', role: 'reporter' }] } } },
      r2: { candidate: { pageAri: 'x' } },
      r3: {},
    },
  };
  assert.deepEqual(leadsOf(ledger).map(l => [l.id, l.label, l.via, l.disposition]), [
    ['person:a1', 'Pat', 'connected to 1 keyword hit through ISR-1; reporter of PWIT-1, a work item among the records', null],
    ['person:a2', 'A person', 'connected to 3 keyword hits through ', null],
  ]);
  assert.deepEqual(leadsOf({ scope: { custodians: [] }, records: { r1: { candidate: { workItem: { key: 'PWIT-2', people: [{ accountId: 'b1', name: 'Lee', role: 'assignee' }] } } } } }).map(l => l.via), ['assignee of PWIT-2, a work item among the records']);
});

// Found Dec 15, the work-item twin of the null suggestion; N1 fixed it in 9deddc8. A null in candidate.workItem.people
// used to throw (p.role), so the gate threw instead of refusing.
test('a null person on a work item record is skipped, as a null suggestion is', () => {
  const ledger = { records: { r1: { candidate: { workItem: { key: 'PWIT-1', people: [null, { accountId: 'b1', name: 'Lee', role: 'assignee' }] } } } } };
  assert.deepEqual(leadsOf(ledger).map(l => l.id), ['person:b1']);
});

test('a space lead: its kind, its count in words, and the disposition line the declaration prints', () => {
  assert.deepEqual(leadsOf({}, [{ spaceKey: 'HR', count: 3 }]).map(l => [l.id, l.kind, l.label, l.via]), [['space:HR', 'space', 'Space HR', "3 linked pages the clerk can't open (restricted or deleted)"]]);
  assert.equal(leadsOf({ suggestions: { people: [{ accountId: 'a1', name: 'Pat', hits: 1 }] } })[0].kind, 'person');
  assert.equal(dispositionLine({ kind: 'searched' }), 'Searched');
  assert.equal(dispositionLine({ kind: 'out-of-scope', note: 'Not part of the request.' }), 'Out of scope: Not part of the request.');
});
