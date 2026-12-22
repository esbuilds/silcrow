// The words each screen, letter and notice uses for the request's law, by jurisdiction. Kentucky's lines are the
// ones the app has always printed, word for word (test/law.test.js holds them), so the judge path, the seeded demo
// and the second demo site exhibit read exactly as before. Every other jurisdiction is built from its file's verified fields;
// a jurisdiction without a built clock says so and shows no date. Pure.
import { jurisdiction, ruleOn, DEFAULT_JURISDICTION, dueDate, daysLeft, extendedDue, dueTrace, isBuilt, counts, NOT_BUILT, clockLength } from './engine.js';

// A request keeps the jurisdiction it was opened under (ledger.jurisdiction, absent for Kentucky), so changing the
// site setting never moves the clock on an open request. Where the law changed on a date, the received date picks the rule.
export const jurisdictionOf = ledger => ruleOn(jurisdiction(ledger?.jurisdiction || DEFAULT_JURISDICTION), ledger?.received);
// The clerk's clock events (src/ledger/clockevents.js): closures and tolls are skipped days, kept apart from the
// law's holidays; an unusual-circumstances notice moves the date by the law's extension.
export const CLOCK_EVENT_KINDS = {
  'agency-closure': 'Office closed',
  'emergency-closure': 'Emergency closure',
  'toll-information': 'Paused: waiting for information asked of the requester',
  'toll-fees': 'Paused: clarifying fees with the requester',
  'unusual-circumstances': 'Unusual circumstances notice sent',
};
const plusDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export function closedDays(ledger) {
  const out = [];
  for (const e of ledger?.clockEvents || []) if (e.kind !== 'unusual-circumstances') for (let d = e.from; d <= e.to; d = plusDays(d, 1)) out.push({ date: d, why: `${CLOCK_EVENT_KINDS[e.kind]}: ${e.note}` });
  return out;
}
export const extended = ledger => (ledger?.clockEvents || []).some(e => e.kind === 'unusual-circumstances');
const closedOf = ledger => closedDays(ledger).map(c => c.date);
export const dueOf = ledger => (extended(ledger) ? extendedDue : dueDate)(jurisdictionOf(ledger), ledger.received, ledger.receivedAfterHours, closedOf(ledger));
export const daysLeftOf = (ledger, today) => daysLeft(jurisdictionOf(ledger), today, dueOf(ledger), closedOf(ledger));
// The trace for the panel and get-request-clock: the statute's count day by day, then the extension if one applies.
export function traceOf(ledger) {
  const j = jurisdictionOf(ledger), closed = closedDays(ledger);
  const t = dueTrace(j, ledger.received, ledger.receivedAfterHours, closed.map(c => c.date));
  if (!t) return null;
  const named = Object.fromEntries(closed.map(c => [c.date, c.why]));
  t.skipped = t.skipped.map(s => (s.why === 'office closed' && named[s.date] ? { ...s, why: named[s.date] } : s));
  if (extended(ledger)) t.extendedTo = dueOf(ledger);
  return t;
}
export const isKentucky = j => j?.id === 'ky';
// The site's jurisdiction (the setup page's select), read by the intake clock, the public log and new requests.
export const SITE_JURISDICTION_KEY = 'settings:jurisdiction';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const DOES = { 'decide-and-notify': 'to decide whether to comply', produce: 'to produce the records', acknowledge: 'to acknowledge the request' };

const KY = {
  clockCite: 'KRS 61.880(1)',
  length: 'five business days',
  gives: due => `KRS 61.880(1) gives the agency five business days, ending ${due}, to decide whether to comply.`,
  panelLine: (received, after) => `Five business days after receipt on ${received}${after ? ' after business hours' : ''}, under KRS 61.880(1). A request that arrives after hours, on a weekend or on a day state offices close counts from the next business day.`,
  panelPolicy: 'Where Attorney General decisions disagree on whether a day counts, this clock takes the earlier date. Not legal advice. The clerk makes every decision.',
  lawGivesUntil: due => `Kentucky law gives the agency until ${due} to answer in writing.`,
  intakeLine: due => `If the agency receives this request today, Kentucky law gives it until ${due} to answer in writing (KRS 61.880(1)).`,
  requesterNote: 'KRS 61.880(1) gives the agency five business days to answer in writing. Not legal advice.',
  logDueLine: (key, received, due) => `Request ${key}. Received ${received}. Due ${due}: five business days, not counting weekends and Kentucky state holidays.`,
  logIntroClock: "within Kentucky's five business days",
  docketDueHead: 'Due under KRS 61.880(1)',
  dueUnder: due => `Decision due ${due} under KRS 61.880(1).`,
  delayCite: 'KRS 61.872(5)',
  appeal: 'If you disagree with a denial, you may ask the Attorney General to review it under KRS 61.880(2).',
  inspect: ' You may also inspect the records at our office during regular office hours (KRS 61.872(3)).',
  recordCite: 'KRS 61.870(2)',
  actName: 'the Kentucky Open Records Act (KRS 61.870 to 61.884)',
  agencyWho: 'a Kentucky public agency',
  exemptionTable: 'the KRS 61.878 table',
  explainCite: 'KRS 61.880(1)',
  localize: s => s,
};

// Why a built jurisdiction shows no date: a conditional or presumptive count, or no count at all, says so in the
// law's own terms. Only a jurisdiction without a verified clock gets NOT_BUILT.
const period = s => { const t = String(s || '').trim(); return /[.!?"]$/.test(t) ? t : `${t}.`; };
export function noDueReason(j) {
  if (!isBuilt(j)) return NOT_BUILT;
  const cite = j.clock.citation, len = clockLength(j);
  if (j.clock.unit === 'none') return `${cite}: the agency must respond ${len}; the law sets no day count, so no due date is shown.`;
  if (j.clock.kind === 'presumptive') return `${cite} presumes ${len} is reasonable only when the records ${period(j.clock.condition)} Whether that applies depends on facts the clock can't see, so no due date is counted.`;
  return `${cite} sets a deadline (${len}) only in some cases, so no due date is counted. When it applies: ${period(j.clock.condition)}`;
}

// Lines for any other jurisdiction, from its file. j.text carries the few sentences a file can add (appeal,
// separation), each a verified rule's own words.
function generic(j) {
  const built = counts(j);
  const cite = j.clock.citation, len = clockLength(j), does = DOES[j.clock.requires] || DOES['decide-and-notify'];
  const unitDays = j.clock.unitWords || 'days';
  return {
    clockCite: cite,
    length: len,
    gives: due => built && due ? `${cite} gives the agency ${len}, ending ${due}, ${does}.` : noDueReason(j),
    panelLine: (received, after) => built
      ? `${cap(len)} ${j.receipt?.receiptIsDayOne ? 'from' : 'after'} receipt on ${received}${after ? ' after business hours' : ''}, under ${cite}. ${j.applies ? `${j.applies} ` : ''}${j.receipt?.note || ''}`.trim()
      : `Received ${received}${after ? ' after business hours' : ''}. ${noDueReason(j)}`,
    panelPolicy: `${j.holidays?.note ? `${j.holidays.note} ` : ''}Not legal advice. The clerk makes every decision.`,
    lawGivesUntil: due => built && due ? `${cite} gives the agency until ${due} to answer.` : noDueReason(j),
    intakeLine: due => built && due ? `If the agency receives this request today, ${cite} gives it until ${due} to answer.` : noDueReason(j),
    requesterNote: built ? `${cite} gives the agency ${len} to answer. Not legal advice.` : `${noDueReason(j)} Not legal advice.`,
    logDueLine: (key, received, due) => built && due ? `Request ${key}. Received ${received}. Due ${due}: ${len}, ${j.clock.unit === 'calendar' ? 'counting every day' : `not counting weekends and ${j.holidays?.words || 'legal holidays'}`}.` : `Request ${key}. Received ${received}. No due date counted.`,
    logIntroClock: built ? `within the ${len} that ${cite} allows` : 'on time',
    docketDueHead: `Due under ${cite}`,
    dueUnder: due => due ? `Decision due ${due} under ${cite}.` : `No due date counted under ${cite}.`,
    delayCite: j.extension?.citation || null,
    appeal: j.text?.appeal || null,
    inspect: '',
    recordCite: j.text?.recordCite || null,
    actName: j.law,
    agencyWho: j.text?.agencyWho || 'a public agency',
    exemptionTable: `the ${j.name} exemptions`,
    explainCite: cite,
    unitDays,
    // Lines written with Kentucky's record definition (KRS 61.870(2), in src/ledger/copy.js and workitems.js) in
    // this law's words, or without the citation when the file has none.
    localize: s => String(s)
      .replace(/KRS 61\.870\(2\) makes a record public "regardless of physical form or characteristics\."\s?/, j.text?.recordCite && j.text?.recordPhrase ? `${j.text.recordCite} ${j.text.recordPhrase} ` : '')
      .replace(/ \(KRS 61\.870\(2\), "regardless of physical form or characteristics"\)/, j.text?.recordCite ? ` (${j.text.recordCite})` : '')
      .replace(/ \(KRS 61\.870\(2\)\)/, j.text?.recordCite ? ` (${j.text.recordCite})` : ''),
  };
}

const memo = new Map();
// A jurisdiction without a built clock shows NOT_BUILT and nothing from its file: no citation, no length, no notes,
// since none of them was verified.
function unbuilt(j) {
  const none = () => NOT_BUILT;
  return {
    clockCite: '', length: '', gives: none, panelLine: (received, after) => `Received ${received}${after ? ' after business hours' : ''}. ${NOT_BUILT}`,
    panelPolicy: 'Not legal advice. The clerk makes every decision.', lawGivesUntil: none, intakeLine: none, requesterNote: `${NOT_BUILT} Not legal advice.`,
    logDueLine: (key, received) => `Request ${key}. Received ${received}. No due date counted.`, logIntroClock: 'on time', docketDueHead: 'Due',
    dueUnder: () => NOT_BUILT, delayCite: null, appeal: null, inspect: '', recordCite: null, actName: j.name, agencyWho: 'a public agency',
    exemptionTable: `the ${j.name} exemptions`, explainCite: 'the law that applies', unitDays: 'days', localize: s => String(s)
      .replace(/KRS 61\.870\(2\) makes a record public "regardless of physical form or characteristics\."\s?/, '')
      .replace(/ \(KRS 61\.870\(2\)(, "regardless of physical form or characteristics")?\)/, ''),
  };
}

export function law(j = jurisdiction(DEFAULT_JURISDICTION)) {
  if (isKentucky(j)) return KY;
  if (!isBuilt(j)) return unbuilt(j);
  if (!memo.has(j)) memo.set(j, generic(j));
  return memo.get(j);
}
export const lawOf = ledger => law(jurisdictionOf(ledger));
