import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, setRelevance } from '../src/ledger/state.js';
import { setDisposition } from '../src/ledger/leads.js';
import { page, requestClockWith, searchEvidenceWith, decisionCoverageWith, unresolvedLeadsWith, openRequestsWith, verifyRecordWith } from '../src/agents/tools.js';
import { ledgerHash } from '../src/ledger/state.js';
import { readFileSync } from 'node:fs';
import { requestKeyOf, writeKeyOf } from '../src/ledger/agent.js';
import { jurisdiction } from '../src/clock/engine.js';
import { dueOf } from '../src/clock/law.js';

const cand = id => ({ pageAri: `ari:cloud:confluence:c:page/${id}`, pageId: id, title: `Page ${id}`, paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3' }] });
const run = { at: '2026-11-14T15:00:00Z', ms: 1, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0 } };
function ledger(extra = {}) {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-12-01', scope: { custodians: [{ name: 'Alana Grant', accountId: 'a' }], from: '2026-09-01', to: '2026-11-10', keywordPhrase: 'signal' } });
  l = mergeRun(l, run, ['3', '1', '2'].map(cand));
  l = setRelevance(l, cand('2').pageAri, false, 'unrelated');
  l.suggestions = { people: [{ accountId: 'c', name: 'Cassi Owens', hits: 1, workItems: [{ key: 'PWIT-11' }] }, { accountId: 'd', name: 'Dev Rao', hits: 2, workItems: [{ key: 'TRAF-4' }] }] };
  return { ...l, ...extra };
}
const deps = (l, visible = true, blind = null) => ({ visible: async () => visible, ledger: async () => l, blind: async () => blind });
const parse = async p => JSON.parse(await p);

test('every tool tells empty from inaccessible from not started', async () => {
  for (const tool of [requestClockWith, searchEvidenceWith, decisionCoverageWith, unresolvedLeadsWith]) {
    assert.equal((await parse(tool({ requestKey: 'REC-1' }, deps(ledger(), false)))).status, 'not-visible');
    assert.equal((await parse(tool({ requestKey: 'REC-1' }, deps(null)))).status, 'no-search-record');
    assert.equal((await parse(tool({}, deps(ledger())))).status, 'not-visible');
  }
  // A visible request with every lead recorded is "ok" with zero items, never an error.
  const done = setDisposition(setDisposition(ledger(), 'person:c', 'searched', '', 'x'), 'person:d', 'unavailable', '', 'x');
  const r = await parse(unresolvedLeadsWith({ requestKey: 'REC-1' }, deps(done)));
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.leads, { items: [], page: { limit: 25, cursor: '0', nextCursor: null, total: 0 } });
});

test('pagination is explicit and ids are stable', async () => {
  const p1 = await parse(searchEvidenceWith({ requestKey: 'REC-1', limit: 2 }, deps(ledger())));
  assert.deepEqual(p1.records.items.map(r => r.id), [cand('1').pageAri, cand('2').pageAri]);
  assert.deepEqual(p1.records.page, { limit: 2, cursor: '0', nextCursor: '2', total: 3 });
  const p2 = await parse(searchEvidenceWith({ requestKey: 'REC-1', limit: 2, cursor: p1.records.page.nextCursor }, deps(ledger())));
  assert.deepEqual(p2.records.items.map(r => r.id), [cand('3').pageAri]);
  assert.equal(p2.records.page.nextCursor, null);
  assert.deepEqual(page([{ id: 'b' }, { id: 'a' }], { limit: 500 }).page.limit, 100);
  const leads = await parse(unresolvedLeadsWith({ requestKey: 'REC-1' }, deps(ledger(), true, [{ spaceKey: 'HR', count: 1 }])));
  assert.deepEqual(leads.leads.items.map(l => l.id), ['person:c', 'person:d', 'space:HR']);
});

test('get-request-clock returns N1\'s trace, which agrees with the due date', async () => {
  const r = await parse(requestClockWith({ requestKey: 'REC-1' }, deps(ledger())));
  assert.equal(r.status, 'ok');
  assert.equal(r.due, dueOf(ledger()));
  assert.equal(r.trace.due, r.due);
  assert.ok(Array.isArray(r.trace.counted) && r.trace.counted.length > 0);
});

test('get-decision-coverage counts what is left for the clerk; get-search-evidence carries the declaration\'s facts', async () => {
  const c = await parse(decisionCoverageWith({ requestKey: 'REC-1' }, deps(ledger())));
  assert.deepEqual([c.counts.records, c.counts.noRelevance, c.counts.notResponsive], [3, 2, 1]);
  const e = await parse(searchEvidenceWith({ requestKey: 'REC-1' }, deps(ledger())));
  assert.ok(e.methods.length && Array.isArray(e.failures) && e.notSearched.length && /^[0-9a-f]{12}$/.test(e.queryVersion));
});

const issue = (key, created, done = false) => ({ key, fields: { summary: `Request ${key}`, created, status: { statusCategory: { key: done ? 'done' : 'new' } } } });
test('list-open-requests: the docket by due date for the project asked, unstarted tickets only in the seeded project, nothing written', async () => {
  const jqls = [];
  const d = (seeded = 'REC') => ({
    seed: async () => ({ target: { jsmProjectKey: seeded } }), site: async () => jurisdiction('ky'), today: () => '2026-12-16', sent: async () => ({}),
    ledger: async k => (k === 'REC-1' ? ledger({ received: '2026-12-15' }) : null),
    search: async jql => (jqls.push(jql), jql.includes('is not EMPTY') ? [issue('REC-1', '2026-12-15T10:00:00Z')] : [issue('REC-2', '2026-12-01T10:00:00Z')]),
  });
  const r = await parse(openRequestsWith({}, d()));
  assert.equal(r.status, 'ok');
  assert.equal(r.projectKey, 'REC');
  assert.deepEqual(r.requests.map(x => [x.key, x.state, x.estimate, x.undecided]), [['REC-2', 'overdue', true, null], ['REC-1', 'on-track', false, 2]]);
  assert.ok(jqls.every(q => q.startsWith('project = REC ')));
  // Another project: only requests with a search record, as on the queue page.
  assert.deepEqual((await parse(openRequestsWith({ projectKey: 'rec' }, d('OTHER')))).requests.map(x => x.key), ['REC-1']);
  assert.equal((await parse(openRequestsWith({ projectKey: 'REC; DROP' }, d()))).status, 'not-visible');
  assert.equal((await parse(openRequestsWith({}, { ...d(), search: async () => null }))).status, 'not-visible');
});

test('verify-search-record: the three checks as the user, GETs only, and no log page tag', async () => {
  const l = ledger();
  const sent = { ...l, responded: { at: '2026-12-15T18:00:00Z', ledgerHash: ledgerHash(l), logPageId: '77', logPageVersion: 2, logPageUrl: 'https://x/wiki/77', files: [{ name: 'a.pdf' }] } };
  const calls = [];
  const get = async (product, method, path) => {
    calls.push([product, method, String(path?.value ?? path)]);
    const p = String(path?.value ?? path);
    if (p.includes('/user?')) return { ok: true, json: { displayName: 'Mallory Editor' } };
    if (p.includes('attachment')) return { ok: true, json: { fields: { attachment: [{ filename: 'a.pdf' }] } } };
    if (p.includes('version=2')) return { ok: true, json: { body: { storage: { value: `<p>${sent.responded.ledgerHash}</p>` } }, version: { number: 2 } } };
    return { ok: true, json: { body: { storage: { value: '<p>changed</p>' } }, version: { number: 3, authorId: 'm' } } };
  };
  const r = await parse(verifyRecordWith({ requestKey: 'REC-1' }, { ...deps(sent), get }));
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.lines.map(x => x.ok), [true, false, true]);
  assert.match(r.lines[1].text, /edited after the response was sent \(version 3\).*Mallory Editor/);
  assert.equal(r.state, 'differs');
  assert.equal(r.pageRead, undefined);
  assert.ok(calls.length === 4 && calls.every(([, m]) => m === 'GET'), JSON.stringify(calls));
  assert.ok(!calls.some(([, , p]) => p.includes('/properties')), 'no banner tag');
  const blind = await parse(verifyRecordWith({ requestKey: 'REC-1' }, { ...deps(sent), get: async (p, m, path) => (String(path?.value ?? path).includes('attachment') ? { ok: false, status: 404 } : get(p, m, path)) }));
  assert.deepEqual(blind.lines.map(x => x.ok), [true, false, null], 'unread is null for an agent, never false');
  assert.equal((await parse(verifyRecordWith({ requestKey: 'REC-1' }, { ...deps(l), get }))).status, 'not-sent');
  assert.equal((await parse(verifyRecordWith({ requestKey: 'REC-1' }, { ...deps(sent, false), get }))).status, 'not-visible');
});

test('the read-only tools write nothing: no storage writes and only GET requests in their source', () => {
  const src = readFileSync(new URL('../src/agents/tools.js', import.meta.url), 'utf8');
  const verify = readFileSync(new URL('../src/ledger/verify.js', import.meta.url), 'utf8');
  const readCheck = verify.slice(verify.indexOf('export async function readCheck'));
  for (const s of [src, readCheck]) {
    assert.ok(!/kv\.(set|delete)|storage\.|tagLogPage/.test(s), 'a storage write or tag');
    assert.ok(!/'(POST|PUT|DELETE|PATCH)'/.test(s), 'a non-GET request');
  }
});

test('an explicit requestKey beats the issue the user is viewing; the viewed issue only when none is given; a bad key is named', async () => {
  const ctx = { context: { jira: { issueKey: 'REC-58' } } };
  assert.deepEqual(requestKeyOf({ ...ctx, requestKey: 'REC-56' }).key, 'REC-56');
  assert.deepEqual(requestKeyOf({ ...ctx, requestKey: ' rec-56 ' }).key, 'REC-56');
  assert.equal(requestKeyOf(ctx).key, 'REC-58');
  assert.equal(requestKeyOf({ ...ctx, requestKey: '' }).key, 'REC-58');
  assert.deepEqual(requestKeyOf({ ...ctx, requestKey: 'the one about signals' }), { key: null, asked: 'the one about signals' });
  // Through a tool: the ledger read is the asked request's, and the answer names it.
  const asked = [];
  const d = { visible: async k => (asked.push(k), k !== 'REC-404'), ledger: async k => (k === 'REC-56' ? ledger() : null), blind: async () => null };
  const r = await parse(decisionCoverageWith({ ...ctx, requestKey: 'REC-56' }, d));
  assert.equal(r.status, 'ok');
  assert.equal(r.requestKey, 'REC-56');
  assert.equal((await parse(decisionCoverageWith(ctx, d))).requestKey, 'REC-58');
  const missing = await parse(verifyRecordWith({ ...ctx, requestKey: 'REC-404' }, { ...d, get: async () => assert.fail('no reads past a missing key') }));
  assert.deepEqual([missing.status, missing.requestKey], ['not-visible', 'REC-404']);
  assert.match(missing.message, /REC-404 doesn't exist or you can't open it/);
  const bad = await parse(requestClockWith({ ...ctx, requestKey: 'signals' }, d));
  assert.deepEqual([bad.status, bad.requestKey], ['not-visible', 'signals']);
  assert.deepEqual(asked, ['REC-56', 'REC-58', 'REC-404']);
  // The Rovo actions in src/rovo.js resolve the key the same way.
  const rovo = readFileSync(new URL('../src/rovo.js', import.meta.url), 'utf8');
  assert.equal((rovo.match(/requestKeyOf\(payload\)/g) || []).length, 2);
  assert.equal((rovo.match(/writeKeyOf\(payload\)/g) || []).length, 2);
});

test('the two tools that save refuse a key other than the viewed request, and take an explicit key when nothing is viewed (MCP)', async () => {
  const ctx = { context: { jira: { issueKey: 'REC-58' } } };
  assert.equal(writeKeyOf({ ...ctx, requestKey: 'REC-56' }).elsewhere, 'Open REC-56 to propose a scope or draft decisions for it. Nothing was saved.');
  assert.equal(writeKeyOf({ ...ctx, requestKey: 'rec-58' }).elsewhere, undefined);
  assert.deepEqual([writeKeyOf(ctx).key, writeKeyOf(ctx).elsewhere], ['REC-58', undefined]);
  assert.deepEqual([writeKeyOf({ requestKey: 'REC-56' }).key, writeKeyOf({ requestKey: 'REC-56' }).elsewhere], ['REC-56', undefined]);
  // draft-decisions from REC-58 about REC-56: refused before any read, nothing drafted or stored.
  const { draftWith } = await import('../src/rovo.js');
  const out = await draftWith({ ...ctx, requestKey: 'REC-56' }, { draftStep: async () => assert.fail('drafted'), now: () => 0 });
  assert.match(out, /^Open REC-56 to propose a scope or draft decisions for it/);
  // propose-scope takes the same guard before its read and its kv.set.
  const rovo = readFileSync(new URL('../src/rovo.js', import.meta.url), 'utf8');
  const propose = rovo.slice(rovo.indexOf('export async function proposeScope'), rovo.indexOf('kv.set(`proposal:'));
  assert.ok(propose.includes('writeKeyOf(payload)') && propose.indexOf('if (elsewhere) return elsewhere') < propose.indexOf('readIssue'));
});
