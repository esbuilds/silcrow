// A phrase redacted in one record, anywhere else in the same response (src/ledger/phrases.js), through the real respond.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { scene, press, SEND, PHONE, ari } from './sendharness.js';
import { readable, titleHidden, EXEMPT_TITLE } from '../src/ledger/phrases.js';
import { htmlToText } from '../src/ledger/redact.js';
import { ledgerHash } from '../src/ledger/state.js';

const ledgerOf = w => w.store['ledger:REC-1'];
const everything = w => [...w.comments.map(c => c.text), ...w.attachments.flatMap(a => [a.name, a.bytes.toString('utf8')]),
  ...Object.values(w.pages).filter(p => p.made).flatMap(p => [p.title, p.versions[0].body, htmlToText(p.versions[0].body)]), JSON.stringify(w.store['publiclog:exhibit']), JSON.stringify(w.store['publiclog:rows'])];
const digits = s => s.replace(/\D/g, '');

test('readable: spacing, dashes and brackets in a phone number, and letter case, and nothing looser', () => {
  for (const same of ['(502) 555-0147', '502-555-0147', '502 555 0147', '5025550147', 'call (502)555–0147.']) assert.ok(readable(same, PHONE), same);
  for (const other of ['502-555-01475', '1502-555-0148', '555-0147', '502.555.0147', '502-555 and 0147']) assert.ok(!readable(other, PHONE), other);
  assert.ok(!readable('', 'Jane Doe') && !readable('', PHONE) && !readable(null, PHONE));
  assert.ok(readable('JANE  DOE called', 'Jane Doe') && !readable('Jane Smith', 'Jane Doe'));
});

// ---------- B: a withheld record whose title holds the phrase ----------
test('a withheld record whose title holds a redacted phrase is named nowhere the response is written, and the fingerprint is the real one', async () => {
  for (const id of ['3', '4']) { // 3 is withheld, 4 is marked not responsive: both are listed on the log page and the exhibit
    const w = scene(), c = ledgerOf(w).records[ari(id)].candidate;
    c.title = 'Call back 502-555-0147';
    c.webUrl = `https://x.atlassian.net/wiki/spaces/PW/pages/${id}/Call+back+502-555-0147`;
    const r = await press('respond', SEND);
    assert.equal(r.error, undefined);
    for (const text of everything(w)) assert.ok(!digits(text).includes('5025550147'), text.slice(0, 200));
    const letter = w.comments[0].text, pages = Object.values(w.pages).filter(p => p.made);
    if (id === '3') {
      assert.ok(letter.includes(`${EXEMPT_TITLE}. Withheld under KRS 61.878(1)(i)`));
      for (const p of pages) assert.ok(p.versions[0].body.includes(EXEMPT_TITLE), p.made);
    }
    assert.ok(JSON.stringify(w.store['publiclog:exhibit']).includes(EXEMPT_TITLE));
    const hash = ledgerOf(w).responded.ledgerHash;
    assert.equal(ledgerHash(ledgerOf(w)), hash);
    assert.ok(letter.endsWith(`Search record ${hash}`) && pages.every(p => p.versions[0].body.includes(hash)), 'every page prints the stored hash');
    assert.equal(c.title, 'Call back 502-555-0147', 'the clerk still sees the title');
  }
});

test('following the advice: a title that holds the phrase can be withheld with the phrase listed, and the title stays out', async () => {
  const w = scene(), why = { exemptionId: '61.878(1)(a)', explanation: 'A private person.' };
  ledgerOf(w).records[ari('1')].candidate.title = 'Complaint from Jane Doe';
  let r = await press('decide', { pageAri: ari('1'), disclosure: { release: true, redactions: ['Jane Doe'], ...why }, rev: 4 });
  assert.match(r.error, /Withhold the record and leave its title out instead\.$/);
  r = await press('decide', { pageAri: ari('1'), disclosure: { release: false, redactions: ['Jane Doe', 'Phase 2'], ...why }, rev: r.ledger.rev });
  assert.match(r.error, /Phrases to redact apply only to a released record/, 'a phrase that is not in the title has no use here');
  r = await press('decide', { pageAri: ari('1'), disclosure: { release: false, redactions: ['Jane Doe'], ...why }, rev: r.ledger.rev });
  assert.deepEqual(r.ledger.records[ari('1')].disclosure, { release: false, ...why, titlePhrases: ['Jane Doe'] });
  // The record's row says so, by the same rule the letter uses, so it can't be taken for an ordinary withhold (record 3).
  const out = titleHidden(r.ledger);
  assert.deepEqual([out(r.ledger.records[ari('1')]), out(r.ledger.records[ari('3')]), out(r.ledger.records[ari('2')])], [true, false, false]);
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /`Withhold under \$\{citeOf\(disc\.exemptionId\)\}\$\{titleOut \? ', title left out of the letter' : ''\}`/);
  assert.match(panel, /<RecordRow key=\{ari\} titleOut=\{titleOut\(rec\)\}/);
  assert.equal((await press('respond', { ...SEND, rev: r.ledger.rev })).error, undefined);
  for (const text of everything(w)) assert.ok(!readable(text, 'Jane Doe'), text.slice(0, 200));
  assert.ok(w.comments[0].text.includes(`${EXEMPT_TITLE}. Withheld under KRS 61.878(1)(a)`));
  assert.ok(!w.store['decided:index']?.['1'], 'and no later request is offered a decision that would print it');
});

test('a withheld title with no redacted phrase in it is printed as before', async () => {
  const w = scene();
  await press('respond', SEND);
  assert.ok(w.comments[0].text.includes('Settlement draft. Withheld under') && !everything(w).join().includes(EXEMPT_TITLE));
});

// ---------- A: the phrase anywhere else that goes out ----------
const STOP = /^Something you redacted in this response can still be read in (.+)\. Nothing was sent\. Redact it there, withhold that record or change the wording, or confirm below that you checked\.$/;
const CHECK = 'confirmPhrases';
const sendNow = (w, who) => press('respond', { ...SEND, rev: ledgerOf(w).rev }, who);
const CASES = {
  'another released page': [w => { w.pages[1].versions[0].body += '<p>Call <b>502</b>-555-0147.</p>'; }, 'the file for "Signal timing plan"'],
  'a link behind the text': [w => { w.pages[1].versions[0].body += '<p><a href="tel:5025550147">Call her</a></p>'; }, 'the file for "Signal timing plan"'],
  'a released work item': [w => { w.workItems['PWIT-3'].comments[0].body.content[0].content[0].text = 'Rang 502 555 0147.'; }, 'the file for "PWIT-3: Retime the corridor"'],
  'the same record, written another way': [w => { w.pages[2].versions[0].body += '<p>Or 502-555-0147.</p>'; }, 'the file for "Complaint from a resident"'],
  'a released title': [w => { ledgerOf(w).records[ari('1')].candidate.title = 'Call 502-555-0147 back'; }, 'the title of "Call [redacted] back"'],
  'the reason for another record': [w => { ledgerOf(w).records[ari('3')].disclosure.explanation = 'A draft about (502) 555-0147.'; }, 'the explanation for "Settlement draft"'],
  'the rest of the letter': [w => { ledgerOf(w).delay = { explanation: 'We are waiting for 502-555-0147 to answer.', availableOn: '2027-01-08', ground: 'in storage' }; }, 'the letter, outside the list of records'],
};

test('a phrase redacted in one record stops the send wherever else it would go out, by place and never by the phrase', async () => {
  for (const [what, [change, place]] of Object.entries(CASES)) {
    const w = scene();
    change(w);
    const r = await sendNow(w);
    assert.equal(r.error?.match(STOP)?.[1].split('; ')[0], place, `${what}: ${r.error}`);
    assert.ok(!digits(r.error).includes('5025550147'), what);
    assert.deepEqual([w.out, w.comments, ledgerOf(w).sending], [[], [], undefined], `${what}: nothing left the app`);
    assert.ok(r.ledger.phraseStop.places.length, 'the panel has the list to show');
    assert.deepEqual([r.snapshot.next.state, r.snapshot.next.line], ['stopped', 'Send stopped'], what);
  }
});

test('the clerk can confirm exactly the places listed, only after the stop; who and when are kept outside the hash', async () => {
  const w = scene();
  CASES['another released page'][0](w);
  assert.match((await press(CHECK, { rev: 4 })).error, /nothing to confirm/);
  const stopped = await sendNow(w), hash = stopped.hash;
  const r = await press(CHECK, { rev: stopped.ledger.rev }, 'clerk2');
  assert.equal(r.error, undefined);
  assert.equal(r.hash, hash);
  assert.equal(r.snapshot.next.state, 'declaration', 'confirmed, so nothing is stopped');
  assert.deepEqual([r.ledger.phraseOk.by, r.ledger.phraseOk.places.length, r.ledger.phraseStop], ['clerk2', 1, undefined]);
  assert.ok(Date.parse(r.ledger.phraseOk.at));
  assert.ok(!digits(JSON.stringify(r.ledger.phraseOk.places)).includes('5025550147'), 'the note does not repeat the phrase');
  assert.equal((await sendNow(w)).error, undefined);
  assert.equal(ledgerOf(w).phraseOk.by, 'clerk2', 'and it stays with the sent record');
});

test('anything new after that stops the send again: another place, another phrase, or the same record decided again', async () => {
  const confirmed = async () => { const w = scene(); CASES['another released page'][0](w); const r = await sendNow(w); await press(CHECK, { rev: r.ledger.rev }); return w; };
  const place = await confirmed();
  ledgerOf(place).records[ari('3')].disclosure.explanation = 'A draft about (502) 555-0147.';
  assert.match((await sendNow(place)).error, /the explanation for "Settlement draft"/);
  const phrase = await confirmed();
  phrase.pages[1].versions[0].body += '<p>Jane Doe.</p>'; phrase.pages[2].versions[0].body += '<p>Jane Doe.</p>';
  ledgerOf(phrase).records[ari('2')].disclosure.redactions.push('Jane Doe');
  assert.match((await sendNow(phrase)).error, STOP);
  const again = await confirmed();
  await press('decide', { pageAri: ari('1'), disclosure: { release: true }, rev: ledgerOf(again).rev });
  assert.match((await sendNow(again)).error, STOP);
});

test('a new decision takes the old list off the screen, and confirming a list from an older view is refused', async () => {
  const w = scene();
  CASES['another released page'][0](w);
  const r = await sendNow(w);
  const d = await press('decide', { pageAri: ari('1'), disclosure: { release: true }, rev: r.ledger.rev });
  assert.equal(d.ledger.phraseStop, undefined);
  assert.ok((await press(CHECK, { rev: r.ledger.rev })).error);
  assert.equal(ledgerOf(w).phraseOk, undefined);
});

test('the panel shows the places once each, and one button that confirms them; nothing without a stop', () => {
  const require = createRequire(import.meta.url), React = require('react'), { create, act } = require('react-test-renderer');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { code } = require('@babel/core').transformSync(readFileSync(new URL('../src/frontend/phrasestop.jsx', import.meta.url), 'utf8'),
    { babelrc: false, configFile: false, filename: 'phrasestop.jsx', presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]], plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] });
  const mod = { exports: {} }, kit = new Proxy({}, { get: (_, n) => (n === '__esModule' ? true : n) });
  new Function('require', 'module', 'exports', code)(p => ({ react: React, '@forge/react': kit })[p], mod, mod.exports);
  const draw = props => { let t; act(() => { t = create(React.createElement(mod.exports.PhraseStop, props)); }); return t; };
  let pressed = 0;
  const name = 'the file for "Signal timing plan"', t = draw({ stop: { places: [{ key: 'a', name }, { key: 'b', name }] }, onConfirm: () => pressed++ });
  assert.equal(t.root.findAllByType('Text').filter(x => x.props.children === name).length, 1);
  // Short enough for a 280 px panel (a button doesn't wrap), and it doesn't promise a send.
  const label = t.root.findByType('Button').props.children;
  assert.ok(label.length <= 16 && !/send|go out/i.test(label), label);
  assert.ok(t.root.findAllByType('Text').some(x => String(x.props.children).includes(`press ${label}`) && /doesn't send anything/.test(x.props.children)), 'the text above says what it does');
  act(() => t.root.findByType('Button').props.onClick());
  assert.equal(pressed, 1);
  for (const stop of [undefined, null, { places: [] }]) assert.equal(draw({ stop }).toJSON(), null);
  assert.match(readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8'), /<PhraseStop stop=\{v\.ledger\.phraseStop\}/);
});
