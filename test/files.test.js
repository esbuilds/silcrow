// Card A4: files a custodian attaches to their task become records the clerk decides and can release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure, canRespond, ledgerHash } from '../src/ledger/state.js';
import { askedTask, fileCandidates, mergeFiles, fileKey, lateFilesLine } from '../src/ledger/collect.js';
import { overlapCounts, recordsHeading, recordPathLines, FILE_MAX_BYTES } from '../src/ledger/copy.js';
import { readFileSync } from 'node:fs';
import { nextOf } from '../src/ledger/snapshot.js';
import { nextStep } from '../src/ledger/nextstep.js';
import { renderLetter, attachmentNames, sendCap, sendCapError, multipartBody } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { publicRow } from '../src/ledger/publiclog.js';
import { checkRecord } from '../src/ledger/verify.js';

const CASSI = { name: 'Cassi Owens', accountId: 'acc-cassi' };
const SCOPE = { custodians: [CASSI], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
const ari = id => `ari:cloud:confluence:c:page/${id}`;
const page = id => ({ pageAri: ari(id), pageId: id, title: `Page ${id}`, webUrl: `https://x/wiki/${id}`, paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }] });
const run = { at: '2026-11-30T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 1, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const task = askedTask({ custodian: CASSI, due: '2026-12-04' }, 'PWIT-43', '2026-12-01');
const att = (id, filename, size = 48213, mimeType = 'message/rfc822') => ({
  id: String(id), filename, size, mimeType, created: '2026-12-02T14:00:00.000-0500',
  author: { accountId: 'acc-cassi', displayName: 'Cassi Owens' }, content: `https://x/rest/api/3/attachment/content/${id}`,
});
const EML = att(10001, 'RE 5th and Main signal timing.eml');
const OPTS = { agency: 'City of Ashford, Kentucky, Public Works IT (fictional)', today: '2026-12-03' };

const base = () => mergeRun(newLedger({ requestKey: 'REC-2', received: '2026-11-30', scope: SCOPE }), run, [page('1')]);
const withFile = (l = base(), files = [EML]) => mergeFiles(l, fileCandidates(task, files));

test('an attachment on a custodian task becomes a file record with where it came from', () => {
  const [c] = fileCandidates(task, [EML, { filename: 'no id' }]);
  assert.deepEqual(c, {
    pageAri: 'file:10001', title: 'RE 5th and Main signal timing.eml', paths: [], webUrl: 'https://x/rest/api/3/attachment/content/10001',
    file: { attachmentId: '10001', filename: 'RE 5th and Main signal timing.eml', size: 48213, mimeType: 'message/rfc822',
      custodian: 'Cassi Owens', attachedBy: 'Cassi Owens', taskKey: 'PWIT-43', attachedAt: '2026-12-02T14:00:00.000-0500' },
  });
  assert.equal(fileCandidates(task, undefined).length, 0);
  assert.deepEqual(recordPathLines(c), ['Attached by Cassi Owens to PWIT-43']);
  const l = withFile();
  assert.deepEqual(l.records[fileKey('10001')], { candidate: c, relevance: null, disclosure: null, stillFound: true });
  assert.equal(canRespond(setRelevance(l, ari('1'), false, 'Other corridor')).reasons[0], '1 record has no relevance decision.', 'an undecided file blocks the response');
});

test('refreshing again dedupes by attachment id and keeps the decision; after a send nothing joins', () => {
  let l = setRelevance(withFile(), 'file:10001', true, 'Email about the corridor');
  const again = withFile(l, [EML, att(10002, 'timing.pdf', 900, 'application/pdf')]);
  assert.equal(Object.keys(again.records).length, 3);
  assert.equal(again.records['file:10001'].relevance.reason, 'Email about the corridor');
  assert.equal(withFile(l), l, 'nothing new: the same ledger back');
  const sentL = { ...l, responded: { at: '2026-12-03T15:00:00Z' } };
  const late = withFile(sentL, [EML, att(10003, 'late.pdf'), att(10004, 'later.pdf')]);
  assert.equal(late.records, sentL.records, 'the record set is frozen once the letter is out');
  assert.equal(ledgerHash(late), ledgerHash(sentL));
  assert.equal(lateFilesLine(late), '2 files were attached after the response was sent. They are not part of it.');
  assert.equal(lateFilesLine(withFile(sentL, [EML, att(10003, 'late.pdf')])), '1 file was attached after the response was sent. It is not part of it.');
  assert.equal(lateFilesLine(withFile(sentL, [EML])), null, 'nothing new after the send: no line');
  assert.equal(lateFilesLine(withFile(l, [EML, att(10003, 'late.pdf')])), null, 'before the send a new file joins as a record instead');
  // A search run after the file joined doesn't mark it "no longer found".
  l = mergeKeywordHits(mergeRun(l, run, []), []);
  assert.equal(l.records['file:10001'].stillFound, true);
});

test('files count as their own source in the heading and the split, never as graph or keyword', () => {
  assert.deepEqual(overlapCounts(Object.values(withFile().records)), { graph: 1, keyword: 0, both: 0, files: 1 });
  assert.equal(recordsHeading(Object.values(withFile().records)), 'Records: 2 (graph 1, keyword 0, files 1)');
  assert.equal(recordsHeading(Object.values(base().records)), 'Records: 1 (graph 1, keyword 0)', 'no files: the heading the video reads is unchanged');
});

test('a file is released whole or withheld: no redaction, and nothing over the size cap is released', () => {
  const l = setRelevance(withFile(withFile(), [EML, att(10009, 'scan.pdf', FILE_MAX_BYTES + 1, 'application/pdf')]), 'file:10001', true, 'Email about the corridor');
  assert.throws(() => setDisclosure(l, 'file:10001', true, '61.878(1)(a)', 'A home address', ['12 Elm St']), /Files can't be redacted here\. Release whole or withhold\./);
  assert.deepEqual(setDisclosure(l, 'file:10001', true).records['file:10001'].disclosure, { release: true });
  const big = setRelevance(l, 'file:10009', true, 'Scan of the timing sheet');
  assert.throws(() => setDisclosure(big, 'file:10009', true), /scan\.pdf is over 10 MB, too large to send from here\. Withhold it, or hand it over outside the app\./);
  assert.equal(setDisclosure(big, 'file:10009', false, '61.878(1)(a)', 'Lists home phone numbers of residents.').records['file:10009'].disclosure.release, false);
  assert.throws(() => setDisclosure(l, 'file:10001', false), /Withholding needs an exemption/);
});

test('one send carries at most 15 records and 10 MB of custodian files, and the panel says so before Send', () => {
  const three = Array.from({ length: 3 }, (_, i) => att(30000 + i, `t${i}.pdf`, 3 * 1024 * 1024, 'application/pdf'));
  let small = withFile(base(), three);
  for (const k of Object.keys(small.records)) small = setDisclosure(setRelevance(small, k, true, 'About the corridor'), k, true);
  assert.equal(sendCapError(small), null, '9 MB fits');
  const nine = Array.from({ length: 9 }, (_, i) => att(20000 + i, `f${i}.pdf`, 3 * 1024 * 1024, 'application/pdf'));
  let l = withFile(base(), nine);
  for (const k of Object.keys(l.records)) l = setDisclosure(setRelevance(l, k, true, 'About the corridor'), k, true);
  assert.match(sendCapError(l), /^The released custodian files add up to 27 MB, and one send can carry at most 10 MB\./);
  l = withFile(base(), Array.from({ length: 14 }, (_, i) => att(40000 + i, `g${i}.txt`, 1000)));
  for (const k of Object.keys(l.records)) l = setDisclosure(setRelevance(l, k, true, 'About it'), k, true);
  assert.equal(sendCap(l), null, '15 fit');
  l = withFile(l, [att(29999, 'g.pdf', 1)]);
  l = setDisclosure(setRelevance(l, 'file:29999', true, 'About it'), 'file:29999', true);
  assert.equal(sendCapError(l), 'This response releases 16 records, and one send can attach at most 15. Nothing was sent.');
  const why = 'This response releases 16 records, and one send can attach at most 15.', next = nextOf(l, { ok: false, reasons: [why], states: ['other'] });
  assert.equal(sendCap(l), why);
  assert.deepEqual([next.line, nextStep(next).text], [why, 'Change a decision in the records below, or answer this request outside Silcrow.']);
  assert.match(nextStep(nextOf(l, { ok: false, reasons: ['Waiting on X.'], states: ['other'] })).text, /under Collection tasks/);
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8'), forge = readFileSync(new URL('../src/forge.js', import.meta.url), 'utf8');
  assert.match(index, /await gateOf\(key, ledger, false\)/, "Jira's own Resolve doesn't ask about the size of a send");
  assert.match(index, /toSend && !ledger\.responded \? sendCap\(ledger\) : null/);
  assert.match(forge, /const UPLOAD_GROUP = 5;/);
  assert.equal(sendCapError(base()), null);
});

function decided() {
  let l = withFile(base(), [EML, att(10002, 'complaint.pdf', 900, 'application/pdf')]);
  l = setDisclosure(setRelevance(l, ari('1'), true, 'Field notes'), ari('1'), true);
  l = setDisclosure(setRelevance(l, 'file:10001', true, 'Email about the corridor'), 'file:10001', true);
  return setDisclosure(setRelevance(l, 'file:10002', true, 'Resident complaint'), 'file:10002', false, '61.878(1)(a)', 'Names a private citizen and her home address.');
}

test('the search record hash covers file records: name, attachment id, size and decision', () => {
  const l = decided(), h = ledgerHash(l);
  const tweak = f => { const x = structuredClone(l); f(x.records['file:10001']); return ledgerHash(x); };
  assert.notEqual(tweak(r => { r.candidate.file.size += 1; }), h);
  assert.notEqual(tweak(r => { r.candidate.file.attachmentId = '10003'; }), h);
  assert.notEqual(tweak(r => { r.candidate.file.filename = 'other.eml'; }), h);
  assert.notEqual(tweak(r => { r.disclosure = { release: false, exemptionId: '61.878(1)(a)', explanation: 'x' }; }), h);
  assert.equal(ledgerHash(structuredClone(l)), h);
  // "Check the record" looks for the released file on the request by its sent name.
  const sentL = { ...l, responded: { ledgerHash: h, logPageVersion: 1, files: [{ pageAri: 'file:10001', name: 'REC-2 - RE 5th and Main signal timing.eml', sha256: 'a'.repeat(64) }] } };
  const pg = { body: `x ${h}`, version: 1, editor: null };
  assert.equal(checkRecord(sentL, { page: pg, attachments: ['REC-2 - RE 5th and Main signal timing.eml'] }).ok, true);
  assert.match(checkRecord(sentL, { page: pg, attachments: [] }).lines[2].text, /Missing from the request: REC-2 - RE 5th and Main signal timing\.eml\./);
});

test('the letter lists a released file under its own extension and who handed it over; the public log counts it and never names it', () => {
  const l = decided();
  assert.deepEqual(attachmentNames(l), { [ari('1')]: 'REC-2 - Page 1.html', 'file:10001': 'REC-2 - RE 5th and Main signal timing.eml' });
  const text = renderLetter(l, { ...OPTS, files: [{ pageAri: 'file:10001', name: 'REC-2 - RE 5th and Main signal timing.eml', sha256: 'ab12'.repeat(16) }] });
  assert.ok(text.includes('Released records (2):'));
  assert.ok(text.includes('- RE 5th and Main signal timing.eml (attached as "REC-2 - RE 5th and Main signal timing.eml", a file handed over by Cassi Owens, SHA-256 ab12ab12ab12ab12)'));
  assert.ok(text.includes('- complaint.pdf. Withheld under KRS 61.878(1)(a)'));
  assert.ok(!/searched (your |their )?email/i.test(text), 'never says the app searched email');
  const log = renderLogPage(l, OPTS);
  assert.ok(log.includes('custodian file') && log.includes('Attached by Cassi Owens to PWIT-43'));
  const row = publicRow({ ...l, responded: { at: '2026-12-03T15:00:00Z' } });
  assert.deepEqual(row.counts, { released: 2, redacted: 0, withheld: 1 });
  for (const s of ['.eml', 'complaint', 'PWIT-43', '10001']) assert.ok(!JSON.stringify(row).includes(s), s);
});

test('multipart body sends a custodian file byte for byte under its own type', () => {
  const bytes = Buffer.from([0, 255, 13, 10, 45, 45]);
  const body = multipartBody([{ name: 'REC-2 - a.pdf', content: bytes, type: 'application/pdf' }, { name: 'REC-2 - b.bin', content: bytes, type: 'x"\r\nEvil: 1' }], 'BND');
  const head = '--BND\r\nContent-Disposition: form-data; name="file"; filename="REC-2 - a.pdf"\r\nContent-Type: application/pdf\r\n\r\n';
  assert.deepEqual(body.subarray(0, head.length + 6), Buffer.concat([Buffer.from(head), bytes]));
  assert.ok(body.toString('latin1').includes('filename="REC-2 - b.bin"\r\nContent-Type: application/octet-stream\r\n'), 'a strange type falls back');
  assert.ok(body.toString('latin1').endsWith('\r\n--BND--\r\n'));
});
