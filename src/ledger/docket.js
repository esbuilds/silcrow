// Records docket: every open records request in the service project by statutory due date. Pure; the
// docket resolver in src/index.js runs the two JQL searches and reads the ledgers through docketLedgers below.
//   withDue:    issues whose responsive property has a due date (JQL responsiveDue is not EMPTY), open or done
//   notStarted: open issues with no indexed due date. A ledger saved moments ago may not be indexed yet,
//               so these are checked against ledgers too.
//   ledgers:    key -> stored ledger, when there is one
import { dueDate, daysLeft as left, jurisdiction, ruleOn, DEFAULT_JURISDICTION } from '../clock/engine.js';
import { jurisdictionOf, dueOf, daysLeftOf } from '../clock/law.js';
import { localDate } from './copy.js';

export const ANSWERED_DAYS = 30;

const daysBefore = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };
const done = i => i.fields?.status?.statusCategory?.key === 'done';
const undecided = l => Object.values(l.records).filter(r => !r.relevance || (r.relevance.responsive && !r.disclosure)).length;
// A response that promised records later (KRS 61.872(5)) owes them until the clerk marks them delivered.
const owedLater = l => !!(l.delay?.availableOn && !l.delivered);

// The docket's reads (KVS reads are billed by size, and a worked ledger is tens of KB). An answered request with
// nothing owed never changes on the docket again, so the few fields the on-time count reads are kept for all of
// them under one small key, and their ledgers are not read on later opens. Any other request's ledger is read as
// before. The key is filled here, the first time a settled ledger is read; saveScope (src/index.js) deletes it when
// the received date of an answered request is changed, and the next open builds it again.
// Kept simple: one key for every answered request, about 80 bytes each; split by year past a few thousand.
// Named 2 since Dec 17: entries under docket:sent had no jurisdiction and no clock events, so they counted every request by Kentucky's plain clock.
export const DOCKET_SENT = 'docket:sent2';
export const settled = l => !!l?.responded?.at && !owedLater(l);
const sentEntry = l => ({ received: l.received, ...(l.receivedAfterHours ? { receivedAfterHours: true } : {}), ...(l.jurisdiction ? { jurisdiction: l.jurisdiction } : {}), ...(l.clockEvents?.length ? { clockEvents: l.clockEvents } : {}), responded: { at: l.responded.at } });
export async function docketLedgers(keys, kv, ledgerKey) {
  const sent = (await kv.get(DOCKET_SENT)) || {};
  const read = await Promise.all([...new Set(keys)].map(async k => [k, sent[k] || await kv.get(ledgerKey(k))]));
  const fresh = read.filter(([k, l]) => !sent[k] && settled(l));
  // A failed write only means the same ledgers are read again next time.
  if (fresh.length) await kv.set(DOCKET_SENT, { ...sent, ...Object.fromEntries(fresh.map(([k, l]) => [k, sentEntry(l)])) }).catch(() => {});
  return Object.fromEntries(read.filter(([, l]) => l));
}

// Marks the delayed records delivered. Stored outside ledgerHash (state.js), so Check the record still matches.
export function markDelivered(ledger, by, at) {
  if (!ledger.responded) throw new Error('Send the response first.');
  if (!ledger.delay?.availableOn) throw new Error('This response has no delayed records to mark delivered.');
  if (ledger.delivered) throw new Error('The delayed records are already marked delivered.');
  return { ...ledger, delivered: { at, by } };
}

// A delay notice sent before the final response (src/ledger/delaynotice.js) is tracked against the same promised
// date. It is late when it went out after the five-business-day date; that is still shown against the promise.
const noticeOwed = l => !!(!l.responded && l.delayNotice && l.delay?.availableOn);

// A request's dates are the ones its panel shows (dueOf: its own jurisdiction, with the clerk's closures, pauses and
// extension notice); a ticket with no ledger is estimated under the site's.
function promisedRow(i, l, today) {
  const promised = l.delay.availableOn, j = jurisdictionOf(l);
  const daysLeft = left(j, today, promised);
  const missed = daysLeft < 0;
  const delayed = l.responded
    ? { answered: localDate(l.responded.at), promised, missed }
    : { noticed: localDate(l.delayNotice.at), due: dueOf(l), promised, missed, late: !!dueOf(l) && localDate(l.delayNotice.at) > dueOf(l) };
  return {
    key: i.key, summary: i.fields.summary, received: l.received, due: promised, daysLeft,
    state: daysLeft < 0 ? 'promise-missed' : daysLeft <= 1 ? 'promise-soon' : 'promised',
    estimate: false, searched: !!l.runs?.length, undecided: null, delayed,
  };
}

export function docketRows({ withDue, notStarted, ledgers, today, site = jurisdiction(DEFAULT_JURISDICTION) }) {
  const issues = [...new Map([...withDue, ...notStarted].map(i => [i.key, i])).values()];
  const rows = [];
  let total = 0, onTime = 0;
  for (const i of issues) {
    const l = ledgers[i.key];
    if (l?.responded) {
      // Only requests answered through Silcrow count, and only the last 30 days.
      const sent = localDate(l.responded.at);
      if (sent >= daysBefore(today, ANSWERED_DAYS) && dueOf(l)) { total++; if (sent <= dueOf(l)) onTime++; }
      // The promised date stays on the docket, answered or not, until the delayed records are delivered.
      if (owedLater(l)) rows.push(promisedRow(i, l, today));
      continue;
    }
    // A delay notice went out but no response yet: the statutory clock does not show it as overdue.
    if (l && noticeOwed(l) && !done(i)) { rows.push(promisedRow(i, l, today)); continue; }
    if (done(i)) continue;
    // No ledger: the ticket date stands in for the received date, and the row says it is an estimate.
    const received = l ? l.received : localDate(i.fields.created);
    const j = ruleOn(site, received);
    const due = l ? dueOf(l) : dueDate(j, received);
    const daysLeft = l ? daysLeftOf(l, today) : left(j, today, due);
    rows.push({
      key: i.key, summary: i.fields.summary, received, due, daysLeft,
      state: due == null ? 'no-clock' : daysLeft < 0 ? 'overdue' : daysLeft <= 1 ? 'due-soon' : 'on-track',
      estimate: !l, searched: !!l?.runs?.length, undecided: l ? undecided(l) : null,
    });
  }
  rows.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.key.localeCompare(b.key, undefined, { numeric: true }));
  return { rows, answered: { days: ANSWERED_DAYS, total, onTime } };
}
