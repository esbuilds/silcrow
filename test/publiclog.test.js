import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { publicRow, addRow, scorecard, PUBLIC_FIELDS, PUBLIC_CAP } from '../src/ledger/publiclog.js';
import { statewideLead, STATEWIDE_HEADING, STATEWIDE_STRIP_NOTE, STATEWIDE_MAP_NOTE, STATEWIDE_METHOD } from '../src/ledger/copy.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({
  pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', workItemSummary: 'Retime signals on the Main corridor', via: 'content_link' }],
});
const run = { at: '2026-11-30T15:00:00.000Z', ms: 900, queries: [{ opName: 'assignedToLinkingPages', params: { userId: 'ari:cloud:identity::user/acc-cassi' }, custodian: 'Cassi Owens', rows: 3, errors: [] }], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
// Everything the clerk or requester wrote. None of it may reach a logged-out visitor.
const SECRETS = ['Corridor retiming field notes', 'Complaint reply draft', 'Badge printer vendor notes', 'Cassi Owens', 'acc-cassi', 'PWIT-11',
  'Retime signals', 'Field notes on the corridor', 'Names a private driver', 'Dolores Whitfield', 'A preliminary draft', 'Lunch schedule',
  'Backup tapes are offsite', 'Asked by phone', 'Main Street signal timing', 'wiki/pages', 'Ruth', 'crash'];

function sent() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-11-30', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' } });
  l = mergeRun(l, run, [cand('1', 'Corridor retiming field notes'), cand('2', 'Complaint reply draft, 5th and Main'), cand('3', 'Badge printer vendor notes')]);
  l = setRelevance(l, ari('1'), true, 'Field notes on the corridor');
  l = setDisclosure(l, ari('1'), true, '61.878(1)(a)', 'Names a private driver.', ['Dolores Whitfield']);
  l = setRelevance(l, ari('2'), true, 'Reply to a complaint');
  l = setDisclosure(l, ari('2'), false, '61.878(1)(i)', 'A preliminary draft not adopted as final action.');
  l = setRelevance(l, ari('3'), false, 'Lunch schedule');
  l = { ...l, requester: 'Ruth, after her crash', delay: { explanation: 'Backup tapes are offsite.' }, collectionTasks: [{ source: 'Email', note: 'Asked by phone' }] };
  return { ...l, responded: { at: '2026-12-03T16:00:00.000Z', logPageUrl: 'https://x/wiki/pages/900', ledgerHash: ledgerHash(l) } };
}

test('the public row of a full ledger holds only the whitelisted fields', () => {
  const l = sent();
  const row = publicRow(l);
  assert.deepEqual(Object.keys(row), PUBLIC_FIELDS);
  assert.deepEqual(row, {
    key: 'REC-1', received: '2026-11-30', due: '2026-12-07', answered: '2026-12-03', delayed: false,
    counts: { released: 0, redacted: 1, withheld: 1 }, exemptions: ['KRS 61.878(1)(a)', 'KRS 61.878(1)(i)'], hash: l.responded.ledgerHash.slice(0, 16),
  });
  const out = JSON.stringify(row);
  for (const s of SECRETS) assert.ok(!out.includes(s), `public row leaks "${s}"`);
});

test('the delayed flag comes from the delay notice, and the delay text stays off the row', () => {
  const l = { ...sent(), delayNotice: { at: '2026-12-01T15:00:00.000Z', ground: 'x', explanation: 'Backup tapes are offsite.', availableOn: '2026-12-20' } };
  const row = publicRow(l);
  assert.equal(row.delayed, true);
  assert.ok(!JSON.stringify(row).includes('Backup tapes'));
});

test('an unsent ledger has no public row', () => assert.equal(publicRow({ ...sent(), responded: undefined }), null));

const pub = (key, answered, due, o = {}) => ({ key, received: '2026-11-01', answered, due, delayed: false, counts: { released: 1, redacted: 0, withheld: 0 }, ...o });

test('scorecard: no rows, no line', () => assert.equal(scorecard([]), null));

test('scorecard: one row', () => {
  const s = scorecard([pub('REC-1', '2026-11-10', '2026-11-12')]);
  assert.equal(s.text, 'Answered by the due date: 1 of 1. Delay notices sent: 0. Requests denied in full: 0.');
});

test('scorecard: counts from the row fields, on the due date counts as on time', () => {
  const rows = [
    pub('REC-3', '2026-11-12', '2026-11-12'),
    pub('REC-2', '2026-11-20', '2026-11-12', { delayed: true }),
    pub('REC-1', '2026-11-05', '2026-11-12', { counts: { released: 0, redacted: 0, withheld: 2 } }),
    pub('REC-0', '2026-11-05', '2026-11-12', { counts: { released: 0, redacted: 1, withheld: 1 } }),
  ];
  const s = scorecard(rows);
  assert.deepEqual([s.answered, s.onTime, s.delayNotices, s.withheldInFull], [4, 3, 1, 1]);
  assert.equal(s.text, 'Answered by the due date: 3 of 4. Delay notices sent: 1. Requests denied in full: 1.');
});

test('scorecard: rows stored before the delayed field leave the delay clause out', () => {
  const old = { key: 'REC-0', received: '2026-11-01', answered: '2026-11-10', due: '2026-11-12', counts: { released: 1, redacted: 0, withheld: 0 } };
  assert.equal(scorecard([old]).text, 'Answered by the due date: 1 of 1. Requests denied in full: 0.');
});

test('rows: newest first, a resend replaces its row, capped', () => {
  const r = (key, hash = 'a') => ({ key, hash });
  assert.deepEqual(addRow([r('REC-1'), r('REC-2')], r('REC-1', 'b')), [r('REC-1', 'b'), r('REC-2')]);
  assert.equal(addRow(Array.from({ length: PUBLIC_CAP }, (_, i) => r(`REC-${i}`)), r('NEW')).length, PUBLIC_CAP);
});

test('the public function reads storage only: no Jira, Confluence or graph call, no input but checkFile\'s hash and dueDay\'s date', () => {
  const src = readFileSync(new URL('../src/publiclog.js', import.meta.url), 'utf8');
  assert.ok(!/@forge\/api|\.\/forge\.js|asUser|asApp|requestJira|requestConfluence/.test(src), 'publiclog.js must not reach Jira, Confluence or the graph');
  assert.deepEqual([...src.matchAll(/payload\S*/g)].map(m => m[0]), ['payload', 'payload?.sha256;', 'payload', 'payload?.sent,'], 'the only inputs read are checkFile\'s payload.sha256 and dueDay\'s payload.sent');
  assert.match(src, /resolver\.define\('dueDay', \(\{ payload \}\) => dueDay\(payload\?\.sent, localDate\(new Date\(\)\.toISOString\(\)\)\)\);/, 'dueDay reads no storage: one date in, lines out');
  assert.ok(!/kvs\.(set|delete)/.test(src), 'it writes nothing');
});

test('respond writes a public row only behind the switch, and only the setup page flips it', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(src, /if \(await kv\.get\(PUBLIC_ON\)\)/);
  assert.match(readFileSync(new URL('../src/setup/gate.js', import.meta.url), 'utf8'), /SETUP_MODULES = new Set\(\['responsive-setup', 'responsive-get-started'\]\)/);
  assert.match(src, /if \(!isSetupCall\(context\)\) return \{ error/);
});

test('statewide lead: a floor, and three kinds of finding', () => assert.equal(statewideLead(146, 'Nov 25, 2026'), 'Through Nov 25, 2026, the Attorney General found in at least 146 open records decisions that an agency missed the five-day deadline, delayed access without a proper notice, or subverted the intent of the Act through delay. Each one is listed below in the Attorney General’s own words, with a link to the decision.'));
test('method says who read what, names KRS 61.880(4) and calls the count a floor', () => {
  assert.match(STATEWIDE_METHOD, /An automated pass read each decision\. On Dec 16 every quote below was matched word for word/);
  assert.doesNotMatch(STATEWIDE_METHOD, /People/);
  assert.match(STATEWIDE_METHOD, /KRS 61\.880\(4\)/);
  assert.match(STATEWIDE_METHOD, /the count is a floor/);
  assert.doesNotMatch(STATEWIDE_METHOD, /read in full/);
  assert.doesNotMatch(STATEWIDE_STRIP_NOTE, /recent/);
});
test('our copy never says an agency violated anything', () => { for (const s of [STATEWIDE_HEADING, STATEWIDE_STRIP_NOTE, STATEWIDE_MAP_NOTE, STATEWIDE_METHOD]) assert.doesNotMatch(s, /violat/i); });
test('method names the clock and the county rule', () => { assert.match(STATEWIDE_METHOD, /Silcrow's clock/); assert.match(STATEWIDE_METHOD, /county/); });
