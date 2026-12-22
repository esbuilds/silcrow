import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journeyLines, ruleGapRow } from '../src/setup/journey.js';

const rec = (paths, keyword, relevance = null, disclosure = null) =>
  ({ candidate: { title: 't', paths: Array(paths).fill({}) }, keyword, relevance, disclosure, stillFound: true });
const KEY = { total: 4, counts: { graph: 3, keyword: 2 } };
// Four records: two responsive (one released, one undecided on disclosure), one not responsive, one undecided.
const midRun = {
  runs: [{}], keywordRun: {}, records: {
    a: rec(1, true, { responsive: true, reason: 'r' }, { release: true }),
    b: rec(1, false, { responsive: true, reason: 'r' }),
    c: rec(0, true, { responsive: false, reason: 'r' }),
    d: rec(1, false),
  },
};
const allDecided = l => ({ ...l, records: Object.fromEntries(Object.entries(l.records).map(([k, r]) => [k, { ...r, relevance: { responsive: false, reason: 'r' }, disclosure: null }])) });
const texts = lines => lines.map(l => `${l.done ? 'x' : ' '} ${l.text}`);

test('before Build there is one line, not done', () => {
  assert.deepEqual(texts(journeyLines({ key: null })), ['  Built: not yet. Press Build the demo agency.']);
});

test('fresh site: built, nothing started, the refusal line says what to try and when', () => {
  assert.deepEqual(texts(journeyLines({ key: 'REC-7', ledger: null, answerKey: null, refusedAt: null, ruleOk: true, logged: false, publicOn: false })), [
    'x Built: done. The sample request is REC-7.',
    '  Records found: not yet. On REC-7, press Use the sample scope, then Start search record, then Run both searches.',
    '  Records decided: not yet. There is nothing to decide until a search runs.',
    "  Jira's Resolve refused: not yet. Try it now, before you decide the last record: on REC-7, open its status dropdown in Jira, choose Resolve this issue, pick the resolution Done and press Update. A red Silcrow banner refuses and says what is left. Then press Cancel, then Discard.",
    '  Response sent: not yet. Once every record is decided, press Send response and resolve on REC-7.',
    '  Public log row: not yet. Turn on the public log below before you send, and the response adds a row.',
  ]);
  // A sample seeded after the Build has the phrase and no custodian, so Run both searches can't run on it yet.
  assert.equal(journeyLines({ key: 'REC-20', ledger: null, ruleOk: true, noCustodian: true }).at(1).text,
    'Records found: not yet. On REC-20, press Use the sample scope, then Start search record, then Run keyword search. Add a person it names, press Save scope, then Search the graph.');
});

test('mid-run: real counts from the ledger and the answer key', () => {
  const lines = journeyLines({ key: 'REC-1', ledger: midRun, answerKey: KEY, refusedAt: null, ruleOk: true, logged: false, publicOn: true });
  assert.equal(lines[1].text, 'Records found: done. Records: 4 (graph 3, keyword 2). Answer key: graph 3 of 4, keyword 2 of 4.');
  assert.equal(lines[2].text, 'Records decided: not yet, 2 of 4.');
  assert.equal(lines[3].done, false);
  assert.equal(lines[5].text, 'Public log row: not yet. Sending the response adds it.');
  // A typed scope has no answer key, and before the keyword search the key's keyword count is left out.
  assert.equal(journeyLines({ key: 'REC-1', ledger: midRun, answerKey: null, ruleOk: true }).at(1).text, 'Records found: done. Records: 4 (graph 3, keyword 2).');
  assert.match(journeyLines({ key: 'REC-1', ledger: { ...midRun, keywordRun: undefined }, answerKey: KEY, ruleOk: true }).at(1).text, /Answer key: graph 3 of 4\.$/);
  assert.match(journeyLines({ key: 'REC-1', ledger: midRun, answerKey: { ...KEY, noKeyword: 'No keyword number yet.' }, ruleOk: true }).at(1).text, /Answer key: graph 3 of 4\. No keyword number yet\.$/);
});

test('refusal seen is done; without the rule, or once every record is decided, the line says why it cannot happen there', () => {
  const at = '2026-12-04T15:00:00.000Z';
  const refusal = kind => journeyLines({ key: 'REC-1', ledger: midRun, refusedAt: { at, kind }, ruleOk: true }).at(3);
  assert.deepEqual(refusal('undecided'), { done: true, text: "Jira's Resolve refused: done. Silcrow stopped Jira's Resolve on REC-1 while records were undecided." });
  assert.equal(refusal('nosearch').text, "Jira's Resolve refused: done. Silcrow stopped Jira's Resolve on REC-1 before a search ran.");
  assert.equal(refusal('other').text, "Jira's Resolve refused: done. Silcrow stopped Jira's Resolve on REC-1 while a delay or a custodian task was still open.");
  // Stored before kinds were: just the time, so the line names no reason.
  assert.equal(journeyLines({ key: 'REC-1', ledger: midRun, refusedAt: at, ruleOk: true }).at(3).text, "Jira's Resolve refused: done. Silcrow stopped Jira's Resolve on REC-1.");
  assert.match(journeyLines({ key: 'REC-1', ledger: midRun, ruleOk: false }).at(3).text, /^Jira's Resolve refused: not set up\. The resolve rule isn't on the workflow REC-1 uses/);
  assert.match(journeyLines({ key: 'REC-1', ledger: allDecided(midRun), ruleOk: true }).at(3).text, /^Jira's Resolve refused: not seen\. .*press Seed another sample request and, before you decide its records, open its status dropdown in Jira, choose Resolve this issue/);
});

test('everything done', () => {
  const ledger = { ...allDecided(midRun), responded: { at: 'x' } };
  const lines = journeyLines({ key: 'REC-1', ledger, answerKey: KEY, refusedAt: { at: 'x', kind: 'undecided' }, ruleOk: true, logged: true, publicOn: true });
  assert.ok(lines.every(l => l.done));
  assert.deepEqual(lines.slice(2).map(l => l.text), [
    'Records decided: done, 4 of 4.',
    "Jira's Resolve refused: done. Silcrow stopped Jira's Resolve on REC-1 while records were undecided.",
    'Response sent: done.',
    'Public log row: done. REC-1 is on the public log.',
  ]);
  // Sent with the log off: no row, and it says why. A row with the log turned off since: hidden.
  assert.match(journeyLines({ key: 'REC-1', ledger, logged: false, publicOn: true }).at(5).text, /^Public log row: none\. The public log was off when REC-1 was sent/);
  assert.match(journeyLines({ key: 'REC-1', ledger, logged: true, publicOn: false }).at(5).text, /^Public log row: hidden\./);
});

test('refusalKind: no search, undecided records, or something else canRespond waits on', async () => {
  const { refusalKind } = await import('../src/setup/journey.js');
  assert.equal(refusalKind(null), 'nosearch');
  assert.equal(refusalKind({ runs: [], records: {} }), 'nosearch');
  assert.equal(refusalKind(midRun), 'undecided');
  assert.equal(refusalKind({ ...allDecided(midRun), delay: { explanation: '' } }), 'other');
});

test('a search that found no records: nothing to decide, and Resolve has nothing to wait on', () => {
  const none = { runs: [{}], records: {} };
  const lines = journeyLines({ key: 'REC-3', ledger: none, answerKey: null, refusedAt: null, ruleOk: true });
  assert.deepEqual(lines[2], { done: false, text: 'Records decided: nothing to decide. The search on REC-3 found no records.' });
  assert.match(lines[3].text, /^Jira's Resolve refused: not seen\. The search on REC-3 found no records, so Jira's Resolve has nothing to wait on\./);
  assert.equal(lines[3].done, false);
});

test('a sample whose workflow lacks the rule gets an amber rule row that says which workflow', () => {
  assert.deepEqual(ruleGapRow('REC-36', 'RRJ92P: Service Request Fulfilment workflow'), { state: 'warn',
    text: 'Not set up for REC-36: Jira\'s Resolve on it runs the workflow "RRJ92P: Service Request Fulfilment workflow", which doesn\'t have the rule. Press Check again to add it.' });
});
