import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure, setForeseeableHarm, ledgerHash } from '../src/ledger/state.js';
import { exemptionsFor } from '../src/ledger/exemptions.js';
import { jurisdictionOf } from '../src/clock/law.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { KY_EXEMPTIONS } from '../src/ledger/exemptions.js';
import { renderLetter } from '../src/ledger/letter.js';
import { declarationFacts, declarationHash, renderDeclaration, declarationTitle, AUTHORITIES, RETENTION_LINE, ATTESTATION_STATEMENT, declarationLetterLine, withoutDeclarationLine } from '../src/ledger/declaration.js';
import { publicRow } from '../src/ledger/publiclog.js';
import { leadsOf, setDisposition } from '../src/ledger/leads.js';

const FED = { name: 'Federal (FOIA)', law: 'Freedom of Information Act, 5 U.S.C. 552', clock: { citation: '5 U.S.C. 552(a)(6)(A)(i)' } };
const KY = { name: 'Kentucky', law: 'Kentucky Open Records Act, KRS 61.870 to 61.884', clock: { citation: 'KRS 61.880(1)' } };
const cand = id => ({ pageAri: `ari:cloud:confluence:c:page/${id}`, pageId: id, title: `Page ${id}`, paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'ISR-3' }] });
const run = { at: '2026-11-14T15:00:00Z', ms: 900, queries: [{ opName: 'custom:assignedToLinkingPages', params: {}, rows: 2, errors: [] }],
  coverage: { workItems: 3, unreadable: [{ workItemKey: 'ISR-3', count: 2 }], unresolvedLinks: 0, outOfWindow: 0, notSearched: [{ query: 'custom:reportedBy', custodian: 'Alana Grant', errors: ['500'] }] } };

function sent() {
  let l = newLedger({ requestKey: 'CLSD-1', received: '2026-11-10', scope: { custodians: [{ name: 'Alana Grant', accountId: 'a' }], from: '2026-09-01', to: '2026-11-10', keywordPhrase: 'permit portal outage' } });
  l = mergeRun(l, run, [cand('1'), cand('2')]);
  l = mergeKeywordHits(l, [{ pageAri: 'ari:cloud:confluence:c:page/9', pageId: '9', title: 'Outage notes' }]);
  l.keywordRun = { at: '2026-11-14T15:01:00Z', cql: 'text ~ "permit portal outage" AND type = page', hits: 1 };
  l = setRelevance(l, cand('1').pageAri, true, 'about the outage');
  l = setRelevance(l, cand('2').pageAri, true, 'about the outage');
  l = setRelevance(l, 'ari:cloud:confluence:c:page/9', false, 'other outage');
  l = setDisclosure(l, cand('1').pageAri, true);
  l = setDisclosure(l, cand('2').pageAri, false, KY_EXEMPTIONS[0].id, 'Names a private citizen.');
  l.collectionTasks.push({ source: 'Custodian', custodian: { name: 'Alana Grant', accountId: 'a' }, issueKey: 'ISR-9', askedAt: '2026-11-11', due: '2026-11-14', status: 'answered', answer: 'nothing further', answeredAt: '2026-11-12' });
  return l;
}

test('declaration reads the ledger and never changes it or its hash', () => {
  const l = sent(), before = structuredClone(l), h = ledgerHash(l);
  const f = declarationFacts(l, { jurisdiction: KY, due: '2026-11-17', sentOn: '2026-11-14', exemptions: KY_EXEMPTIONS });
  assert.deepEqual(l, before);
  assert.equal(ledgerHash(l), h);
  assert.equal(f.searchRecordHash, h);
});

test('declaration states who, terms, methods, what each found, and what was not searched', () => {
  const f = declarationFacts(sent(), { jurisdiction: KY, due: '2026-11-17', sentOn: '2026-11-14', exemptions: KY_EXEMPTIONS });
  assert.deepEqual(f.custodians, ['Alana Grant']);
  assert.equal(f.terms.phrase, 'permit portal outage');
  assert.deepEqual(f.methods.map(m => [m.method.split(' ')[0], m.found]), [['Teamwork', 2], ['Keyword', 1], ['Custodian', 0]]);
  assert.equal(f.methods[2].answer, 'nothing further');
  // A failed query is a failure, never an empty result, and loses the panel's "press" advice.
  assert.deepEqual(f.failures, ['Not searched: custom:reportedBy for Alana Grant (the query failed).']);
  assert.ok(f.notSearched.some(s => /^2 linked records, linked from ISR-3: the clerk's account can't open them/.test(s)));
  assert.ok(f.notSearched.some(s => /asked to search them\.$/.test(s)));
  // Every place not searched carries its reason after a colon.
  assert.ok(f.notSearched.every(s => /: /.test(s)));
  assert.ok(f.notSearched.includes(RETENTION_LINE));
  assert.match(f.queryVersion, /^[0-9a-f]{12}$/);
  assert.deepEqual(f.results.withheld, [{ title: 'Page 2', under: KY_EXEMPTIONS[0].citation }]);
  assert.equal(f.results.released, 1);
  assert.equal(f.results.notResponsive, 1);

  // A keyword search that stored an incomplete index check is a limitation, with or without a graph run. A search with no
  // check, or a full index, adds nothing, so those declarations and their hashes stay as they were.
  const facts = (index, change = {}) => { const l = { ...sent(), ...change }; return declarationFacts({ ...l, keywordRun: { ...l.keywordRun, ...(index && { index }) } }, { jurisdiction: KY, due: '2026-11-17', sentOn: '2026-11-14', exemptions: KY_EXEMPTIONS }); };
  const NONE = "The keyword count isn't complete: Confluence's search listed none of the 66 demo pages on this site when it ran.";
  assert.ok(facts({ of: 66, found: 0 }).limitations.includes(NONE));
  assert.ok(facts({ of: 66, found: 0 }, { runs: [] }).limitations.includes(NONE));
  assert.ok(facts({ of: 66, found: 40 }).limitations.some(s => /^The keyword count may be too low: .*only 40 of the 66/.test(s)));
  assert.ok(facts({ failed: true }).limitations.some(s => /^The keyword count may be too low: Silcrow couldn't check/.test(s)));
  assert.equal(declarationHash(facts({ of: 66, found: 66 })), declarationHash(f));
  assert.equal(facts({ of: 66, found: 0 }).searchRecordHash, f.searchRecordHash);
});

test('with no custodian asked, the declaration says email, drives and paper were not searched', () => {
  const l = sent(); l.collectionTasks = [];
  const f = declarationFacts(l, { jurisdiction: FED, sentOn: '2026-11-14' });
  assert.ok(f.notSearched.some(s => /shared drives and paper files: Silcrow can't reach them \(no mail archive is connected\), and no custodian was asked\./.test(s)));
});

test('the declaration names the chosen jurisdiction, never Kentucky by default', () => {
  assert.throws(() => declarationFacts(sent(), { sentOn: '2026-11-14' }), /jurisdiction/);
  const l = sent(); l.collectionTasks = [];
  const html = renderDeclaration(declarationFacts(l, { jurisdiction: FED, due: '2026-12-09', sentOn: '2026-11-14' }), { agency: 'Test agency' });
  assert.match(html, /5 U\.S\.C\. 552\(a\)\(6\)\(A\)\(i\)/);
  assert.doesNotMatch(html.replace(/Kentucky Attorney General, 25-ORD-272|\(Ky\. 2013\)|ag\.ky\.gov[^ "<]*/g, ''), /KRS|Kentucky/);
});

test('the declaration hash is printed, stable, and moves with any fact', () => {
  const o = { jurisdiction: KY, due: '2026-11-17', sentOn: '2026-11-14', exemptions: KY_EXEMPTIONS };
  const f = declarationFacts(sent(), o), h = declarationHash(f);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(declarationHash(declarationFacts(sent(), o)), h);
  assert.notEqual(declarationHash({ ...f, dates: { ...f.dates, sent: '2026-11-15' } }), h);
  const html = renderDeclaration(f, { agency: 'A' });
  assert.ok(html.includes(`Declaration hash (SHA-256 of this page's facts, canonical JSON as in Silcrow's HASH-SPEC section 2): ${h}`));
  assert.ok(html.includes(f.searchRecordHash));
  for (const a of AUTHORITIES) assert.ok(html.includes(a.url));
});

test('declaration title names the request and the send time', () => {
  const t = declarationTitle('CLSD-1', '2026-11-14T15:02:03.000Z');
  assert.equal(t, 'Search declaration CLSD-1, 2026-11-14 10:02:03');
});

test('by whom: a run that stored its account names the person; an older run keeps "run as the clerk"', () => {
  const o = { jurisdiction: KY, sentOn: '2026-11-14' };
  const old = declarationFacts(sent(), o);
  assert.equal(old.methods[0].method, 'Teamwork Graph search, run as the clerk');
  assert.equal(old.methods[0].by, undefined);
  assert.equal(old.methods[1].by, undefined);
  assert.deepEqual(old.methods[2].by, ['Searched by Alana Grant']);
  const l = sent();
  l.runs = l.runs.map(r => ({ ...r, by: 'clerk-1' }));
  l.keywordRun = { ...l.keywordRun, by: 'clerk-1' };
  const f = declarationFacts(l, { ...o, people: { 'clerk-1': 'Dana Ruiz' } });
  assert.equal(f.methods[0].method, 'Teamwork Graph search');
  assert.deepEqual(f.methods[0].by, ['Run by Dana Ruiz, 2026-11-14']);
  assert.deepEqual(f.methods[1].by, ['Run by Dana Ruiz, 2026-11-14']);
  assert.ok(renderDeclaration(f, { agency: 'A' }).includes('<td>Run by Dana Ruiz, 2026-11-14</td>'));
  // An account the send couldn't name keeps the old wording rather than printing an id.
  assert.equal(declarationFacts(l, o).methods[0].method, 'Teamwork Graph search, run as the clerk');
});

test('storing who ran a search leaves the search record hash, and so the letter, unchanged', () => {
  const l = sent(), h = ledgerHash(l);
  const withBy = { ...l, runs: l.runs.map(r => ({ ...r, by: 'clerk-1' })), keywordRun: { ...l.keywordRun, by: 'clerk-1' } };
  assert.equal(ledgerHash(withBy), h);
  const o = { agency: 'A', today: '2026-11-14' };
  assert.equal(renderLetter(withBy, o), renderLetter(l, o));
});

test('the declaration links each custodian\'s task, lists every lead with its disposition, and carries the clerk\'s attestation', () => {
  let l = sent();
  l.suggestions = { traced: 1, hits: 1, people: [{ accountId: 'c', name: 'Cassi Owens', hits: 1, workItems: [{ key: 'PWIT-11', relations: ['assigned'] }] }] };
  l = setDisposition(l, 'person:c', 'out-of-scope', 'Works on bridges, not the permit portal.', 'clerk-1', '2026-11-13T10:00:00Z');
  const f = declarationFacts(l, { jurisdiction: KY, sentOn: '2026-11-14', siteUrl: 'https://x.atlassian.net/', people: { 'clerk-1': 'Dana Ruiz' },
    leads: leadsOf(l), attestation: { name: 'Dana Ruiz', role: 'Records custodian', at: '2026-11-14T12:00:00Z' } });
  assert.deepEqual(f.notified, [{ name: 'Alana Grant', key: 'ISR-9', url: 'https://x.atlassian.net/browse/ISR-9', asked: '2026-11-11', due: '2026-11-14', status: 'answered 2026-11-12: nothing further' }]);
  assert.deepEqual(f.leads, [{ id: 'person:c', kind: 'person', label: 'Cassi Owens', via: 'connected to 1 keyword hit through PWIT-11',
    disposition: 'Out of scope: Works on bridges, not the permit portal.', by: 'Dana Ruiz', at: '2026-11-13' }]);
  const html = renderDeclaration(f, { agency: 'A' });
  assert.ok(html.includes('<a href="https://x.atlassian.net/browse/ISR-9">ISR-9</a>'));
  assert.ok(html.includes(`&quot;${ATTESTATION_STATEMENT}&quot; Confirmed in Silcrow by Dana Ruiz, Records custodian, on 2026-11-14.`));
  assert.match(ATTESTATION_STATEMENT, /not a sworn statement and not legal advice/);
  assert.doesNotMatch(ATTESTATION_STATEMENT, /swear|oath|under penalty/i);
  // Without a confirmation the page says so rather than implying one.
  assert.ok(renderDeclaration(declarationFacts(l, { jurisdiction: KY, sentOn: '2026-11-14' }), { agency: 'A' }).includes('Not attested'));
});

test('the withholding index lists each withheld or redacted record with exemption, reason, part released and reviewer', () => {
  const l = { ...sent(), decidedBy: { [cand('2').pageAri]: 'clerk-1' } };
  const ky = declarationFacts(l, { jurisdiction: KY, sentOn: '2026-11-14', exemptions: KY_EXEMPTIONS, people: { 'clerk-1': 'Dana Ruiz' } });
  assert.deepEqual(ky.withheldIndex, [{ id: cand('2').pageAri, title: 'Page 2', exemption: KY_EXEMPTIONS[0].citation, reason: 'Names a private citizen.',
    released: 'Withheld in full; no part released', reviewer: 'Dana Ruiz' }]);
  const fed = declarationFacts(l, { jurisdiction: { ...FED, exemptions: 'foia' }, sentOn: '2026-11-14' });
  assert.match(fed.withheldIndex[0].foreseeableHarm, /no separate field/);
  assert.ok(renderDeclaration(fed, { agency: 'A' }).includes('<th>Foreseeable harm</th>'));
});

test('the declaration stays off the public log: the row carries none of it, and the exhibit\'s letter drops its link', () => {
  const l = { ...sent(), responded: { at: '2026-11-14T15:00:00Z', ledgerHash: 'a'.repeat(64), logPageUrl: 'https://x/wiki/log', declaration: { pageId: '9', url: 'https://x/wiki/decl', sha256: 'b'.repeat(64) }, attestation: { accountId: 'clerk-1', role: 'Records officer', at: 't' } } };
  const row = JSON.stringify(publicRow(l));
  assert.doesNotMatch(row, /decl|bbbbbbbb|clerk-1|Records officer|attest/i);
  const letter = ['Dear requester,', declarationLetterLine('https://x/wiki/decl'), 'Search record ' + 'a'.repeat(64)].join('\n');
  assert.equal(withoutDeclarationLine(letter), ['Dear requester,', 'Search record ' + 'a'.repeat(64)].join('\n'));
});

test('federal foreseeable harm: the clerk states it per withheld record, outside the hash; it reaches the declaration and never the public log', () => {
  const fedEx = exemptionsFor(jurisdictionOf({ jurisdiction: 'us-federal' }));
  let l = { ...sent(), jurisdiction: 'us-federal' };
  l = setDisclosure(l, cand('2').pageAri, false, fedEx[0].id, 'Names a private citizen.');
  const h = ledgerHash(l), harm = 'Release would expose a private citizen to contact the exemption protects against.';
  const after = setForeseeableHarm(l, cand('2').pageAri, '  ' + harm + ' ');
  assert.equal(ledgerHash(after), h, 'outside ledgerHash, so HASH-SPEC is unchanged');
  const f = declarationFacts(after, { jurisdiction: jurisdictionOf(after), sentOn: '2026-11-14' });
  assert.equal(f.withheldIndex[0].foreseeableHarm, harm);
  assert.ok(renderDeclaration(f, { agency: 'A' }).includes(harm));
  // Empty text clears it back to the fallback.
  assert.match(declarationFacts(setForeseeableHarm(after, cand('2').pageAri, ''), { jurisdiction: jurisdictionOf(after), sentOn: '2026-11-14' }).withheldIndex[0].foreseeableHarm, /no separate field/);
  // Refused: a released record, a Kentucky request, and anything after a send.
  assert.throws(() => setForeseeableHarm(after, cand('1').pageAri, harm), /withheld or redacted/);
  assert.throws(() => setForeseeableHarm(sent(), cand('2').pageAri, harm), /federal/);
  const done = { ...after, responded: { at: '2026-11-14T15:00:00Z', ledgerHash: h, logPageUrl: 'https://x/wiki/log' } };
  assert.throws(() => setForeseeableHarm(done, cand('2').pageAri, 'changed'), /already sent/);
  // Off the public log: neither the row nor the log page carries it.
  assert.ok(!JSON.stringify(publicRow(done)).includes('private citizen to contact'));
  assert.ok(!renderLogPage(done, { agency: 'A', today: '2026-11-14' }).includes('private citizen to contact'));
});

test('the Kentucky authority (Fort Thomas, quoted in 25-ORD-272) shows only on a Kentucky declaration', () => {
  const ky = AUTHORITIES.find(a => a.kentucky);
  assert.match(ky.url, /ag\.ky\.gov/);
  assert.ok(renderDeclaration(declarationFacts(sent(), { jurisdiction: KY, sentOn: '2026-11-14' }), { agency: 'A' }).includes(ky.url));
  for (const j of [{ ...FED, exemptions: 'foia' }, { name: 'Pennsylvania', law: 'Right-to-Know Law, 65 P.S. 67.101 to 67.3104', clock: { citation: '65 P.S. 67.901' } }]) {
    const html = renderDeclaration(declarationFacts(sent(), { jurisdiction: j, sentOn: '2026-11-14' }), { agency: 'A' });
    assert.ok(!html.includes(ky.url) && !html.includes('Fort Thomas'), j.name);
    assert.ok(html.includes('Valencia-Lucena'), 'the federal authorities stay');
  }
});
