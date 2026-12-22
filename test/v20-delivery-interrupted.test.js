// A send that is pressed twice at once, or stops part way, through the real respond (./sendharness.js). A step can be
// cut off before or after it takes effect: killed (Forge's 25 s limit), thrown (no answer), or answered 504.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene, press, SEND } from './sendharness.js';
import { GROUNDS } from '../src/ledger/delaynotice.js';

const ledgerOf = w => w.store['ledger:REC-1'];
const letters = w => w.comments.filter(c => c.text.includes('Response to open records request')).length;

test('two clerks press Send at the same moment: one send goes out, and the other is told so', async () => {
  for (const pair of [['clerk', 'clerk2'], ['clerk', 'clerk']]) {
    const w = scene();
    const errors = (await Promise.all(pair.map(who => press('respond', SEND, who)))).map(r => r.error).filter(Boolean);
    assert.deepEqual([letters(w), w.attachments.length, w.resolved], [1, 3, 1]);
    assert.deepEqual(w.out, ['upload', 'log page', 'declaration', 'letter', 'files', 'resolve'], 'one log page too');
    assert.deepEqual(errors, ['Another press got there first, so this one sent nothing. Reload the request in a minute to see how it ended.']);
    assert.ok(ledgerOf(w).responded);
  }
});

test('two clerks send the delay notice at the same moment, or one sends it while the other presses Send: one goes out', async () => {
  const delay = { ground: GROUNDS[0].value, explanation: 'The records are in storage in another building and one person can retrieve them.', availableOn: '2027-01-08' };
  const notice = w => w.comments.filter(c => /delay/i.test(c.text) && !c.text.includes('Released records (')).length;
  const both = scene();
  const r = await Promise.all(['clerk', 'clerk2'].map(who => press('sendDelayNotice', { delay, rev: 4 }, who)));
  assert.deepEqual([notice(both), r.filter(x => x.error).length], [1, 1], r.map(x => x.error).join(' '));
  const mixed = scene();
  await Promise.all([press('sendDelayNotice', { delay, rev: 4 }), press('respond', SEND, 'clerk2')]);
  assert.equal(notice(mixed) + letters(mixed), 1);
});

test('a send that died before it marked the request never blocks the next one for good', async () => {
  const w = scene();
  w.store['sendlock:REC-1:4'] = { at: new Date(Date.now() - 120000).toISOString(), by: 'clerk2' };
  const r = await press('respond', SEND);
  assert.equal(r.error, 'An earlier press stopped before it sent anything. Press it again.');
  assert.equal((await press('respond', { ...SEND, rev: r.ledger.rev })).error, undefined);
  assert.equal(letters(w), 1);
});

// ---------- Stopped part way ----------
const CHECK = /^A send started at [\d-]+ [\d:]+ UTC and didn't finish\. /;
const FILES = 'REC-1 - Signal timing plan.html, REC-1 - Complaint from a resident.html, REC-1 - PWIT-3 Retime the corridor.txt';
const ORIGINAL = "Don't attach the original of a record released with redactions.";
const sendOnce = async w => { try { return await press('respond', { ...SEND, rev: ledgerOf(w).rev }); } catch (e) { return { thrown: e.message }; } };

test('wherever a send is cut off, pressing Send again never posts a second letter or a second set of files', async () => {
  for (const step of ['upload', 'log page', 'declaration', 'letter', 'files', 'resolve']) for (const when of ['before', 'after']) for (const how of ['kill', 'throw', 504]) {
    const w = scene({ fault: { step, when, how } }), at = `${step}, ${when}, ${how}`;
    const first = await sendOnce(w), stored = ledgerOf(w);
    assert.equal(first.thrown, undefined, `${at}: the clerk gets a sentence, not a raw error`);
    assert.ok(!(stored.sending && stored.responded), at);
    const left = await sendOnce(w);
    assert.ok(letters(w) <= 1 && w.attachments.length <= 3, `${at}: ${letters(w)} letters, ${w.attachments.length} files`);
    if (letters(w) && !stored.responded && !ledgerOf(w).responded) {
      assert.match(left.error, CHECK, `${at}: refused until the clerk has checked`);
      if (how !== 'kill') assert.equal(first.error, left.error, `${at}: and told so on the first press`);
    }
  }
});

test('a letter Jira answered 504 or not at all for may be out, so the next press is refused and says to check the comments', async () => {
  for (const when of ['before', 'after']) for (const how of [504, 'throw']) {
    const w = scene({ fault: { step: 'letter', when, how } });
    const r = await press('respond', SEND);
    assert.match(r.error, CHECK);
    assert.match(r.error, /Check the request's comments and attachments before sending again\.$/);
    assert.ok(ledgerOf(w).sending && r.unfinished, 'the panel shows the unfinished send and its Clear button');
    // The clerk looks, finds no letter, clears it and sends: exactly one goes out.
    if (when === 'before') {
      const cleared = await press('clearSending', { rev: ledgerOf(w).rev });
      assert.equal((await press('respond', { ...SEND, rev: cleared.ledger.rev })).error, undefined);
      assert.equal(letters(w), 1);
    }
  }
});

test('a letter Jira refused outright was not posted, and Send can be pressed again', async () => {
  const w = scene({ fault: { step: 'letter', when: 'before', how: 400 } });
  assert.match((await press('respond', SEND)).error, /^The letter was not posted \(400\)\./);
  assert.equal((await sendOnce(w)).error, undefined);
  assert.equal(letters(w), 1);
});

test('stopped after the letter: the clerk is told the letter is out and which files to look for', async () => {
  for (const when of ['before', 'after']) {
    const w = scene({ fault: { step: 'files', when, how: 'kill' } });
    assert.ok((await press('respond', SEND)).killed);
    const { error } = await sendOnce(w);
    assert.match(error, CHECK);
    assert.ok(error.endsWith(`The letter was posted, so don't send again. Check that these files are on the request: ${FILES}. ${ORIGINAL}`), error);
  }
});

test('stopped after the files: the clerk is told only Resolve is left', async () => {
  for (const when of ['before', 'after']) {
    const w = scene({ fault: { step: 'resolve', when, how: 'kill' } });
    assert.ok((await press('respond', SEND)).killed);
    assert.ok((await sendOnce(w)).error.endsWith("The letter and its files were posted, so don't send again. If the request is still open, resolve it in Jira."));
  }
});

test('files Jira did not confirm may be on the request, so the send is recorded and the clerk is told to look first', async () => {
  for (const when of ['before', 'after']) for (const how of [504, 'throw']) {
    const w = scene({ fault: { step: 'files', when, how } });
    const { ledger, error } = await press('respond', SEND);
    assert.equal(error, undefined);
    assert.equal(ledger.responded.resolved, false);
    assert.equal(ledger.responded.resolveNote, `The letter was posted, but Jira didn't confirm its files (${how === 504 ? 504 : 'no answer'}). Not resolved. Check that these files are on the request: ${FILES}. Attach any that are missing, then press Resolve request. ${ORIGINAL}`);
    assert.equal(w.resolved, 0);
  }
  const refused = scene({ fault: { step: 'files', when: 'before', how: 400 } });
  await press('respond', SEND);
  assert.match(ledgerOf(refused).responded.resolveNote, /^The letter was posted but the files were not attached \(400\)\..*Don't attach the original of a record released with redactions\.$/);
});

test('a delay notice Jira answered 504 or not at all for is not sent twice', async () => {
  const delay = { ground: GROUNDS[0].value, explanation: 'The records are in storage in another building and one person can retrieve them.', availableOn: '2027-01-08' };
  for (const how of [504, 'throw']) {
    const w = scene({ fault: { step: 'letter', when: 'after', how } });
    const r = await press('sendDelayNotice', { delay, rev: 4 }).catch(e => ({ thrown: e.message }));
    assert.match(r.error ?? r.thrown, /^A delay notice started at .* Check the request's comments before sending again\.$/);
    await press('sendDelayNotice', { delay, rev: ledgerOf(w).rev }).catch(() => {});
    assert.equal(w.comments.length, 1);
  }
});
