import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { publicRow } from '../src/ledger/publiclog.js';
import { coverageLines } from '../src/ledger/copy.js';
import { EXHIBIT_SHAPE, keepListed, buildExhibit, isSeededRequest, exhibitFor, scrubAll, nameScrubber, publicCoverage, publicLetter } from '../src/ledger/exhibit.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({
  pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', workItemSummary: 'Retime signals on the Main corridor', via: 'content_link' }],
});
const run = { at: '2026-11-30T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const LETTER = 'City of Ashford\nResponse to open records request REC-1\n\nWithheld records (1):\n- Complaint reply draft, 5th and Main. Withheld under KRS 61.878(1)(i).';
// Clerk text, requester text, redaction phrases and collection notes. None of it may appear in the exhibit.
const SECRETS = ['Dolores Whitfield', 'Ruth, after her crash', 'Backup tapes are offsite', 'Asked by phone', 'acc-cassi', 'Main Street signal timing'];

function sent() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-11-30', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' } });
  l = mergeRun(l, run, [cand('1', 'Corridor retiming field notes'), cand('2', 'Complaint reply draft, 5th and Main'), cand('3', 'Badge printer vendor notes')]);
  l = setRelevance(l, ari('1'), true, 'Field notes on the corridor');
  l = setDisclosure(l, ari('1'), true, '61.878(1)(a)', 'Names a private driver.', ['Dolores Whitfield']);
  l = setRelevance(l, ari('2'), true, 'Reply to a complaint');
  l = setDisclosure(l, ari('2'), false, '61.878(1)(i)', 'A preliminary draft not adopted as final action.');
  l = setRelevance(l, ari('3'), false, 'Lunch schedule');
  l = { ...l, requester: 'Ruth, after her crash', delay: null, collectionTasks: [{ source: 'Email', note: 'Asked by phone' }] };
  return { ...l, responded: { at: '2026-12-03T16:00:00.000Z', logPageUrl: 'https://x/wiki/pages/900', ledgerHash: ledgerHash(l) } };
}
const byTitle = (list, t) => list.find(r => r.title === t);

test('keepListed drops every key that is not listed, at any depth', () => {
  const out = keepListed({ a: 1, secret: 'x', b: { c: 2, d: 3 }, list: [{ e: 4, f: 5 }] }, { a: true, b: { c: true }, list: [{ e: true }] });
  assert.deepEqual(out, { a: 1, b: { c: 2 }, list: [{ e: 4 }] });
  assert.deepEqual(keepListed(null, { a: true }), null);
  assert.deepEqual(keepListed({ a: undefined }, { a: true }), { a: null });
});

test('the exhibit has exactly the whitelisted top-level fields', () => {
  const x = buildExhibit(sent(), { letter: LETTER });
  assert.deepEqual(Object.keys(x), Object.keys(EXHIBIT_SHAPE));
  assert.deepEqual(Object.keys(x.records[0]), ['title', 'found', 'paths', 'relevance', 'disclosure']);
  assert.deepEqual(Object.keys(byTitle(x.records, 'Corridor retiming field notes').disclosure), ['outcome', 'citation', 'explanation']);
});

test('the exhibit holds none of the clerk, requester, redaction or collection text that is not shown', () => {
  const out = JSON.stringify(buildExhibit(sent(), { letter: LETTER }));
  for (const s of SECRETS) assert.ok(!out.includes(s), `exhibit leaks "${s}"`);
});

test('the exhibit gives the page what it needs for a full request', () => {
  const l = sent();
  const x = buildExhibit(l, { letter: LETTER });
  assert.equal(x.key, 'REC-1');
  assert.equal(x.received, '2026-11-30');
  assert.equal(x.due, '2026-12-07');
  assert.equal(x.heading, 'Records: 3 (graph 3, keyword 0)');
  assert.equal(x.records.length, 3);
  assert.deepEqual(byTitle(x.records, 'Corridor retiming field notes'), {
    title: 'Corridor retiming field notes', found: ['graph'],
    paths: ['Cassi Owens (assigned), PWIT-11, linked from, Corridor retiming field notes'],
    relevance: { responsive: true },
    disclosure: { outcome: 'Release with redactions', citation: 'KRS 61.878(1)(a)', explanation: 'Names a private driver.' },
  });
  assert.deepEqual(byTitle(x.records, 'Badge printer vendor notes').disclosure, null);
  assert.deepEqual(byTitle(x.records, 'Badge printer vendor notes').relevance, { responsive: false });
  assert.equal(byTitle(x.records, 'Complaint reply draft, 5th and Main').disclosure.outcome, 'Withhold');
  assert.deepEqual(x.coverage, coverageLines(run.coverage).map(l => l.replace(' Track them as collection tasks below.', '')));
  assert.ok(!x.coverage.some(l => l.includes('below')), 'nothing below on the public page');
  assert.equal(x.letter, LETTER);
  assert.equal(x.hash, publicRow(l).hash);
  assert.equal(x.hash.length, 16);
});

test('a record the keyword search found is labelled keyword, and a custodian file is labelled file', () => {
  const l = sent();
  l.records[ari('2')].keyword = true;
  l.records[ari('2')].candidate.paths = [];
  const x = buildExhibit(l, { letter: LETTER });
  assert.deepEqual(byTitle(x.records, 'Complaint reply draft, 5th and Main').found, ['keyword']);
  l.records[ari('3')].candidate.file = { custodian: 'Cassi Owens', attachedBy: 'Cassi Owens', taskKey: 'REC-1-T1', name: 'x.eml', size: 10 };
  assert.deepEqual(byTitle(buildExhibit(l, { letter: LETTER }).records, 'Badge printer vendor notes').found, ['file']);
});

test('only a request the seeder created qualifies', () => {
  const seed = { sampleRequestKey: 'REC-1', moreSamples: ['REC-5'] };
  assert.equal(isSeededRequest(seed, 'REC-1'), true);
  assert.equal(isSeededRequest(seed, 'REC-5'), true);
  assert.equal(isSeededRequest(seed, 'REC-9'), false);
  assert.equal(isSeededRequest(null, 'REC-1'), false);
  assert.equal(isSeededRequest({}, undefined), false);
  assert.equal(isSeededRequest({ sampleRequestKey: undefined }, undefined), false);
});

test('a non-seeded ledger yields no exhibit, and an unsent seeded ledger yields none either', () => {
  assert.equal(exhibitFor({ sampleRequestKey: 'REC-7', moreSamples: [] }, sent(), LETTER), null);
  assert.equal(exhibitFor(null, sent(), LETTER), null);
  assert.equal(exhibitFor({ sampleRequestKey: 'REC-1' }, { ...sent(), responded: undefined }, LETTER), null);
  assert.notEqual(exhibitFor({ sampleRequestKey: 'REC-1' }, sent(), LETTER), null);
});

test('publicLog returns the exhibit only behind the switch, and reads no input', () => {
  const src = readFileSync(new URL('../src/publiclog.js', import.meta.url), 'utf8');
  assert.match(src, /exhibit: on && exhibit \? scrubAll\(\{ \.\.\.exhibit, letter: publicLetter\(exhibit\.letter\), coverage: publicCoverage\(exhibit\.coverage \|\| \[\]\) \}, nameScrubber\(seed, FICTIONAL\)\) : null/);
  assert.match(src, /resolver\.define\('publicLog', async \(\) =>/);
  assert.deepEqual([...src.matchAll(/payload\S*/g)].map(m => m[0]), ['payload', 'payload?.sha256;', 'payload', 'payload?.sent,']); // checkFile's hash and dueDay's date, and nothing for publicLog
  // The private status link and its token never reach the public page (Dec 21).
  const withLink = LETTER + '\n\nTrack this request without signing in: https://abc.webtrigger.atlassian.app/public/x?token=SECRET123\n\nSearch record 0b630b8fafea71c8';
  const out = publicLetter(withLink);
  assert.doesNotMatch(out, /token=|Track this request without signing in/);
  assert.match(out, /Withheld under KRS 61\.878\(1\)\(i\)/);
  assert.match(out, /Search record 0b630b8fafea71c8/);
  assert.doesNotMatch(out, /\n{3,}/);
  assert.equal(publicLetter(LETTER), LETTER);
  assert.equal(publicLetter(undefined), undefined);
});

test('respond saves the exhibit inside the public switch, from the stored seed state', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(src, /exhibitFor\(await seedState\(\), next, withoutDeclarationLine\(letter\), CORPUS_PEOPLE\)/);
  assert.match(src, /const letter = renderLetter\(ledger/);
});

test('the page heading and sentences are the ones the judge reads', () => {
  const jsx = readFileSync(new URL('../src/frontend/publiclog.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /Fictional demo data\. The agency and everyone in it are made up\./);
  assert.match(jsx, /The search record hash matches the Search record column of this request's row in the table above/);
  assert.match(jsx, /\{v\.exhibit && !first && <Exhibit x=\{v\.exhibit\} \/>\}/);
  assert.match(jsx, /\{v\.exhibit && first && <Exhibit x=\{v\.exhibit\} \/>\}/);
  assert.match(jsx, /Silcrow is a Forge app for Jira Service Management that helps a records clerk/);
});

test('the exhibit drops typed reasons and puts "a staff member" for every real name, keeping the fictional ones', () => {
  // a fresh test site, Dec 5: on a one-person site the signed-out exhibit read "Dana (assigned, reported), PWIT-3".
  const seed = { sampleRequestKey: 'REC-1', names: { a1: 'Dana Whitfield', a2: 'Cassi Owens' } };
  const l = sent();
  for (const r of Object.values(l.records)) {
    if (r.candidate.paths?.length) r.candidate.paths = r.candidate.paths.map(p => ({ ...p, custodian: 'Dana Whitfield' }));
  }
  const x = exhibitFor(seed, l, 'Dear requester. Dana Whitfield searched. Cassi Owens too. Danaher stays.', ['Cassi Owens']);
  const out = JSON.stringify(x);
  assert.ok(!out.includes('Dana Whitfield'), 'real name gone');
  assert.ok(out.includes('a staff member'));
  assert.ok(x.letter.includes('Cassi Owens') && x.letter.includes('Danaher'), 'fictional names and other words kept');
  assert.ok(x.records.every(r => !r.relevance || !('reason' in r.relevance) || r.relevance.reason === undefined), 'no reasons');
  assert.ok(!out.includes('Lunch schedule') && !out.includes('Field notes on the corridor'));
});

// Every string anywhere in a value, for the name checks below.
const strings = v => typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

test('no exhibit text holds a custodian\'s real display name, the coverage box included', () => {
  // a fresh test site, Dec 7: the path lines read "a staff member" but the coverage box read "Jira lists 30 work items
  // assigned to or reported by Dana. The graph returned the same 30 work items."
  const seed = { sampleRequestKey: 'REC-1', names: { a1: 'Dana', a2: 'Cassi Owens' } };
  const check = { custodian: 'Dana', checked: true, graph: 30, jira: 30, missingFromGraph: [], onlyInGraph: [] };
  let l = sent();
  l = { ...l, runs: l.runs.map(r => ({ ...r, coverage: { ...r.coverage, crosscheck: [check, { ...check, custodian: 'Cassi Owens' }] } })) };
  for (const r of Object.values(l.records)) if (r.candidate.paths?.length) r.candidate.paths = r.candidate.paths.map(p => ({ ...p, custodian: 'Dana' }));
  const x = exhibitFor(seed, l, 'Dear requester. Dana searched.', ['Cassi Owens']);
  const real = /(?<![\p{L}\p{N}])Dana(?![\p{L}\p{N}])/u;
  assert.deepEqual(strings(x).filter(s => real.test(s)), [], 'no string names the real person');
  assert.ok(x.coverage.includes('Jira lists 30 work items assigned to or reported by a staff member. The graph returned the same 30 work items.'));
  assert.ok(x.coverage.some(s => s.includes('reported by Cassi Owens')), 'the fictional custodian keeps her name');
});

test('an exhibit stored before the coverage scrub loses the name on the public page', () => {
  const stored = { key: 'REC-22', coverage: ['Jira lists 30 work items assigned to or reported by Dana. The graph returned the same 30 work items.'], records: [{ title: 'Plan', paths: ['Dana (assigned, reported), PWIT-2'] }], hash: '4823303ee5652497' };
  const out = scrubAll(stored, nameScrubber({ names: { a1: 'Dana' } }, ['Cassi Owens']));
  assert.deepEqual(strings(out).filter(s => s.includes('Dana')), []);
  assert.equal(out.hash, '4823303ee5652497'); // publicLog runs this on the way out (guard test above)
});

test('the public coverage box says "the clerk", not "you", and drops the Jira cap line', () => {
  const out = publicCoverage([
    'Searched as you. Work items assigned to or reported by the custodians, and Confluence pages linked from them.',
    'Jira lists more than 300 work items for Cassi Owens, so the graph result was not compared with Jira.',
    'Not searched: shared drives.',
    'Work items as records: 2 work items listed because their summaries share words with the request, with their comments read as you.',
  ]);
  assert.deepEqual(out, [
    'Searched as the clerk who ran it. Work items assigned to or reported by the custodians, and Confluence pages linked from them.',
    'Not searched: shared drives.',
    'Work items as records: 2 work items listed because their summaries share words with the request, with their comments read as the clerk.',
  ]);
});

