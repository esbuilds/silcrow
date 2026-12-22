// Ruth's side of the clock: what the requester sees on her request in the customer portal. Pure.
// Built by whitelist, these fields and nothing else (jurisdiction is the id of the law the clock counts under). Nothing the clerk wrote ever leaves here: no
// record titles, paths, custodians, reasons, exemption explanations, redaction phrases, proposals,
// suggestions, delay text or collection notes. Counts and the hash prefix are already in her letter.
import { dueDate, daysLeft, jurisdiction, ruleOn, DEFAULT_JURISDICTION } from '../clock/engine.js';
import { jurisdictionOf, dueOf } from '../clock/law.js';
import { ledgerHash } from './state.js';
import { localDate } from './copy.js';

export const REQUESTER_FIELDS = ['received', 'due', 'dueIfAfterHours', 'status', 'counts', 'hash', 'notice', 'jurisdiction'];

// The delay notice as the requester was told it: the day it went out and the promised date. Nothing else
// from the notice (ground, explanation) and nothing from the delay that was never sent to her.
const noticeLine = ledger => (ledger.delayNotice && ledger.delay?.availableOn)
  ? { on: localDate(ledger.delayNotice.at), promised: ledger.delay.availableOn } : null;

// Overdue starts on the first business day after the deadline. A weekend or holiday right after it is not
// overdue yet. businessDaysLeft is negative when today is past `by`, and counts business days after `by`.
const overdueOn = (j, today, by) => !!by && today > by && daysLeft(j, today, by) < 0;

// request: GET /rest/servicedeskapi/request/{key} as the customer ({ ok, json }); if Jira won't show
// her the request, she gets nothing. ledger: the stored ledger for that key, or null. known: the request
// is in the service project the setup page built or picked; a request elsewhere with no ledger is not a
// records request as far as Silcrow knows, so the panel stays empty there. nowIso: the current time;
// without it no request reads as overdue. site: the setup page's jurisdiction, for the clock before the clerk logs the
// request; like the intake form it doesn't know the agency's hours, so it gives the after-hours date too when that differs.
export function requesterView(request, ledger, known = true, nowIso = null, site = jurisdiction(DEFAULT_JURISDICTION)) {
  if (!request?.ok || !request.json?.issueKey) return {};
  if (ledger && ledger.requestKey !== request.json.issueKey) return {};
  if (!ledger && !known) return {};
  if (!ledger) {
    const created = request.json.createdDate?.epochMillis;
    const received = created ? localDate(new Date(created).toISOString()) : null;
    const j = received ? ruleOn(site, received) : site;
    const due = received ? dueDate(j, received) : null, late = received ? dueDate(j, received, true) : null;
    return { received, due, dueIfAfterHours: late && late !== due ? late : null, status: { state: 'not-started', on: null }, counts: null, hash: null, notice: null, jurisdiction: site.id };
  }
  const j = jurisdictionOf(ledger), received = ledger.received, due = dueOf(ledger), jid = j.id;
  const notice = noticeLine(ledger);
  if (!ledger.responded) {
    // Once a delay notice went out, the promised date is the one the requester is holding the agency to.
    const by = notice ? notice.promised : due;
    if (nowIso && overdueOn(j, localDate(nowIso), by)) return { received, due, dueIfAfterHours: null, notice, status: { state: 'overdue', on: null, by }, counts: null, hash: null, jurisdiction: jid };
    return { received, due, dueIfAfterHours: null, notice, status: { state: 'in-progress', on: null }, counts: null, hash: null, jurisdiction: jid };
  }
  return {
    received, due, dueIfAfterHours: null, notice, jurisdiction: jid,
    status: { state: 'answered', on: localDate(ledger.responded.at) },
    counts: answerCounts(ledger),
    // The hash the letter carried (card 3 stores it at send); older sends fall back to the ledger now.
    hash: (ledger.responded.ledgerHash || ledgerHash(ledger)).slice(0, 16),
  };
}

// Released, released with redactions and withheld, over responsive records with a decision. Shared
// with the public log row (src/ledger/publiclog.js) so the two views count the same way.
export function answerCounts(ledger) {
  const decided = Object.values(ledger.records).filter(r => r.relevance?.responsive === true && r.disclosure);
  const redacted = decided.filter(r => r.disclosure.release && r.disclosure.redactions?.length).length;
  return { released: decided.filter(r => r.disclosure.release).length - redacted, redacted, withheld: decided.filter(r => !r.disclosure.release).length };
}

// The clock at intake, shown on the portal's request form before anything is filed. The app doesn't know
// the agency's business hours, so when an after-hours arrival would move the date, both dates are shown.
// j: the site's jurisdiction (the setup page's setting); Kentucky when unset.
export function intakeDue(nowIso, j = jurisdiction(DEFAULT_JURISDICTION)) {
  const today = localDate(nowIso);
  const due = dueDate(j, today), late = dueDate(j, today, true);
  return { today, due, dueIfAfterHours: late === due ? null : late };
}
