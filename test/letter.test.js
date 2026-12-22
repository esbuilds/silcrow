import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { renderLetter, plainSummary } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';

const AGENCY = 'City of Ashford, Kentucky, Public Works IT (fictional)';
const cand = (id, title) => ({
  pageAri: `ari:cloud:confluence:c:page/${id}`, pageId: id, title, webUrl: `https://x/wiki/pages/${id}`,
  lastUpdatedAt: '2026-11-13T22:38:20Z', paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }],
});
const ari = id => `ari:cloud:confluence:c:page/${id}`;
const run = {
  at: '2026-11-14T15:00:00.000Z', ms: 2350,
  queries: [{ opName: 'assignedToLinkingPages', params: { userId: 'ari:cloud:identity::user/u1' }, custodian: 'Alana Grant', rows: 3, pages: 1, errors: [] }],
  coverage: { workItems: 34, unreadable: [{ workItemKey: 'PWIT-5', count: 1 }], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] },
};

function decided() {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-04-06', scope: { custodians: [{ name: 'Alana Grant', accountId: 'u1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'permit portal outage' } });
  l = mergeRun(l, run, [cand('1', 'Q3 cutover notes'), cand('2', 'Card 4471 holder interview notes'), cand('3', 'Team lunch <rotation> & more')]);
  l = mergeKeywordHits(l, [{ ...cand('4', 'Permit portal outage FAQ'), paths: undefined }]);
  l = setRelevance(l, ari('1'), true, 'Describes the cutover');
  l = setDisclosure(l, ari('1'), true);
  l = setRelevance(l, ari('2'), true, 'Interview about card misuse');
  l = setDisclosure(l, ari('2'), false, '61.878(1)(a)', 'Names a private citizen and her card number.');
  l = setRelevance(l, ari('3'), false, 'Lunch schedule');
  l = setRelevance(l, ari('4'), true, 'FAQ about the outage');
  l = setDisclosure(l, ari('4'), true);
  return { ...l, collectionTasks: [{ source: 'Email', status: 'Collected' }, { source: 'Paper files', status: 'None held' }], keywordRun: { cql: 'text ~ "permit portal outage" AND type = page', at: '2026-11-14T15:01:00Z', hits: 1 } };
}
const OPTS = { agency: AGENCY, today: '2026-04-15' };

test('letter lists every released and withheld record and leaves out non-responsive ones', () => {
  const t = renderLetter(decided(), OPTS);
  assert.match(t, /Released records \(2\)/);
  assert.match(t, /Q3 cutover notes/);
  assert.match(t, /Permit portal outage FAQ/);
  assert.match(t, /Withheld records \(1\)/);
  assert.ok(!t.includes('Team lunch'));
});

test('withheld lines carry the citation, the exemption text and the explanation', () => {
  const t = renderLetter(decided(), OPTS);
  assert.match(t, /Card 4471 holder interview notes\. Withheld under KRS 61\.878\(1\)\(a\)/);
  assert.match(t, /clearly unwarranted invasion of personal privacy/);
  assert.match(t, /Names a private citizen and her card number\./);
});

test('letter states receipt, issue date and the statutory deadline, and the appeal route', () => {
  const t = renderLetter(decided(), OPTS);
  assert.match(t, /received your request on 2026-04-06/);
  assert.match(t, /issued on 2026-04-15/);
  assert.match(t, /five business days, ending 2026-04-13/);
  assert.match(t, /KRS 61\.880\(2\)/);
});

test('letter includes the delay section only when a delay is set', () => {
  assert.ok(!renderLetter(decided(), OPTS).includes('KRS 61.872(5)'));
  const t = renderLetter({ ...decided(), delay: { explanation: 'Backup tapes are offsite.', availableOn: '2026-04-30' } }, OPTS);
  assert.match(t, /KRS 61\.872\(5\)/);
  assert.match(t, /Backup tapes are offsite\. The records will be available on 2026-04-30\./);
});

test('letter opens with a plain summary of what the requester gets, before any statute', () => {
  const t = renderLetter(decided(), OPTS);
  const first = 'Your request is answered. We are releasing 2 records, attached to this request as files, and withholding 1 record, with the reason below.';
  assert.equal(t.split('\n').find(l => l.trim() && !l.startsWith('City of') && !l.startsWith('Response to')), first);
  assert.ok(t.indexOf(first) < t.indexOf('KRS'));
  assert.equal(plainSummary(1, 0, false), 'Your request is answered. We are releasing 1 record, attached to this request as files.');
  assert.equal(plainSummary(0, 3, false), 'Your request is answered. We are withholding 3 records, with the reason for each below.');
  assert.equal(plainSummary(0, 0, false), 'Your request is answered. We are not releasing or withholding any records.');
  assert.match(plainSummary(2, 0, true), /^Our decision on your request is below\. Some records will be available later/);
});

test('letter ends with the search record hash and has no em dashes', () => {
  const l = decided();
  const t = renderLetter(l, OPTS);
  assert.ok(t.includes(ledgerHash(l)));
  assert.ok(!t.includes('—'));
});

test('log page has every run with its query params, every record with both decisions, coverage and the hash', () => {
  const l = decided();
  const h = renderLogPage(l, OPTS);
  assert.ok(h.includes('assignedToLinkingPages'));
  assert.ok(h.includes('ari:cloud:identity::user/u1'));
  assert.ok(h.includes('2350'));
  assert.ok(h.includes('Lunch schedule'));
  assert.ok(h.includes('Names a private citizen'));
  assert.ok(h.includes('1 linked record you cannot open, linked from PWIT-5.'));
  assert.ok(h.includes('Email') && h.includes('None held'));
  assert.ok(h.includes('text ~ &quot;permit portal outage&quot;'));
  assert.ok(h.includes(ledgerHash(l)));
});

test('log page escapes titles', () => {
  const h = renderLogPage(decided(), OPTS);
  assert.ok(h.includes('Team lunch &lt;rotation&gt; &amp; more'));
  assert.ok(!h.includes('<rotation>'));
});

test('log page lists the Homeland Security notice when a (m) exemption is used', () => {
  let l = decided();
  l = setDisclosure(l, ari('1'), false, '61.878(1)(m)1.f', 'Shows the network layout of the permit system.');
  assert.match(renderLogPage(l, OPTS), /Office of Homeland Security/);
  assert.ok(!renderLogPage(decided(), OPTS).includes('Office of Homeland Security'));
});

import { toAdf } from '../src/ledger/letter.js';
test('toAdf turns the letter into paragraphs and bullet lists with the text untouched', () => {
  const doc = toAdf('Title\n\nReleased records (1):\n- A: https://x\n- B (i) note\n\nEnd');
  assert.equal(doc.type, 'doc');
  assert.deepEqual(doc.content.map(n => n.type), ['paragraph', 'paragraph', 'bulletList', 'paragraph']);
  assert.equal(doc.content[2].content.length, 2);
  assert.equal(doc.content[2].content[1].content[0].content[0].text, 'B (i) note');
});

import { releasedRecords, attachmentNames, recordFile, attachmentComment, MAX_FILES } from '../src/ledger/letter.js';
test('only responsive, released records are attached', () => {
  let l = decided();
  l = setRelevance(l, ari('3'), false, 'Lunch schedule'); // not responsive, never decided for release
  assert.deepEqual(releasedRecords(l).map(r => r.candidate.pageId).sort(), ['1', '4']);
  l = setDisclosure(l, ari('4'), false, '61.878(1)(i)', 'Draft FAQ.');
  assert.deepEqual(releasedRecords(l).map(r => r.candidate.pageId), ['1']);
  assert.equal(MAX_FILES, 15);
});

test('file names carry the request key, are safe on disk, and are unique', () => {
  let l = decided();
  l = mergeRun(l, run, [cand('1', 'Q3 cutover notes'), cand('5', 'Q3 cutover notes'), cand('6', 'a/b: "c"?')]);
  for (const id of ['5', '6']) l = setDisclosure(setRelevance(l, ari(id), true, 'on topic'), ari(id), true);
  const names = attachmentNames(l);
  assert.equal(names[ari('1')], 'REC-1 - Q3 cutover notes.html');
  assert.equal(names[ari('5')], 'REC-1 - Q3 cutover notes (2).html');
  assert.equal(names[ari('6')], 'REC-1 - a b c.html');
  assert.equal(names[ari('2')], undefined); // withheld
});

test('a record file says what it is, what is missing, and escapes the title', () => {
  const f = recordFile({ requestKey: 'REC-1', title: 'Team <lunch> & more', pageId: '3', version: 7, exportedOn: '2026-04-15', bodyHtml: '<p>Body</p>' });
  assert.ok(f.startsWith('<!doctype html>'));
  assert.ok(f.includes('Team &lt;lunch&gt; &amp; more'));
  assert.ok(f.includes('Confluence page 3, version 7'));
  assert.ok(f.includes('Released 2026-04-15 in response to request REC-1.'));
  assert.ok(f.includes('Images and files attached to the page are not included.'));
  assert.ok(f.includes('<p>Body</p>'));
});

test('letter names the attached files in place of links, and says how to get anything missing', () => {
  const t = renderLetter(decided(), OPTS);
  assert.ok(t.includes('- Q3 cutover notes (attached as "REC-1 - Q3 cutover notes.html")'));
  assert.ok(!t.includes('https://x/wiki/pages/1'));
  assert.match(t, /Copies of the released records are attached to this request as files\. Images and files embedded in a page are not included; ask in a reply here if you need them\. You may also inspect the records at our office during regular office hours \(KRS 61\.872\(3\)\)\./);
  const none = setDisclosure(setDisclosure(decided(), ari('1'), false, '61.878(1)(i)', 'Draft.'), ari('4'), false, '61.878(1)(i)', 'Draft.');
  assert.ok(!renderLetter(none, OPTS).includes('attached to this request'));
});

test('the attachment comment is plain and carries no citation', () => {
  assert.equal(attachmentComment(decided()), 'Released records for request REC-1: 2 files attached.');
  assert.ok(!attachmentComment(decided()).includes('('));
});

import { multipartBody } from '../src/ledger/letter.js';
test('multipart body has one "file" part per file and a closing boundary', () => {
  const body = multipartBody([{ name: 'REC-1 - A.html', content: '<p>é</p>' }, { name: 'REC-1 - B.html', content: 'x' }], 'BND');
  assert.ok(Buffer.isBuffer(body));
  assert.equal(body.toString('utf8'),
    '--BND\r\nContent-Disposition: form-data; name="file"; filename="REC-1 - A.html"\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>é</p>\r\n'
    + '--BND\r\nContent-Disposition: form-data; name="file"; filename="REC-1 - B.html"\r\nContent-Type: text/html; charset=utf-8\r\n\r\nx\r\n--BND--\r\n');
});

function redacted() {
  let l = decided();
  l = setDisclosure(l, ari('1'), true, '61.878(1)(a)', 'Names a private citizen who reported the outage.', ['Dolores Whitfield', 'card 4471']);
  return l;
}

test('the letter names the exemption and never the phrase', () => {
  const t = renderLetter(redacted(), OPTS);
  assert.match(t, /Released records \(2\):/);
  assert.match(t, /- Q3 cutover notes \(attached as "REC-1 - Q3 cutover notes\.html"\)\. Released with redactions under KRS 61\.878\(1\)\(a\), which covers: "Public records containing information of a personal nature/);
  assert.match(t, /How it applies: Names a private citizen who reported the outage\./);
  assert.ok(!/whitfield/i.test(t));
  assert.ok(!/card 4471(?! holder)/i.test(t)); // "Card 4471 holder interview notes" is another record's title
  assert.ok(!t.includes('\u2014'));
});

test('the letter quotes KRS 61.878(4) when a record is released with redactions, and gives the appeal route', () => {
  const t = renderLetter(redacted(), OPTS);
  // Text-matched on 2026-11-19 against https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=56330
  assert.ok(t.includes('KRS 61.878(4): "If any public record contains material which is not excepted under this section, the public agency shall separate the excepted and make the nonexcepted material available for examination."'));
  assert.match(t, /We are releasing 2 records, attached to this request as files \(1 with redactions, each marked where the text was\), and withholding 1 record/);
  let l = redacted();
  l = setRelevance(l, ari('2'), false, 'Not about the outage');
  const noWithheld = renderLetter(l, OPTS);
  assert.match(noWithheld, /Withheld records \(0\):/);
  assert.match(noWithheld, /you may ask the Attorney General to review it under KRS 61\.880\(2\)/);
});

test('a letter with no redactions does not mention redaction', () => {
  const t = renderLetter(decided(), OPTS);
  assert.ok(!/redact/i.test(t));
  assert.ok(!t.includes('61.878(4)'));
  assert.equal(plainSummary(2, 1, false, 0), plainSummary(2, 1, false));
});

import { lastArchive, archiveLine } from '../src/ledger/copy.js';
test('older records system: the last run with archive results is listed with the words its title shares, and an older run never shows', () => {
  const runs = [{ archive: [{ title: 'old', url: null, matched: ['old'] }] }, { queries: [] }, { archive: [{ title: 'Signal timing sheet', url: 'https://legacy-archive.example.com/records/1', matched: ['signal', 'timing'] }] }];
  assert.deepEqual(lastArchive(runs).map(a => a.title), ['Signal timing sheet']);
  assert.equal(archiveLine(lastArchive(runs)[0]), 'older records system, title shares: signal, timing');
  assert.deepEqual(lastArchive([{ queries: [] }]), []);
});

test('letter intro: whiteboards and databases provided by hand are counted apart from attached files', () => {
  assert.equal(plainSummary(1, 1, false, 0, 1), 'Your request is answered. We are releasing 1 record, provided separately, and withholding 1 record, with the reason below.');
  assert.equal(plainSummary(3, 0, false, 0, 1), 'Your request is answered. We are releasing 3 records: 2 attached to this request as files and 1 provided separately.');
  assert.equal(plainSummary(3, 0, false, 1, 1), 'Your request is answered. We are releasing 3 records: 2 attached to this request as files (1 with redactions, each marked where the text was) and 1 provided separately.');
  assert.equal(plainSummary(2, 0, false, 0, 0), 'Your request is answered. We are releasing 2 records, attached to this request as files.');
});
