// Days the clerk adds to a request's clock (EXTRACTION #5, #7, #8), kept apart from the law's own holidays:
//   agency-closure       the agency's offices closed (a flood, a storm): 25-ORD-115 moved a Kentucky deadline for one
//   emergency-closure    a declared emergency closed them
//   toll-information     federal FOIA: the one pause while the agency waits for information it asked for (552(a)(6)(A)(ii)(I))
//   toll-fees            federal FOIA: a pause while fees are clarified (552(a)(6)(A)(ii)(II))
//   unusual-circumstances federal FOIA: written notice extending the clock by its extension (552(a)(6)(B)(i))
// Stored on ledger.clockEvents, outside ledgerHash (state.js): { kind, from, to, note }. Each closure or toll day is
// skipped by the count and named in the trace. Every one makes the date later, so each needs the clerk's note. Pure.
import { jurisdictionOf, CLOCK_EVENT_KINDS } from '../clock/law.js';
export { CLOCK_EVENT_KINDS };

const TOLLS = ['toll-information', 'toll-fees'];
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Which kinds this request's law allows: closures everywhere; tolls and the extension where the law has them.
export function kindsFor(ledger) {
  const j = jurisdictionOf(ledger);
  return Object.keys(CLOCK_EVENT_KINDS).filter(k => !TOLLS.includes(k) && k !== 'unusual-circumstances' ? true
    : TOLLS.includes(k) ? (j.tolls || []).includes(k.slice(5)) : !!j.extension?.count);
}

export function clockEventError(ledger, ev) {
  if (ledger.responded) return 'The response was sent, so the clock is sealed.';
  if (!kindsFor(ledger).includes(ev?.kind)) return 'Pick what happened from the list.';
  if (!isDate(ev.from)) return 'Give the first day.';
  if (ev.to != null && (!isDate(ev.to) || ev.to < ev.from)) return 'The last day is on or after the first.';
  if (ev.from < ledger.received) return 'The day is before the request was received.';
  if (!String(ev.note || '').trim()) return 'Say what happened, in a few words. It shows with the date.';
  if (ev.kind === 'toll-information' && (ledger.clockEvents || []).some(e => e.kind === 'toll-information')) return 'The law allows one pause to ask the requester for information.';
  if (ev.kind === 'unusual-circumstances' && (ledger.clockEvents || []).some(e => e.kind === 'unusual-circumstances')) return 'The extension is already recorded.';
  return null;
}
export function addClockEvent(ledger, ev) {
  const e = clockEventError(ledger, ev);
  if (e) throw new Error(e);
  const clean = { kind: ev.kind, from: ev.from, to: ev.kind === 'unusual-circumstances' ? null : (ev.to || ev.from), note: String(ev.note).trim() };
  return { ...ledger, clockEvents: [...(ledger.clockEvents || []), clean] };
}
export function removeClockEvent(ledger, index) {
  if (ledger.responded) throw new Error('The response was sent, so the clock is sealed.');
  return { ...ledger, clockEvents: (ledger.clockEvents || []).filter((_, i) => i !== index) };
}
