import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash, canRespond } from '../src/ledger/state.js';
import { decidedEntries, mergeIndex, earlierFor, decidedFacts, decidedLine, decidedSummary, carriedLine, carryPlan } from '../src/ledger/decided.js';
import { carryDecision } from '../src/ledger/carry.js';
import { renderLetter } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { needCounts, draftProgress, pendingRecords } from '../src/drafts/store.js';
import { benchRows } from '../src/drafts/bench.js';
import { SAMPLE, FOLLOW_UP } from '../src/seed/sample.js';
import { isSeededSample, isFollowUp } from '../src/ledger/answerkey.js';
import { fileAnother } from '../src/setup/plan.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title, extra = {}) => ({
  pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }], ...extra,
});
const run = { at: '2026-12-04T15:00:00.000Z', ms: 100, queries: [], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const scope = { custodians: [{ name: 'Cassi Owens', accountId: 'u1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
const SENT = '2026-12-04T18:00:00.000Z';
const v = (number, createdAt) => ({ latest: { number, createdAt } });
const OLD = '2026-11-01T12:00:00.000Z';

// REC-1 as sent: page 1 released, 2 withheld, 3 not responsive, 4 released with redactions, plus a file and a whiteboard.
function first() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-12-01', scope });
  l = mergeRun(l, run, [cand('1', 'Signal timing plan'), cand('2', 'Complaint reply draft'), cand('3', 'Paving schedule'), cand('4', 'Field notes'),
    cand('5', 'Photo.png', { file: { mimeType: 'image/png', size: 10 } }), cand('6', 'Corridor board', { form: 'whiteboard' })]);
  l = setDisclosure(setRelevance(l, ari('1'), true, 'The plan itself'), ari('1'), true);
  l = setDisclosure(setRelevance(l, ari('2'), true, 'A reply to a complaint'), ari('2'), false, '61.878(1)(i)', 'A draft that was never sent.');
  l = setRelevance(l, ari('3'), false, 'Paving, not signals');
  l = setDisclosure(setRelevance(l, ari('4'), true, 'Notes from the retiming'), ari('4'), true, '61.878(1)(a)', 'A resident phone number.', ['555-0101']);
  l = setDisclosure(setRelevance(l, ari('5'), true, 'Photo of the signal'), ari('5'), true);
  l = setDisclosure(setRelevance(l, ari('6'), true, 'Board for the corridor'), ari('6'), true, null, null, [], true);
  const files = [{ pageAri: ari('1'), name: 'a.html', sha256: 'x', version: 2 }, { pageAri: ari('4'), name: 'b.html', sha256: 'y', version: 5 }, { pageAri: ari('5'), name: 'Photo.png', sha256: 'z' }];
  return { ...l, responded: { at: SENT, files } };
}
const firstVersions = { [ari('1')]: v(2, OLD), [ari('2')]: v(3, OLD), [ari('3')]: v(1, OLD), [ari('4')]: v(5, OLD) };
const index = () => mergeIndex(null, decidedEntries(first(), firstVersions));

// REC-2: pages 1, 2, 3, 4 again and one new page.
function second() {
  const l = newLedger({ requestKey: 'REC-2', received: '2026-12-05', scope: { ...scope, keywordPhrase: '5th and Main' } });
  return mergeRun(l, run, [cand('1', 'Signal timing plan'), cand('2', 'Complaint reply draft'), cand('3', 'Paving schedule'), cand('4', 'Field notes'), cand('7', 'Firmware notes')]);
}
const facts = (versions = firstVersions, l = second()) => decidedFacts(l, earlierFor(l, index()), versions);

test('decidedEntries: a released page takes the version of the file sent, a withheld page the version the panel read', () => {
  const e = decidedEntries(first(), firstVersions);
  assert.deepEqual(e['1'], { requestKey: 'REC-1', sentAt: SENT, version: 2, outcome: 'released' });
  assert.deepEqual(e['2'], { requestKey: 'REC-1', sentAt: SENT, version: 3, outcome: 'withheld', exemptionId: '61.878(1)(i)', explanation: 'A draft that was never sent.' });
});

test('decidedEntries: a redacted release is named without its phrases or explanation', () => {
  const e = decidedEntries(first(), firstVersions);
  assert.deepEqual(e['4'], { requestKey: 'REC-1', sentAt: SENT, version: 5, outcome: 'redacted' });
  assert.ok(!JSON.stringify(e).includes('555-0101'));
});

test('decidedEntries: not responsive records, files and whiteboards are left out', () => {
  assert.deepEqual(Object.keys(decidedEntries(first(), firstVersions)).sort(), ['1', '2', '4']);
});

test('decidedEntries: a withheld page with no version read is left out, and an unsent ledger adds nothing', () => {
  assert.deepEqual(Object.keys(decidedEntries(first(), null)).sort(), ['1', '4']);
  const { responded, ...unsent } = first();
  assert.deepEqual(decidedEntries(unsent, firstVersions), {});
});

test('mergeIndex: the later send wins for a page, and other pages stay', () => {
  const later = { 1: { requestKey: 'REC-5', sentAt: '2026-12-06T10:00:00.000Z', version: 3, outcome: 'withheld', exemptionId: '61.878(1)(a)', explanation: 'x' } };
  const merged = mergeIndex(index(), later);
  assert.equal(merged['1'].requestKey, 'REC-5');
  assert.equal(merged['2'].requestKey, 'REC-1');
  assert.equal(mergeIndex(later, decidedEntries(first(), firstVersions))['1'].requestKey, 'REC-5');
});

test("earlierFor: only the ledger's own pages, and never the request's own decisions", () => {
  assert.deepEqual(Object.keys(earlierFor(second(), index())).sort(), [ari('1'), ari('2'), ari('4')]);
  assert.deepEqual(earlierFor(first(), index()), {});
  assert.deepEqual(earlierFor(second(), null), {});
});

test('decidedFacts: nothing is said until the versions are read', () => {
  assert.deepEqual(facts(null), {});
});

test('decidedFacts: the same version, not edited since the earlier send, is same', () => {
  const f = facts();
  assert.equal(f[ari('1')].state, 'same');
  assert.equal(f[ari('2')].state, 'same');
  assert.equal(f[ari('7')], undefined);
  assert.equal(f[ari('3')], undefined);
});

test('decidedFacts: a newer version is changed, with both numbers', () => {
  const f = facts({ ...firstVersions, [ari('1')]: v(3, '2026-12-05T09:00:00.000Z') });
  assert.equal(f[ari('1')].state, 'changed');
  assert.equal(decidedLine(f[ari('1')]), 'Decided before, but the page has changed since (version 2 to 3). Decide it again.');
});

test('decidedFacts: the same number edited after the earlier send still reads changed', () => {
  const f = facts({ ...firstVersions, [ari('1')]: v(2, '2026-12-04T19:00:00.000Z') });
  assert.equal(f[ari('1')].state, 'changed');
  assert.equal(decidedLine(f[ari('1')]), 'Decided before, but the page has changed since. Decide it again.');
});

test('decidedFacts: the version the clerk chose to send is the one compared', () => {
  const newer = { ...firstVersions, [ari('1')]: v(3, '2026-12-05T09:00:00.000Z') };
  const atReceipt = { ...second(), versionChoice: { [ari('1')]: { which: 'receipt', version: 2 } } };
  assert.equal(facts(newer, atReceipt)[ari('1')].state, 'same');
  const older = { ...second(), versionChoice: { [ari('1')]: { which: 'receipt', version: 1 } } };
  assert.equal(facts(firstVersions, older)[ari('1')].state, 'changed');
});

test('decidedFacts: a page whose version could not be read is unread', () => {
  const { [ari('2')]: gone, ...rest } = firstVersions;
  const f = facts(rest);
  assert.equal(f[ari('2')].state, 'unread');
  assert.equal(decidedLine(f[ari('2')]), "Decided before in REC-1, but the page's version couldn't be read. Decide it again.");
});

test('decidedLine: released, withheld and redacted, word for word', () => {
  const f = facts();
  assert.equal(decidedLine(f[ari('1')]), 'Decided before: released in REC-1, same version of the page.');
  assert.equal(decidedLine(f[ari('2')]), 'Decided before: withheld in REC-1, same version of the page.');
  assert.equal(decidedLine(f[ari('4')]), "Decided before: released with redactions in REC-1, same version of the page. The redactions aren't carried over. Decide it again.");
  assert.equal(decidedLine(undefined), null);
});

test('decidedSummary: one earlier request, several, one record, none', () => {
  assert.equal(decidedSummary(facts(), 5), '3 of 5 records were released or withheld in REC-1, answered Dec 4, 2026. Each one still needs your decision on this request.');
  const one = { a: { requestKey: 'REC-1', sentAt: SENT } };
  assert.equal(decidedSummary(one, 1), '1 of 1 record was released or withheld in REC-1, answered Dec 4, 2026. Each one still needs your decision on this request.');
  const two = { ...one, b: { requestKey: 'REC-3', sentAt: '2026-12-05T18:00:00.000Z' } };
  assert.equal(decidedSummary(two, 9), '2 of 9 records were released or withheld in earlier requests: REC-1, answered Dec 4, 2026; REC-3, answered Dec 5, 2026. Each one still needs your decision on this request.');
  assert.equal(decidedSummary({}, 9), null);
});

test('carryDecision: agreeing with a release marks the record responsive and released, and says where it came from', () => {
  const l = carryDecision(second(), facts()[ari('1')], ari('1'));
  const r = l.records[ari('1')];
  assert.equal(r.relevance.responsive, true);
  assert.equal(r.relevance.reason, 'Released in REC-1, answered Dec 4, 2026. Same version of the page (version 2).');
  assert.deepEqual(r.disclosure, { release: true, carried: { from: 'REC-1', sentAt: SENT, version: 2 } });
  assert.deepEqual(r.relevance.carried, { from: 'REC-1', sentAt: SENT, version: 2 });
  assert.equal(carriedLine(r.relevance), 'Carried from REC-1');
  assert.ok(l.decidedAt[ari('1')]);
});

test('carryDecision: an earlier withholding is never agreed with unopened', () => {
  const f = facts()[ari('2')];
  assert.throws(() => carryDecision(second(), f, ari('2')), /Open the earlier withholding before you agree with it\./);
  assert.throws(() => carryDecision(second(), f, ari('2'), { opened: false }), /Open the earlier withholding/);
  const l = carryDecision(second(), f, ari('2'), { opened: true });
  assert.deepEqual(l.records[ari('2')].disclosure, { release: false, exemptionId: '61.878(1)(i)', explanation: 'A draft that was never sent.', carried: { from: 'REC-1', sentAt: SENT, version: 3 } });
});

test('carryDecision: a changed page, an unread page and a redacted release are refused', () => {
  const changed = facts({ ...firstVersions, [ari('1')]: v(3, '2026-12-05T09:00:00.000Z') })[ari('1')];
  assert.throws(() => carryDecision(second(), changed, ari('1')), /the page has changed since \(version 2 to 3\)/);
  const { [ari('1')]: gone, ...rest } = firstVersions;
  assert.throws(() => carryDecision(second(), facts(rest)[ari('1')], ari('1')), /couldn't be read/);
  assert.throws(() => carryDecision(second(), facts()[ari('4')], ari('4')), /aren't carried over\. Decide it by hand\./);
});

test('carryDecision: a record with a decision, or with no earlier decision, is refused', () => {
  const hand = setRelevance(second(), ari('1'), false, 'Not about complaints');
  assert.equal(carryPlan(hand, facts()[ari('1')], ari('1')).error, 'This record already has a decision. An earlier decision never replaces it.');
  assert.equal(carryPlan(second(), undefined, ari('7')).error, 'This record has no earlier decision.');
  assert.equal(carryPlan(second(), facts()[ari('1')], ari('nope')).error, 'Unknown record.');
});

test('a hand decision made over a carried one drops the carried mark', () => {
  const l = carryDecision(second(), facts()[ari('1')], ari('1'));
  const again = setRelevance(l, ari('1'), false, 'Not about complaints after all');
  assert.equal(again.records[ari('1')].relevance.carried, undefined);
  assert.equal(again.records[ari('1')].disclosure, null);
});

test('decisions made by hand or from a draft carry no carried key, and their hash is the one main f6da139 gives', () => {
  const drafted = { model: 'm', at: '2026-12-05T10:00:00.000Z' };
  let l = newLedger({ requestKey: 'REC-2', received: '2026-12-05', scope: { ...scope, keywordPhrase: '5th and Main' } });
  l = mergeRun(l, { at: '2026-12-04T15:00:00.000Z', ms: 100, queries: [], coverage: {} }, [cand('1', 'Signal timing plan'), cand('2', 'Complaint reply draft')]);
  l = setDisclosure(setRelevance(l, ari('1'), true, 'r'), ari('1'), true);
  l = setDisclosure(setRelevance(l, ari('2'), true, 'd', drafted), ari('2'), false, '61.878(1)(i)', 'A draft.', [], false, drafted);
  assert.deepEqual(l.records[ari('1')].relevance, { responsive: true, reason: 'r' });
  assert.deepEqual(l.records[ari('1')].disclosure, { release: true });
  assert.deepEqual(Object.keys(l.records[ari('2')].relevance), ['responsive', 'reason', 'drafted']);
  // Computed with main f6da139's src/ledger/state.js, before the carried argument existed.
  assert.equal(ledgerHash(l), 'd031725e7ce8cf340a4a9c10d383cc35ed7b7502aaf7f099fe4df40c374f44b6');
});

test('the letter for carried decisions is the letter for the same decisions made by hand', () => {
  const f = facts();
  let carried = carryDecision(carryDecision(second(), f[ari('1')], ari('1')), f[ari('2')], ari('2'), { opened: true });
  let hand = setDisclosure(setRelevance(second(), ari('1'), true, 'x'), ari('1'), true);
  hand = setDisclosure(setRelevance(hand, ari('2'), true, 'y'), ari('2'), false, '61.878(1)(i)', 'A draft that was never sent.');
  for (const a of ['3', '4', '7']) { carried = setRelevance(carried, ari(a), false, 'no'); hand = setRelevance(hand, ari(a), false, 'no'); }
  assert.ok(canRespond(carried).ok);
  const opts = { agency: 'City of Ashford, Kentucky, Public Works IT (fictional)', today: '2026-12-05' };
  const letter = renderLetter(carried, opts);
  // Only the search record hash differs: it covers the reasons and where each decision came from.
  const body = t => t.split('\n').filter(x => !x.startsWith('Search record ')).join('\n');
  assert.equal(body(letter), body(renderLetter(hand, opts)));
  assert.notEqual(letter, renderLetter(hand, opts));
  assert.ok(!letter.includes('REC-1'), 'the letter names no other request');
  assert.ok(!letter.includes('Carried'));
});

test('the search record says Carried from REC-1 beside each carried decision and nowhere else', () => {
  const f = facts();
  let l = carryDecision(carryDecision(second(), f[ari('1')], ari('1')), f[ari('2')], ari('2'), { opened: true });
  for (const a of ['3', '4', '7']) l = setRelevance(l, ari(a), false, 'no');
  const page = renderLogPage(l, { agency: 'A', today: '2026-12-05' });
  assert.equal(page.split('Carried from REC-1.').length - 1, 4); // relevance and disclosure, two records
  assert.ok(page.includes('Responsive: Released in REC-1, answered Dec 4, 2026. Same version of the page (version 2). Carried from REC-1.'));
  assert.ok(page.includes('Release. Carried from REC-1.'));
  assert.ok(page.includes('A draft that was never sent. Carried from REC-1.'));
  assert.ok(!renderLogPage(first(), { agency: 'A', today: '2026-12-05' }).includes('Carried from'));
});

test('with no earlier decisions nothing changes: no facts, no line, and the draft counts and benchmark rows are the same', () => {
  const l = second();
  assert.deepEqual(decidedFacts(l, earlierFor(l, null), firstVersions), {});
  assert.deepEqual(decidedFacts(l, earlierFor(l, {}), firstVersions), {});
  assert.equal(decidedSummary({}, 5), null);
  const drafts = { model: 'm', byAri: { [ari('1')]: { draft: { responsive: false, reason: 'Paving only.', quote: 'x' }, version: null, at: OLD } } };
  const refOf = c => c.pageId;
  const before = { need: needCounts(l, drafts), progress: draftProgress(l, drafts), pending: pendingRecords(l, drafts), rows: benchRows({ requestId: 'R4', ledger: l, drafts, refOf }), hash: ledgerHash(l) };
  // The same ledger after the panel has looked for earlier decisions and found none.
  earlierFor(l, {}); decidedFacts(l, {}, firstVersions);
  assert.deepEqual({ need: needCounts(l, drafts), progress: draftProgress(l, drafts), pending: pendingRecords(l, drafts), rows: benchRows({ requestId: 'R4', ledger: l, drafts, refOf }), hash: ledgerHash(l) }, before);
});

test('the panel can bundle decided.js: it never imports state.js or node:crypto', () => {
  const src = readFileSync(new URL('../src/ledger/decided.js', import.meta.url), 'utf8');
  assert.deepEqual([...src.matchAll(/^import .* from '(.*)';$/gm)].map(m => m[1]), ['./versions.js']);
});

test('the searches, the drafts and the benchmarks never read the decided index', () => {
  const root = new URL('../', import.meta.url);
  const files = [...['src/retrieval/', 'src/drafts/', 'src/graph/', 'eval/rank/', 'eval/rest/', 'eval/drafts/'].flatMap(d => readdirSync(new URL(d, root)).filter(f => /\.m?js$/.test(f)).map(f => d + f)), 'eval/score.js'];
  assert.ok(files.length > 20);
  for (const f of files) assert.ok(!/decided\.js|DECIDED_KEY|decided:index/.test(readFileSync(new URL(f, root), 'utf8')), `${f} reads the decided index`);
  // In index.js the benchmark resolvers come before the request panel's; the index is first named after them.
  const src = readFileSync(new URL('src/index.js', root), 'utf8');
  const bench = src.indexOf("resolver.define('draftBenchmark'"), firstUse = src.indexOf('DECIDED_KEY', src.indexOf("from './ledger/decided.js'") + 1);
  const end = src.indexOf('const issueKeyOf');
  assert.ok(bench > 0 && end > bench && firstUse > end, 'the benchmark resolvers do not touch the decided index');
});

test('the second sample asks a different question, with no custodian and no answer key', () => {
  assert.notEqual(FOLLOW_UP.text, SAMPLE.text);
  assert.ok(!FOLLOW_UP.text.includes('Records about traffic signal timing on Main Street'));
  assert.notEqual(FOLLOW_UP.keywordPhrase.toLowerCase(), SAMPLE.keywordPhrase.toLowerCase());
  assert.equal(FOLLOW_UP.custodian, null);
  assert.equal(FOLLOW_UP.from, SAMPLE.from);
  assert.equal(FOLLOW_UP.to, SAMPLE.to);
  const seed = { sampleRequestKey: 'REC-1', moreSamples: ['REC-2', 'REC-3'], followUps: ['REC-3'] };
  assert.ok(isSeededSample(seed, 'REC-3') && isFollowUp(seed, 'REC-3'));
  assert.ok(isSeededSample(seed, 'REC-2') && !isFollowUp(seed, 'REC-2'));
  assert.ok(!isFollowUp(null, 'REC-3'));
});

test("the second sample overlaps the first in part: the same custodian's pages, some of them answering the first question", () => {
  const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
  const corpus = load('../src/seed/corpus.json');
  const label = load('../eval/labels.json').find(x => x.id === SAMPLE.labelId);
  const items = new Set(corpus.workItems.filter(w => w.assignee === SAMPLE.custodian || w.reporter === SAMPLE.custodian).map(w => w.ref));
  const graph = corpus.pages.filter(p => [...p.linksFrom, ...p.remoteLinkFrom].some(w => items.has(w))).map(p => p.ref);
  // The phrase reaches a page on one of that custodian's work items, so the keyword search can suggest the person.
  const hits = corpus.pages.filter(p => `${p.title} ${p.body}`.includes(FOLLOW_UP.keywordPhrase));
  assert.ok(hits.some(p => graph.includes(p.ref)), 'the phrase finds a page the custodian worked on');
  const found = new Set([...graph, ...hits.map(p => p.ref)]);
  const decidedBefore = label.responsive.filter(r => found.has(r));
  assert.ok(decidedBefore.length >= 3, `released or withheld on the first sample and found again: ${decidedBefore}`);
  assert.ok(found.size - decidedBefore.length >= 3, 'at least 3 records are decided fresh');
});

// The service desk as fileSample sees it: one request type with a description field; keys count up from REC-2.
function deskIo() {
  const io = { bodies: [], saved: {}, n: 1 };
  io.desks = async () => [{ id: '1', projectKey: 'REC' }];
  io.types = async () => [{ id: '10', name: 'Public records request' }];
  io.fields = async () => [{ fieldId: 'summary' }, { fieldId: 'description' }];
  io.create = async body => { io.bodies.push(body); return { ok: true, status: 201, json: { issueKey: `REC-${++io.n}` } }; };
  io.describe = async () => {};
  io.suggest = async (key, prefill) => { io.saved[key] = prefill; };
  return io;
}
const SEED = { sampleRequestKey: 'REC-1', target: { jsmProjectKey: 'REC' }, users: { 'Cassi Owens': 'u1' }, names: { u1: 'Cassi Owens' } };

test('Seed another sample request files the sample text again with no custodian, and is not a follow-up', async () => {
  const io = deskIo();
  const first = await fileAnother(io, SEED);
  const second = await fileAnother(io, first.st);
  for (const b of io.bodies) assert.deepEqual({ summary: b.requestFieldValues.summary, description: b.requestFieldValues.description }, { summary: SAMPLE.summary, description: SAMPLE.text });
  assert.deepEqual(io.saved['REC-2'], { custodians: [], from: SAMPLE.from, to: SAMPLE.to, keywordPhrase: SAMPLE.keywordPhrase });
  assert.deepEqual(second.st.moreSamples, ['REC-2', 'REC-3']);
  assert.equal(second.st.followUps, undefined);
  assert.ok(isSeededSample(second.st, 'REC-3') && !isFollowUp(second.st, 'REC-3'));
  assert.equal(SEED.moreSamples, undefined, 'the state passed in is not changed');
});

test('Seed a follow-up question files FOLLOW_UP and lists it in moreSamples and followUps', async () => {
  const io = deskIo();
  const copy = await fileAnother(io, SEED);
  const r = await fileAnother(io, copy.st, true);
  assert.equal(r.key, 'REC-3');
  assert.equal(io.bodies[1].requestFieldValues.summary, FOLLOW_UP.summary);
  assert.equal(io.bodies[1].requestFieldValues.description, FOLLOW_UP.text);
  assert.deepEqual(io.saved['REC-3'], { custodians: [], from: FOLLOW_UP.from, to: FOLLOW_UP.to, keywordPhrase: '5th and Main' });
  assert.deepEqual(r.st.moreSamples, ['REC-2', 'REC-3']);
  assert.deepEqual(r.st.followUps, ['REC-3']);
  assert.ok(isFollowUp(r.st, 'REC-3') && !isFollowUp(r.st, 'REC-2'));
});

test('the setup page has both buttons, each on its own resolver, with its own result line', () => {
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /onClick=\{another\}>Seed another sample request</);
  assert.match(setup, /onClick=\{followUp\}>Seed a follow-up question</);
  assert.match(setup, /invoke\('seedSample'\)[\s\S]{0,200}with the same request text\. Its sample scope has the requester's phrase and no custodian/);
  assert.match(setup, /invoke\('seedFollowUp'\)[\s\S]{0,200}a second question about the same intersection\./);
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.ok(index.includes("resolver.define('seedSample', setupOnly(async () => seedSample()));"));
  assert.ok(index.includes("resolver.define('seedFollowUp', setupOnly(async () => seedSample(true)));"));
});

// Judge run Dec 7, DRIFT 7: after Run keyword search on a follow-up, the row said the page's version couldn't be read
// until the graph ran. suggestCustodians' view carried the stored versions, read before pageVersions wrote the new
// records, and put them back on v. Decided before now uses only the versions read for the record set on screen.
test('the panel holds Decided before until the versions for this record set are read', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /const readKey = `\$\{recordSet\}#\$\{v\?\.ledger\?\.received\}`;/);
  assert.match(panel, /setRead\(\{ key: readKey, versions: r\.versions \}\)/);
  assert.match(panel, /\}, \[readKey\]\);/);
  assert.match(panel, /const freshVersions = read\?\.key === readKey \? read\.versions : null;/);
  assert.match(panel, /decidedFacts\(v\.ledger, v\.earlier, freshVersions\)/);
  assert.doesNotMatch(panel, /decidedFacts\([^)]*v\.versions/, 'never the stored versions a resolver answer carries');
  assert.doesNotMatch(panel, /setV\(old => old && \{ \.\.\.old, versions/, 'pageVersions answers no longer ride on v');
  // While null nothing is said; once read, a missing page is still "couldn't be read" and an edit still refuses.
  assert.deepEqual(facts(null), {});
});
