// Pennsylvania's exemption catalog (65 P.S. 67.708(b), src/ledger/exemptions.js PA_EXEMPTIONS): a PA draft, letter and
// declaration speak the Right-to-Know Law, and nothing from Kentucky or another catalog gets through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, setRelevance, setDisclosure } from '../src/ledger/state.js';
import { renderLetter } from '../src/ledger/letter.js';
import { declarationFacts, renderDeclaration } from '../src/ledger/declaration.js';
import { jurisdiction } from '../src/clock/engine.js';
import { buildDraftMessages } from '../src/drafts/prompt.js';
import { judgeReply } from '../src/drafts/store.js';
import { exemptionsFor, PA_EXEMPTIONS } from '../src/ledger/exemptions.js';

const PA = jurisdiction('pa');
const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({ pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }] });
const run = { at: '2026-12-14T15:00:00.000Z', ms: 10, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const base = () => {
  let l = { ...newLedger({ requestKey: 'REC-7', received: '2026-12-14', scope: { custodians: [{ name: 'Alana Grant', accountId: 'u1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'permit' } }), jurisdiction: 'pa' };
  l = mergeRun(l, run, [cand('1', 'Cutover notes'), cand('2', 'Code complaint file')]);
  l = setRelevance(l, ari('1'), true, 'About the cutover');
  return setRelevance(l, ari('2'), true, 'The complaint');
};
const decided = () => {
  const l = setDisclosure(base(), ari('1'), true, '67.708(b)(6)', 'A home telephone number.', ['555-0142']);
  return setDisclosure(l, ari('2'), false, '67.708(b)(17)', 'An open code enforcement investigation.');
};
const KENTUCKY = /KRS|Kentucky|61\.87|Attorney General|Fort Thomas|ag\.ky\.gov/;

test('each PA exemption is a verified pa.json rule, word for word', () => {
  assert.equal(PA.exemptions, 'pa');
  assert.deepEqual(exemptionsFor(PA), PA_EXEMPTIONS);
  assert.deepEqual(PA_EXEMPTIONS.map(e => e.id), [3, 4, 6, 10, 11, 12, 16, 17].map(n => `67.708(b)(${n})`));
  for (const e of PA_EXEMPTIONS) {
    const r = PA.rules.find(r => r.citation === e.citation);
    assert.equal(r?.status, 'verified', e.citation);
    assert.equal(r.quote, e.text, e.citation);
  }
  for (const id of ['appeal', 'redaction', 'record', 'presumption']) assert.equal(PA.rules.find(r => r.id === id)?.status, 'verified', id);
});

test('a PA withholding needs a listed 67.708(b) exemption; unlisted, Kentucky and federal ids are refused', () => {
  const l = base();
  assert.equal(setDisclosure(l, ari('2'), false, '67.708(b)(16)', 'A criminal investigation.').records[ari('2')].disclosure.exemptionId, '67.708(b)(16)');
  for (const id of ['67.708(b)(5)', '61.878(1)(a)', '552(b)(6)'])
    assert.throws(() => setDisclosure(l, ari('2'), false, id, 'x'), /needs an exemption from the Pennsylvania exemptions/, id);
  const fed = { ...l, jurisdiction: 'us-federal' };
  assert.throws(() => setDisclosure(fed, ari('2'), false, '67.708(b)(6)', 'x'), /Federal \(FOIA\) exemptions/);
});

test('a PA draft names the Right-to-Know Law, lists only 67.708(b), and can withhold under a listed exemption', () => {
  const rec = { title: 'Firewall rules', text: 'The admin password for the city firewall is kept in vault 3.', kind: 'page' };
  const m = buildDraftMessages({ requestText: 'r', record: rec, paths: null, exemptions: exemptionsFor(PA), place: PA })[0].content;
  assert.match(m, /^You draft records decisions for a clerk at a Pennsylvania agency answering a request under the Right-to-Know Law \(65 P\.S\. 67\.101 to 67\.3104\)\./);
  assert.match(m, /presumed to be a public record/);
  assert.match(m, /- 67\.708\(b\)\(4\): A record regarding computer hardware/);
  assert.doesNotMatch(m, KENTUCKY);
  assert.doesNotMatch(m, /552\(b\)/);
  const wh = { responsive: true, reason: 'Firewall setup.', quote: 'admin password for the city firewall', release: false, exemptionId: '67.708(b)(4)', explanation: 'It says where the firewall credential is kept.' };
  assert.deepEqual(judgeReply(JSON.stringify(wh), rec, exemptionsFor(PA)), { draft: wh });
  assert.ok(judgeReply(JSON.stringify({ ...wh, exemptionId: '61.878(1)(a)' }), rec, exemptionsFor(PA)).dropped);
});

test('a PA letter cites 67.708(b)(n) with its text, the 67.706 redaction rule and the 67.1101 appeal, and nothing from Kentucky', () => {
  const t = renderLetter(decided(), { agency: 'Fictional borough (demo)', today: '2026-12-18' });
  assert.match(t, /65 P\.S\. 67\.901 gives the agency five business days/);
  assert.match(t, /Withheld under 65 P\.S\. 67\.708\(b\)\(17\), which covers: "A record of an agency relating to a noncriminal investigation/);
  assert.match(t, /Released with redactions under 65 P\.S\. 67\.708\(b\)\(6\), which covers: "\(i\) The following personal identification information/);
  assert.match(t, /65 P\.S\. 67\.706: "If the information which is not subject to access is an integral part/);
  assert.match(t, /appeal with the Office of Open Records.*within 15 business days of the mailing date of this response \(65 P\.S\. 67\.1101\(a\)\(1\)\)/);
  assert.doesNotMatch(t, KENTUCKY);
  assert.doesNotMatch(t, /5 U\.S\.C\./);
});

test('a PA declaration lists 67.708(b) citations and nothing from Kentucky', () => {
  const l = { ...decided(), responded: { at: '2026-12-18T15:00:00Z' } };
  const f = declarationFacts(l, { jurisdiction: PA, sentOn: '2026-12-18', exemptions: exemptionsFor(PA) });
  assert.deepEqual(f.withheldIndex.map(w => w.exemption), ['65 P.S. 67.708(b)(6)', '65 P.S. 67.708(b)(17)']);
  const html = renderDeclaration(f, { agency: 'Fictional borough (demo)' });
  assert.match(html, /65 P\.S\. 67\.708\(b\)\(17\)/);
  assert.doesNotMatch(html, KENTUCKY);
});
