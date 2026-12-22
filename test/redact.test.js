import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cleanPhrases, htmlToText, countMatches, containsPhrase, redactRecord, marker } from '../src/ledger/redact.js';
import { newLedger, mergeRun, setRelevance, setDisclosure } from '../src/ledger/state.js';
import { recordFile, releasedFile, renderLetter, attachmentComment, attachmentNames } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { explainRecord } from '../src/ledger/agent.js';

const CITE = 'KRS 61.878(1)(a)';
const MARK = '[Redacted, KRS 61.878(1)(a)]';
const PHRASE = 'Dolores Whitfield';
const BODY = [
  '<h1>Field notes</h1>',
  '<p>Spoke with Dolores Whitfield about the outage. DOLORES\n   WHITFIELD called twice.</p>',
  '<p>Her card ends 4471. Follow up with dolores&nbsp;<strong>whitfield</strong> on Friday.</p>',
].join('\n');

const cand = (id, title) => ({
  pageAri: `ari:cloud:confluence:c:page/${id}`, pageId: id, title, webUrl: `https://x/wiki/pages/${id}`,
  lastUpdatedAt: '2026-11-13T22:38:20Z', paths: [{ custodian: 'Alana Grant', relation: 'assigned', workItemKey: 'PWIT-3', via: 'content_link' }],
});
const ari = id => `ari:cloud:confluence:c:page/${id}`;
const run = { at: '2026-11-14T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const OPTS = { agency: 'City of Ashford, Kentucky, Public Works IT (fictional)', today: '2026-04-15' };

function ledger(phrases = [PHRASE, 'card ends 4471'], title = 'Field notes') {
  let l = newLedger({ requestKey: 'REC-1', received: '2026-04-06', scope: { custodians: [{ name: 'Alana Grant', accountId: 'u1' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: '' } });
  l = mergeRun(l, run, [cand('1', title), cand('2', 'Q3 cutover notes')]);
  l = setRelevance(l, ari('1'), true, 'Notes from the outage');
  l = setDisclosure(l, ari('1'), true, '61.878(1)(a)', 'Names a private citizen and part of her payment card.', phrases);
  l = setRelevance(l, ari('2'), true, 'Describes the cutover');
  l = setDisclosure(l, ari('2'), true);
  return l;
}
const fileOf = (l, id, bodyHtml) => releasedFile({
  requestKey: l.requestKey, record: l.records[ari(id)], name: attachmentNames(l)[ari(id)], version: 7, exportedOn: '2026-04-15', bodyHtml,
});

test('replaces every occurrence, any case, across line breaks', () => {
  const r = redactRecord({ title: 'Field notes', bodyHtml: BODY, phrases: [PHRASE], citation: CITE });
  assert.equal(r.total, 3);
  assert.deepEqual(r.counts, [3]);
  assert.ok(!/whitfield/i.test(r.bodyHtml));
  assert.ok(!/dolores/i.test(r.bodyHtml));
  assert.equal(r.bodyHtml.split(MARK).length - 1, 3);
  assert.ok(r.bodyHtml.includes(`Spoke with ${MARK} about the outage. ${MARK} called twice.`));
});

test('a redacted body is plain-text paragraphs: tags stripped, entities decoded, then escaped again', () => {
  const r = redactRecord({
    title: 'T', citation: CITE, phrases: ['secret'],
    bodyHtml: '<p>R&amp;D &lt;draft&gt; <a href="https://x/secret-link">link</a></p><ul><li>one secret</li><li>two<br/>three</li></ul><script>var secret = 1;</script><!-- secret --><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[if (a < b) secret()]]></ac:plain-text-body></ac:structured-macro>',
  });
  assert.equal(r.bodyHtml, [
    '<p>R&amp;D &lt;draft&gt; link</p>',
    `<p>one ${MARK}</p>`,
    '<p>two<br>three</p>',
    `<p>if (a &lt; b) ${MARK}()</p>`,
  ].join('\n'));
  assert.ok(!/<a |<li|<ul|<script|href/.test(r.bodyHtml));
});

test('matching ignores inline tags, soft hyphens, zero-width characters, curly quotes and dash variants', () => {
  const html = '<p>O\u2019Brien, Maeve</p><p>O&#39;Bri<em>en</em>,\u200b Maeve</p><p>555\u20130142 and 555-0142 and Card4471</p>';
  const r = redactRecord({ title: 'T', bodyHtml: html, phrases: ["o'brien, maeve", '555-0142', 'card 4471'], citation: CITE });
  assert.deepEqual(r.counts, [2, 2, 1]);
  assert.ok(!/brien|0142|4471/i.test(r.bodyHtml));
});

test('overlapping phrases are both gone, and the bracket text is not searched again', () => {
  const r = redactRecord({ title: 'T', bodyHtml: '<p>Jane Doe Street. KRS file.</p>', phrases: ['Jane Doe', 'Doe Street', 'KRS'], citation: CITE });
  assert.deepEqual(r.counts, [1, 1, 1]);
  assert.equal(r.bodyHtml, `<p>${MARK}. ${MARK} file.</p>`);
});

test('a phrase with zero matches refuses the send', () => {
  const l = ledger([PHRASE, 'Maple Street']);
  assert.throws(() => fileOf(l, '1', BODY), e => {
    assert.match(e.message, /Could not redact: Field notes\./);
    assert.match(e.message, /phrase 2 of 2 was not found/);
    assert.match(e.message, /Nothing was sent\./);
    assert.ok(!e.message.includes('Maple'));
    return true;
  });
});

test('a phrase that survives refuses the send', () => {
  // The title is printed in the file, the file name and the letter, and it is never rewritten.
  assert.throws(() => redactRecord({ title: 'Interview with Dolores  WHITFIELD', bodyHtml: BODY, phrases: [PHRASE], citation: CITE }), e => {
    assert.match(e.message, /Could not redact: Interview with Dolores {2}WHITFIELD\./);
    assert.match(e.message, /phrase 1 of 1 still appears/);
    assert.match(e.message, /Nothing was sent\./);
    return true;
  });
  // A page that changed between the decision and the send, so the phrase now sits in its title.
  const l = ledger();
  l.records[ari('1')].candidate.title = 'Notes on Dolores Whitfield';
  assert.throws(() => fileOf(l, '1', BODY), /still appears.*Nothing was sent\./);
});

test('the released file shows the bracket where the phrase was and never the phrase', () => {
  const f = fileOf(ledger(), '1', BODY);
  assert.equal(f.name, 'REC-1 - Field notes.html');
  assert.equal(f.redacted, 4);
  assert.ok(f.content.includes(`Spoke with ${MARK} about the outage.`));
  assert.ok(f.content.includes(`Her ${MARK}.`));
  assert.ok(f.content.includes('Parts of this record are redacted under KRS 61.878(1)(a).'));
  assert.ok(!/whitfield|4471/i.test(f.content));
});

test('records without redactions export unchanged', () => {
  const bodyHtml = '<p>Card <strong>4471</strong> &amp; more</p>\n<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Note</p></ac:rich-text-body></ac:structured-macro>';
  // Snapshot of recordFile on main at 39ab8fb, before redaction existed.
  const SNAPSHOT = '<!doctype html>\n<html><head><meta charset="utf-8"><title>Q3 &lt;cutover&gt; notes</title></head><body>\n<p><strong>Q3 &lt;cutover&gt; notes</strong><br>Confluence page 1, version 7. Released 2026-04-15 in response to request REC-1. Images and files attached to the page are not included.</p>\n<hr>\n<p>Card <strong>4471</strong> &amp; more</p>\n<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Note</p></ac:rich-text-body></ac:structured-macro>\n</body></html>\n';
  const direct = recordFile({ requestKey: 'REC-1', title: 'Q3 <cutover> notes', pageId: '1', version: 7, exportedOn: '2026-04-15', bodyHtml });
  assert.equal(direct, SNAPSHOT);
  assert.equal(createHash('sha256').update(direct).digest('hex'), '144fb767469e2be835975c5982ee917ee02853bc50953ede72784199aa0477e3');
  // The same bytes through the path the send uses, for a released record with no redactions.
  const l = ledger();
  l.records[ari('2')].candidate = { ...l.records[ari('2')].candidate, title: 'Q3 <cutover> notes', pageId: '1' };
  const f = fileOf(l, '2', bodyHtml);
  assert.equal(f.content, SNAPSHOT);
  assert.equal(f.redacted, 0);
  assert.deepEqual(l.records[ari('2')].disclosure, { release: true });
});

test('cleanPhrases trims, collapses whitespace, drops blanks and repeats', () => {
  assert.deepEqual(cleanPhrases('  Dolores   Whitfield \n\n dolores whitfield\r\ncard 4471\n'), ['Dolores Whitfield', 'card 4471']);
  assert.deepEqual(cleanPhrases(['a  b', '', null, 'A B']), ['a b']);
  assert.deepEqual(cleanPhrases(undefined), []);
});

test('countMatches gives one count per phrase, for the panel', () => {
  assert.deepEqual(countMatches(htmlToText(BODY), [PHRASE, 'card ends 4471', 'Maple Street']), [3, 1, 0]);
  assert.equal(containsPhrase('the DOLORES\nwhitfield file', PHRASE), true);
  assert.equal(containsPhrase('the Dolores W. file', PHRASE), false);
});

test('the bracket drops the trailing period of a citation', () => {
  assert.equal(marker('KRS 61.878(1)(c)1.'), '[Redacted, KRS 61.878(1)(c)1]');
});

test('a redacted phrase never appears in the letter, the file comment, the Rovo explanation or the log page', () => {
  const l = ledger();
  const outputs = {
    letter: renderLetter(l, OPTS),
    comment: attachmentComment(l),
    rovo: explainRecord(l, 'field'),
    log: renderLogPage(l, { ...OPTS, redacted: { [ari('1')]: 4 } }),
    logNoCounts: renderLogPage(l, OPTS),
  };
  for (const [name, text] of Object.entries(outputs)) {
    assert.ok(!/whitfield/i.test(text), `${name} shows a redacted phrase`);
    assert.ok(!/card ends 4471/i.test(text), `${name} shows a redacted phrase`);
  }
  assert.match(outputs.rovo, /Release with redactions under KRS 61\.878\(1\)\(a\)/);
});

test('the log page gives the count of redacted passages and the exemption, per record', () => {
  const l = ledger();
  const h = renderLogPage(l, { ...OPTS, redacted: { [ari('1')]: 4 } });
  assert.match(h, /Release with redactions, KRS 61\.878\(1\)\(a\): Names a private citizen and part of her payment card\. Redacted passages: 4\./);
  assert.match(h, /<td>Release<\/td>/);
  assert.ok(!renderLogPage(l, OPTS).includes('Redacted passages'));
});

test('the panel never drops typed phrases: Release carries them, and the preview resolver only counts', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.ok(panel.includes('Phrases to redact, one per line'));
  assert.ok(panel.includes('Release with redactions'));
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const start = index.indexOf("resolver.define('redactionPreview'");
  assert.notEqual(start, -1);
  const body = index.slice(start, index.indexOf('\n});', start)); // the resolver alone: the send's lock is defined right after it
  assert.ok(body.includes('countMatches('));
  assert.ok(!/kv\.set|'POST'|'PUT'/.test(body), 'the preview writes nothing');
});
