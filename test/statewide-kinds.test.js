import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULINGS } from '../src/statewide/rulings.js';
import { KINDS, byKind } from '../src/statewide/kinds.js';
import { publicLogUrl } from '../src/statewide/link.js';
import { statewideKindLine, statewideSubverted, STATEWIDE_KINDS_HEADING, STATEWIDE_APP_HEADING, STATEWIDE_APP_DEADLINE, STATEWIDE_APP_DELAY, STATEWIDE_APP_LIMIT,
  statewideWhy, STATEWIDE_LINK, STATEWIDE_APPS_MENU, LOG_OFF, STATEWIDE_MIXED } from '../src/ledger/copy.js';

test('every ruling lands in exactly one kind, and the counts are pinned', () => {
  const { kinds, subverted } = byKind(RULINGS);
  assert.deepEqual(kinds.map(k => [k.key, k.list.length]), [['fiveDay', 90], ['both', 23], ['delay', 33]]);
  assert.equal(kinds.reduce((n, k) => n + k.list.length, 0), RULINGS.length);
  assert.equal(new Set(kinds.flatMap(k => k.list.map(r => r.ord))).size, RULINGS.length);
  assert.equal(subverted, 8);
  assert.deepEqual(RULINGS.filter(r => r.subverted).map(r => r.ord.slice(7)), ['001', '012', '027', '094', '105', '183', '278', '479']);
});

test('a ruling with no kind stops the page instead of being dropped from a count', () => {
  assert.throws(() => byKind([{ ord: 'X', decided: '2026-01-01' }]), /no kind/);
});

test('each kind agrees with the quoted sentence the page shows beside it', () => {
  const delay = /61\.872\(5\)|delay/i, five = /five|timely|respond|response|grant or deny|disposition|61\.880\(1\)/i;
  for (const r of RULINGS) {
    if (r.kind !== 'fiveDay') assert.match(r.finding, delay, r.ord);
    if (r.kind !== 'delay') assert.match(r.finding, five, r.ord);
    // "The others say it violated the Act."
    assert.match(r.finding, r.subverted ? /subverted the intent/ : /violat/, r.ord);
  }
});

test('newest first inside a kind', () => {
  for (const k of byKind(RULINGS).kinds) assert.deepEqual(k.list.map(r => r.decided), [...k.list.map(r => r.decided)].sort().reverse());
});

test('S3 and S4 copy, word for word', () => {
  assert.equal(STATEWIDE_KINDS_HEADING, 'The decisions, by what each finding is about');
  assert.deepEqual(KINDS.map(k => statewideKindLine(k.label, byKind(RULINGS).kinds.find(x => x.key === k.key).list.length)), [
    'On the five-day deadline (KRS 61.880(1)): 90 decisions',
    'On both the five-day deadline and a delay under KRS 61.872(5): 23 decisions',
    'On a delay under KRS 61.872(5): 33 decisions',
  ]);
  assert.equal(statewideKindLine('X', 1), 'X: 1 decision');
  assert.equal(statewideSubverted(8), 'In 8 of these, the sentence quoted says the agency subverted the intent of the Act (KRS 61.880(4)). In the others, the sentence quoted says it violated the Act.');
  assert.equal(STATEWIDE_APP_HEADING, 'What Silcrow does at those two points');
  assert.equal(statewideWhy(146), 'Why this exists: in 2026 the Kentucky Attorney General found, in at least 146 open records decisions, that an agency missed the five-day deadline or delayed access improperly.');
  assert.equal(STATEWIDE_LINK, "See the 2026 rulings");
  assert.equal(LOG_OFF, 'This agency has not published a log of answered records requests.');
});

test('the app sentences describe the app only: no agency, no counterfactual, no "violated"', () => {
  for (const s of [STATEWIDE_APP_DEADLINE, STATEWIDE_APP_DELAY]) {
    assert.match(s, /Silcrow/);
    assert.doesNotMatch(s, /would|could|should|prevent|violat|agency|agencies/i);
  }
  for (const s of [STATEWIDE_KINDS_HEADING, ...KINDS.map(k => k.label), STATEWIDE_APP_HEADING, STATEWIDE_APP_LIMIT, STATEWIDE_MIXED, statewideWhy(146), STATEWIDE_APPS_MENU])
    assert.doesNotMatch(s, /would have|should have|prevent|violat/i);
});

test('publicLogUrl: both ids from localId, or null', () => {
  const a = '11111111-2222-3333-4444-555555555555', e = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  assert.equal(publicLogUrl({ siteUrl: 'https://x.atlassian.net', localId: `ari:cloud:ecosystem::extension/${a}/${e}/static/responsive-panel` }), `https://x.atlassian.net/jira/apps/${a}/${e}`);
  assert.equal(publicLogUrl({ siteUrl: 'https://x.atlassian.net', localId: 'nope' }), null);
  assert.equal(publicLogUrl({ localId: `extension/${a}/${e}/` }), null);
  assert.equal(publicLogUrl(undefined), null);
});

test('log off: the page shows the statewide section and the off line, and never reaches the agency table', () => {
  const src = readFileSync(new URL('../src/frontend/publiclog.jsx', import.meta.url), 'utf8');
  const off = src.indexOf('if (!v.on) return'), table = src.indexOf('<DynamicTable'), checking = src.indexOf('if (checking)');
  assert.ok(off > 0 && off < checking && off < table);
  const line = src.slice(off, src.indexOf('\n', off));
  assert.match(line, /<Text>\{introFor\(j\)\}<\/Text>\{statewide\}<Text>\{LOG_OFF\}<\/Text>/);
  assert.match(src, /const statewide = ky \? <Statewide \/> : <Text>\{KENTUCKY_ONLY_LINE\}<\/Text>;/);
  assert.doesNotMatch(line, /rows|exhibit|scorecard|Checker/);
  // and the resolver hands over no rows or exhibit while the log is off
  const res = readFileSync(new URL('../src/publiclog.js', import.meta.url), 'utf8');
  assert.match(res, /const shown = on \? rows \|\| \[\] : \[\];/);
  assert.match(res, /exhibit: on && exhibit \? scrubAll\(\{ \.\.\.exhibit, letter: publicLetter\(exhibit\.letter\), coverage: publicCoverage\(exhibit\.coverage \|\| \[\]\) \}, nameScrubber\(seed, FICTIONAL\)\) : null/);
});
