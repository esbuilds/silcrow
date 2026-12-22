// One row of the public log of answered requests. Pure. Built by whitelist, eight fields (nine for a request outside
// Kentucky, which adds the id of the law its due date counts under) and nothing else: no requester name, request text, record titles, custodians, reasons, explanations, redaction
// phrases or collection notes. Everything here is already in the letter the requester received.
import { dueOf, jurisdictionOf, isKentucky } from '../clock/law.js';
import { exemptionById } from './exemptions.js';
import { ledgerHash } from './state.js';
import { localDate } from './copy.js';
import { answerCounts } from './requester.js';

// delayed: a delay notice went out before the answer (ledger.delayNotice, which ledgerHash does not cover).
export const PUBLIC_FIELDS = ['key', 'received', 'due', 'answered', 'delayed', 'counts', 'exemptions', 'hash'];
// Storage keys. Never built from an accountId: anonymous visitors read them.
export const PUBLIC_ON = 'publiclog:on';
export const PUBLIC_ROWS = 'publiclog:rows';
// The open exhibit (src/ledger/exhibit.js): one seeded sample request, latest only.
export const PUBLIC_EXHIBIT = 'publiclog:exhibit';
// Kept simple: one key holding a list, newest first. A row is about 250 bytes, so 500 rows stay far under the
// KVS value limit. Past that, store one key per request and read them with a KVS query.
export const PUBLIC_CAP = 500;


// ledger: a ledger with `responded` set. Returns null for one that was never sent.
export function publicRow(ledger) {
  if (!ledger?.responded) return null;
  const cited = Object.values(ledger.records)
    .filter(r => r.relevance?.responsive === true && r.disclosure?.exemptionId)
    .map(r => exemptionById(r.disclosure.exemptionId)?.citation)
    .filter(Boolean);
  return {
    key: ledger.requestKey,
    received: ledger.received,
    due: dueOf(ledger),
    answered: localDate(ledger.responded.at),
    delayed: !!ledger.delayNotice,
    counts: answerCounts(ledger),
    exemptions: [...new Set(cited)].sort(),
    hash: (ledger.responded.ledgerHash || ledgerHash(ledger)).slice(0, 16),
    ...(isKentucky(jurisdictionOf(ledger)) ? {} : { jurisdiction: jurisdictionOf(ledger).id }),
  };
}

// Newest first; a request sent again replaces its old row.
export const addRow = (rows, row) => [row, ...(rows || []).filter(r => r.key !== row.key)].slice(0, PUBLIC_CAP);

// The scorecard line above the table. Each figure counts rows the table shows: answered on or before the due
// date (both are columns), delay notice sent (its own column), and withheld in full (withheld records and none
// released or redacted). Null with no rows. A row stored before the delayed field existed gives no answer for
// that figure, so the delay clause is left out when any row lacks the field.
export function scorecard(rows) {
  if (!rows?.length) return null;
  const onTime = rows.filter(r => r.due && r.answered <= r.due).length;
  const delayKnown = rows.every(r => typeof r.delayed === 'boolean');
  const delayNotices = rows.filter(r => r.delayed === true).length;
  const withheldInFull = rows.filter(r => r.counts.withheld > 0 && r.counts.released === 0 && r.counts.redacted === 0).length;
  const parts = [`Answered by the due date: ${onTime} of ${rows.length}.`];
  if (delayKnown) parts.push(`Delay notices sent: ${delayNotices}.`);
  parts.push(`Requests denied in full: ${withheldInFull}.`);
  return { answered: rows.length, onTime, delayKnown, delayNotices, withheldInFull, text: parts.join(' ') };
}
