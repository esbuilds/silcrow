// The sample week on the Records docket (H2). Pure: planWeek picks each request's received date from the
// day it runs, so one docket shows overdue, due-soon, promised and answered rows together. seeder.js files
// the requests and writes the ledgers. Every request here is fictional; the docket says so when one shows.
// The dates are fixed when the week is seeded, so the rows age as the days pass.
import { dueDate, businessDaysLeft } from '../clock/kentucky.js';
import { newLedger, canRespond } from '../ledger/state.js';

export const ledgerKeyFor = k => `ledger:${k}`;

const PROMISE = 'Fictional sample: the records are in storage at an off-site facility and will be made available by the date shown.';

const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const isBusinessDay = (d, holidays) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !holidays.has(d); };

// A received date (on or before today) whose statutory due date is `want` business days from today; negative is past due.
function receivedFor(today, holidays, want) {
  for (let n = 0; n <= 60; n++) {
    const r = addDays(today, -n);
    if (businessDaysLeft(today, dueDate(r, holidays), holidays) === want) return r;
  }
  throw new Error(`No received date leaves ${want} business days from ${today}.`);
}

// A business day `want` business days from today, for a promised date.
function promiseFor(today, holidays, want) {
  for (let n = -60; n <= 60; n++) {
    const d = addDays(today, n);
    if (isBusinessDay(d, holidays) && businessDaysLeft(today, d, holidays) === want) return d;
  }
  throw new Error(`No business day is ${want} business days from ${today}.`);
}

function twoBusinessDaysAfter(d, holidays) {
  let x = d;
  for (let k = 0; k < 2;) { x = addDays(x, 1); if (isBusinessDay(x, holidays)) k++; }
  return x;
}

// Eighteen requests: thirteen open (four overdue, three due soon, four on track with two of them not yet
// started, two with a delay promised), and five answered inside the last 30 days (four on time, one late).
export function planWeek(today, holidays) {
  const specs = [];
  const add = (topic, ledger) => specs.push({
    ref: `WK${String(specs.length + 1).padStart(2, '0')}`,
    topic,
    summary: `Public records request: ${topic}`,
    text: `Fictional sample request. Records about ${topic}, including correspondence and approvals.`,
    ledger,
  });
  const open = (topic, days) => add(topic, { received: receivedFor(today, holidays, days) });
  const unstarted = topic => add(topic, null);
  const promised = (topic, days, promisedDays) => {
    const received = receivedFor(today, holidays, days);
    const availableOn = promiseFor(today, holidays, promisedDays);
    add(topic, {
      received,
      delay: { explanation: PROMISE, availableOn, ground: 'in storage' },
      delayNotice: { at: `${addDays(received, 1)}T15:00:00.000Z`, ground: 'in storage', explanation: PROMISE, availableOn, commentId: null },
    });
  };
  const answered = (topic, dueDays, late) => {
    const received = receivedFor(today, holidays, dueDays);
    const due = dueDate(received, holidays);
    const on = late ? twoBusinessDaysAfter(due, holidays) : due;
    add(topic, { received, responded: { at: `${on}T17:00:00.000Z` } });
  };

  open('Storm drain inspection logs, Ridge Creek basin', -7);
  open('Sidewalk repair bids, districts 3 and 4', -5);
  open('Pothole complaint log, Oak Avenue', -3);
  open('Fleet fuel card statements, fiscal 2026', -2);
  open('Street light outage records, Ward 2', 1);
  open('Hydrant flow test results, 2025', 1);
  open('Tree removal work orders, right-of-way', 1);
  open('Salt storage inventory, winter 2026', 2);
  open('Water meter replacement schedules', 4);
  unstarted('Stop sign placement requests, school zones');
  unstarted('Contractor insurance certificates, paving contract');
  // Received well before the promise, so the notice (the day after receipt) comes before the promised date.
  promised('Bridge inspection reports, Cutler Road', -8, -2);
  promised('Playground inspection reports, Lakeview Park', 4, 1);
  answered('Sewer lateral permits, 2024', -4, false);
  answered('Dumpster route changes, north side', -8, false);
  answered('Public works overtime timesheets, July', -11, false);
  answered('Parking meter revenue reports, 2025', -14, false);
  answered('Traffic signal maintenance tickets, Main Street', -6, true);
  return specs;
}

// The stored ledger for one planned request, in the shape saveScope writes (src/index.js), plus the
// delay, notice or response the docket reads.
export function ledgerFor(key, spec) {
  const { received, delay, delayNotice, responded } = spec.ledger;
  return {
    ...newLedger({ requestKey: key, received, scope: { custodians: [], from: '2025-07-01', to: received, keywordPhrase: spec.topic } }),
    receivedAfterHours: false,
    collectionTasks: ['Email', 'Shared drives', 'Paper files'].map(source => ({ source, status: 'Not collected' })),
    ...(delay ? { delay } : {}),
    ...(delayNotice ? { delayNotice } : {}),
    ...(responded ? { responded } : {}),
  };
}

// The issue property `responsive` for a stored ledger, the shape save() in src/index.js writes, so the JQL field
// responsiveDue finds the docket's requests (judge run Dec 7: 0 results). None for an answered request: the seeder
// never resolves those in Jira, so "resolution is EMPTY" would list them as due; the docket still reads them
// through its search for requests with no due date.
export const dueProperty = (ledger, holidays) => !ledger || ledger.responded ? null : {
  received: ledger.received, due: dueDate(ledger.received, holidays, ledger.receivedAfterHours), ready: canRespond(ledger).ok ? 'yes' : 'no',
};

// The backfill loop behind indexDue (src/seed/seeder.js): the property on each docket request that has an open
// ledger. read: key -> stored ledger; put: (key, property) -> response.
export async function indexWeek(keys, read, put, holidays) {
  let indexed = 0, failed = 0;
  for (const key of keys) {
    const prop = dueProperty(await read(key), holidays);
    if (!prop) continue;
    if ((await put(key, prop))?.ok) indexed++; else failed++;
  }
  return { indexed, failed };
}
