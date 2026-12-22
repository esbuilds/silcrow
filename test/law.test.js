// Every screen and letter speaks the request's own law (src/clock/law.js). Kentucky's lines are the ones the app has
// always printed; a federal FOIA request cites 5 U.S.C. 552 throughout and never KRS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, setRelevance, setDisclosure } from '../src/ledger/state.js';
import { renderLetter } from '../src/ledger/letter.js';
import { delayNoticeText } from '../src/ledger/delaynotice.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { publicRow } from '../src/ledger/publiclog.js';
import { law, lawOf, dueOf } from '../src/clock/law.js';
import { jurisdiction } from '../src/clock/engine.js';
import { buildDraftMessages } from '../src/drafts/prompt.js';
import { exemptionsFor } from '../src/ledger/exemptions.js';

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({ pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z',
  paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }] });
const run = { at: '2026-12-14T15:00:00.000Z', ms: 10, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
function federal() {
  let l = { ...newLedger({ requestKey: 'REC-9', received: '2026-12-14', scope: { custodians: [{ name: 'Alana Grant', accountId: 'u1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'permit' } }), jurisdiction: 'us-federal' };
  l = mergeRun(l, run, [cand('1', 'Cutover notes'), cand('2', 'Interview notes')]);
  l = setRelevance(l, ari('1'), true, 'About the cutover');
  l = setDisclosure(l, ari('1'), true, '552(b)(6)', 'Names a private citizen.', ['Jane Roe']);
  l = setRelevance(l, ari('2'), true, 'Interview');
  return setDisclosure(l, ari('2'), false, '552(b)(6)', 'Names a private citizen and her card number.');
}

test("Kentucky's lines are the ones the app always printed", () => {
  const L = law(jurisdiction('ky'));
  assert.equal(L.gives('2026-12-21'), 'KRS 61.880(1) gives the agency five business days, ending 2026-12-21, to decide whether to comply.');
  assert.equal(L.intakeLine('Monday, Dec 21, 2026'), 'If the agency receives this request today, Kentucky law gives it until Monday, Dec 21, 2026 to answer in writing (KRS 61.880(1)).');
  assert.equal(L.logDueLine('REC-1', 'Dec 14, 2026', 'Dec 21, 2026'), 'Request REC-1. Received Dec 14, 2026. Due Dec 21, 2026: five business days, not counting weekends and Kentucky state holidays.');
  assert.equal(lawOf({ received: '2026-12-14' }), L, 'a ledger with no jurisdiction is Kentucky');
});

test('a federal request: the letter counts 20 working days under 552(a)(6)(A)(i), cites (b)(6) and the appeal right, and never says KRS', () => {
  const l = federal();
  assert.equal(dueOf(l), '2027-01-13');
  const t = renderLetter(l, { agency: 'Fictional federal agency (demo)', today: '2026-12-20' });
  assert.match(t, /5 U\.S\.C\. 552\(a\)\(6\)\(A\)\(i\) gives the agency 20 working days, ending 2027-01-13, to decide whether to comply\./);
  assert.match(t, /Withheld under 5 U\.S\.C\. 552\(b\)\(6\), which covers: "personnel and medical files/);
  assert.match(t, /Any reasonably segregable portion of a record shall be provided/);
  assert.match(t, /appeal to the head of the agency .* not less than 90 days/);
  assert.doesNotMatch(t, /KRS|Kentucky|Attorney General/);
  const page = renderLogPage(l, { agency: 'Fictional federal agency (demo)', today: '2026-12-20' });
  assert.match(page, /Decision due 2027-01-13 under 5 U\.S\.C\. 552\(a\)\(6\)\(A\)\(i\)\./);
  assert.doesNotMatch(page, /KRS/);
  const notice = delayNoticeText({ ...l, delayNotice: { at: '2026-12-15T15:00:00Z', ground: 'in storage', explanation: 'x', availableOn: '2027-01-20' } }, 'A');
  assert.doesNotMatch(notice.split('\n').slice(0, 4).join('\n'), /KRS/);
  assert.deepEqual({ due: publicRow({ ...l, responded: { at: '2026-12-20T15:00:00Z' } }).due, jurisdiction: publicRow({ ...l, responded: { at: '2026-12-20T15:00:00Z' } }).jurisdiction }, { due: '2027-01-13', jurisdiction: 'us-federal' });
});

test('a federal withholding needs a 552(b) exemption; a Kentucky id is refused', () => {
  let l = federal();
  l = setRelevance(l, ari('1'), true, 'About the cutover');
  assert.throws(() => setDisclosure(l, ari('1'), false, '61.878(1)(a)', 'x'), /needs an exemption from the Federal \(FOIA\) exemptions/);
});

test("the draft prompt: Kentucky's v3 text unchanged, federal names FOIA, its harm rule and only the (b) exemptions", () => {
  const rec = { title: 't', text: 'x', kind: 'page' };
  const ky = buildDraftMessages({ requestText: 'r', record: rec, paths: null, exemptions: exemptionsFor(jurisdiction('ky')) })[0].content;
  assert.match(ky, /^You draft records decisions for a clerk at a Kentucky public agency/);
  assert.match(ky, /Kentucky presumes public records are open\./);
  const fed = buildDraftMessages({ requestText: 'r', record: rec, paths: null, exemptions: exemptionsFor(jurisdiction('us-federal')), place: jurisdiction('us-federal') })[0].content;
  assert.match(fed, /^You draft records decisions for a clerk at a federal agency answering a request under the Freedom of Information Act \(5 U\.S\.C\. 552\)\./);
  assert.match(fed, /reasonably foresees that disclosure would harm/);
  assert.match(fed, /- 552\(b\)\(6\): personnel and medical files/);
  assert.doesNotMatch(fed, /Kentucky|KRS|61\.878/);
});

test("Kentucky's record definition in coverage lines becomes the request's own law's, or is left out", () => {
  const ky = "Also searched: whiteboards and databases the custodians created or contributed to. KRS 61.870(2) makes a record public \"regardless of physical form or characteristics.\" A whiteboard or database reaches the graph about 11 minutes after it is made.";
  assert.equal(law(jurisdiction('ky')).localize(ky), ky);
  const fed = law(jurisdiction('us-federal')).localize(ky);
  assert.match(fed, /5 U\.S\.C\. 552\(f\)\(2\) covers information "maintained by an agency in any format, including an electronic format\." A whiteboard/);
  assert.equal(law(jurisdiction('us-federal')).localize('Work items that share words with the request: 2. Each is a record in its own right (KRS 61.870(2)).'), 'Work items that share words with the request: 2. Each is a record in its own right (5 U.S.C. 552(f)(2)).');
});

test('an id with no file is not Kentucky: no date and none of a stub\'s text; only a missing id means Kentucky', async () => {
  const { dueDate, isBuilt } = await import('../src/clock/engine.js');
  const { validateJurisdiction } = await import('../src/clock/schema.js');
  const tn = jurisdiction('tn');
  assert.equal(isBuilt(tn), false);
  assert.equal(dueDate(tn, '2026-12-14'), null);
  assert.equal(jurisdiction(undefined).id, 'ky');
  assert.equal(jurisdiction('').id, 'ky');
  assert.match(law(tn).gives(null), /won't guess a deadline/);
  assert.equal(lawOf({ received: '2026-12-14', jurisdiction: 'tn' }).gives(null), law(tn).gives(null));
  const stub = { id: 'tn', name: 'Tennessee', law: 'Tennessee Public Records Act', unbuilt: 'Code only on LexisNexis.', rules: [{ id: 'clock', citation: 'T.C.A. 10-7-503', quote: 'x', urls: ['https://example.org'], status: 'unverified' }] };
  assert.deepEqual(validateJurisdiction(stub), []);
  assert.equal(isBuilt(stub), false);
  assert.doesNotMatch(Object.values(law(stub)).filter(v => typeof v === 'string').join(' ') + law(stub).gives('2027-01-01') + law(stub).panelLine('2026-12-14'), /10-7-503/);
  assert.equal(validateJurisdiction({ ...stub, rules: [{ ...stub.rules[0], status: 'verified' }] }).length, 1);
});

test('a non-Kentucky request whose file has no draft sentences gets neutral ones, never Kentucky\'s', () => {
  const m = buildDraftMessages({ requestText: 'r', record: { title: 't', text: 'x', kind: 'page' }, paths: null, exemptions: [], place: { id: 'pa', text: {} } })[0].content;
  assert.doesNotMatch(m, /Kentucky|KRS/);
  assert.match(m, /^You draft records decisions for a clerk at a public agency answering a public records request\./);
});
