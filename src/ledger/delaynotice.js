// The delay notice under KRS 61.872(5): a public reply to the requester, sent before the final response,
// when some records are not ready. Pure: the form's checks, the explanation check, the send guard and the
// notice text. The resolver in src/index.js posts the text; the letter, log page and appeal note read
// ledger.delayNotice. Nothing here is hashed: ledgerHash (state.js) covers delay, and delayNotice sits outside it.
import { dueOf, lawOf } from '../clock/law.js';
import { localDate } from './copy.js';

// The three grounds in KRS 61.872(5), in the statute's words.
export const GROUNDS = [
  { value: 'in active use', label: 'In active use' },
  { value: 'in storage', label: 'In storage' },
  { value: 'not otherwise available', label: 'Not otherwise available' },
];

export const WEAK_WARNING = 'The Attorney General has held that this is not a detailed explanation (25-ORD-169). Say what makes these records unavailable.';

// Words that do not say what makes a record unavailable: function words, the statute's own words, and the
// processing words an agency reaches for ("must be gathered, reviewed and redacted").
const STOP = new Set('a an and are as at be been being but by can could do does for from had has have if in into is it its of on or so than that the their them then there these they this those to under was were when where which while who will with would must need needs not no'.split(' '));
const GENERIC = new Set('record records document documents file files email emails data information material materials gathered gather evaluated evaluate reviewed review reviewing redacted redact redacting redaction redactions compiled compile compiling compilation processed process processing searched search searching located locate retrieved retrieve retrieval available availability otherwise storage stored active use used using ground statute krs explanation explain detailed provided providing release released before'.split(' '));

// A short explanation, or one that is mostly the statute and processing words, is weak. An empty one is not
// weak here: the form requires it on its own. Warns only (the panel shows WEAK_WARNING); never blocks.
export function isWeakExplanation(text) {
  const words = String(text || '').toLowerCase().match(/[a-z]+/g) || [];
  if (!words.length) return false;
  const content = words.filter(w => !STOP.has(w) && !GENERIC.has(w));
  return words.length < 15 || content.length < 6;
}

// The stored shape of a delay (state.js ledger.delay). ground is new; older delays have none.
export const normalizeDelay = d => ({
  explanation: String(d?.explanation ?? '').trim(),
  availableOn: d?.availableOn || null,
  ground: d?.ground || null,
});

export function delayError(delay) {
  if (!GROUNDS.some(g => g.value === delay?.ground)) return 'Choose the ground under KRS 61.872(5): in active use, in storage, or not otherwise available.';
  return null;
}

// The Delay form's save (setDelay). Once a notice or a response is out, the delay is what the requester was told.
export function setDelayFor(ledger, delay) {
  if (ledger.responded || ledger.sending) throw new Error('A response was already sent.');
  if (ledger.delayNotice) throw new Error('A delay notice was already sent, so its ground, explanation and date stay as sent.');
  if (!delay) return { ...ledger, delay: null };
  const d = normalizeDelay(delay);
  const err = delayError(d);
  if (err) throw new Error(err);
  return { ...ledger, delay: d };
}

// A delay notice that started and never finished (the 25 s limit, say). The marker goes on before the post,
// so the next press is refused until the clerk checks the request and clears it.
export function unfinishedDelayNotice(ledger) {
  if (!ledger?.sendingDelay || ledger.delayNotice) return null;
  const at = String(ledger.sendingDelay.at || '').replace('T', ' ').slice(0, 16);
  return `A delay notice started at ${at} UTC and didn't finish. Check the request's comments before sending again.`;
}

export function clearDelayNoticeSending(ledger) {
  if (!unfinishedDelayNotice(ledger)) throw new Error('There is no unfinished delay notice to clear.');
  const { sendingDelay, ...rest } = ledger;
  return rest;
}

// Why this notice can't be sent, or null. One notice per request, and only before the final response.
export function delayNoticeError(ledger, delay) {
  if (ledger.responded) return 'A response was already sent. A delay notice comes before the response.';
  if (ledger.sending) return 'A response is being sent.';
  if (ledger.delayNotice) return `A delay notice was already sent on ${localDate(ledger.delayNotice.at)}. One notice per request.`;
  const stuck = unfinishedDelayNotice(ledger);
  if (stuck) return stuck;
  if (!ledger.runs?.length) return 'Run a search before sending a delay notice.';
  const d = normalizeDelay(delay);
  const err = delayError(d);
  if (err) return err;
  if (!d.explanation) return 'A delay notice needs a detailed explanation (KRS 61.872(5)).';
  if (!d.availableOn) return 'A delay notice needs the earliest date the records will be available (KRS 61.872(5)).';
  return null;
}

// The notice as the requester reads it. ledger.delayNotice = { at, ground, explanation, availableOn, commentId }.
// Built from stored fields only, so the log page can print exactly what was posted.
export function delayNoticeText(ledger, agency) {
  const n = ledger.delayNotice;
  const due = dueOf(ledger), L = lawOf(ledger);
  return [
    agency,
    `Delay notice for open records request ${ledger.requestKey}`,
    `This notice is issued on ${localDate(n.at)}.`,
    `We received your request on ${ledger.received}${ledger.receivedAfterHours ? ', after business hours' : ''}. ${L.gives(due)}`,
    `Ground under ${L.delayCite}: the records are ${n.ground}.`,
    `Explanation: ${n.explanation}`,
    `The records will be available on ${n.availableOn}.`,
    'This notice is not our decision on your request. We will respond when the records are available.',
  ].join('\n');
}
