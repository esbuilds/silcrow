// Read-only tools for Rovo, Automation and MCP clients (manifest: actions get-request-clock, get-search-evidence,
// get-decision-coverage, list-unresolved-leads, list-open-requests, verify-search-record). Each runs as the user who asked, reads the stored search record and
// returns JSON text. None of them decides, disposes of a lead, sets a scope or sends.
//
// The answers follow three rules for agent tools:
// - status tells empty from inaccessible: "ok" (even with zero items), "not-visible" (the user can't open the request,
//   or it doesn't exist; Jira answers both the same way), "no-search-record" (nothing searched yet), "no-clock".
// - pagination is explicit: { limit, cursor, nextCursor, total }; cursor is the offset as a string, null at the end.
// - ids are stable: a record is its page ARI (or "file:<attachment id>"), a lead is "person:<accountId>" or
//   "space:<key>"; the order is by id, so a page never shifts under a client between calls.
import { route } from '@forge/api';
import { kv, rest } from '../forge.js';
import { jurisdictionOf, dueOf, traceOf, noDueReason } from '../clock/law.js';
import { NOT_BUILT, isBuilt } from '../clock/engine.js';
import { declarationFacts } from '../ledger/declaration.js';
import { openLeads } from '../ledger/leads.js';
import { requestKeyOf, notAKey } from '../ledger/agent.js';
import { docketRows, DOCKET_SENT } from '../ledger/docket.js';
import { readCheck } from '../ledger/verify.js';
import { localDate } from '../ledger/copy.js';
import { jurisdiction, DEFAULT_JURISDICTION } from '../clock/engine.js';
import { SITE_JURISDICTION_KEY } from '../clock/law.js';

const json = o => JSON.stringify(o);
export const PAGE_MAX = 100, PAGE_DEFAULT = 25;

export function page(items, { cursor, limit } = {}) {
  const n = Math.min(PAGE_MAX, Math.max(1, Number.parseInt(limit, 10) || PAGE_DEFAULT));
  const at = Math.max(0, Number.parseInt(cursor, 10) || 0);
  const sorted = [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { items: sorted.slice(at, at + n), page: { limit: n, cursor: String(at), nextCursor: at + n < sorted.length ? String(at + n) : null, total: sorted.length } };
}

// The request as the user can see it, then its stored record. deps: { visible(key), ledger(key), blind(key) } for tests.
const live = {
  visible: async key => (await rest('jira', 'GET', route`/rest/api/3/issue/${key}?fields=summary`)).ok,
  ledger: key => kv.get(`ledger:${key}`),
  blind: async (key, ledger) => (b => (b?.runAt && b.runAt === ledger?.runs?.at(-1)?.at ? b.spaces : null))(await kv.get(`blindspot:${key}`)),
};
async function load(payload, deps) {
  const { key, asked } = requestKeyOf(payload);
  if (!key) return { out: asked ? { status: 'not-visible', requestKey: asked, message: notAKey(asked) } : { status: 'not-visible', message: 'Give a request key, such as REC-2, or ask from the request.' } };
  if (!(await deps.visible(key))) return { out: { status: 'not-visible', requestKey: key, message: `${key} doesn't exist or you can't open it.` } };
  const ledger = await deps.ledger(key);
  if (!ledger) return { out: { status: 'no-search-record', requestKey: key, message: 'No search has run on this request yet. The clerk starts it in the Silcrow panel.' } };
  return { key, ledger };
}

export async function requestClockWith(payload, deps) {
  const { out, key, ledger } = await load(payload, deps);
  if (out) return json(out);
  const j = jurisdictionOf(ledger);
  const trace = traceOf(ledger); // N1's: the count day by day, closures named, then any extension
  if (!trace) return json({ status: 'no-clock', requestKey: key, jurisdiction: j.id, law: j.law, citation: j.clock.citation,
    message: noDueReason(j) });
  return json({ status: 'ok', requestKey: key, law: j.law, ...(j.applies ? { rule: j.applies } : {}), due: dueOf(ledger), trace });
}

export async function searchEvidenceWith(payload, deps) {
  const { out, key, ledger } = await load(payload, deps);
  if (out) return json(out);
  const j = jurisdictionOf(ledger);
  const f = declarationFacts(ledger, { jurisdiction: j, due: dueOf(ledger), sentOn: null });
  const records = Object.values(ledger.records || {}).map(r => ({
    id: r.candidate.pageAri, title: r.candidate.title, stillFound: r.stillFound !== false,
    foundBy: [r.candidate.paths?.length || r.candidate.workItem ? 'graph' : null, r.keyword ? 'keyword' : null, r.candidate.file ? 'custodian file' : null].filter(Boolean),
    paths: (r.candidate.paths || []).slice(0, 5).map(p => ({ custodian: p.custodian, relation: p.relation, workItem: p.workItemKey })),
  }));
  return json({ status: 'ok', requestKey: key, scope: f.terms, custodians: f.custodians, methods: f.methods, failures: f.failures,
    notSearched: f.notSearched, queryVersion: f.queryVersion, records: page(records, payload) });
}

export async function decisionCoverageWith(payload, deps) {
  const { out, key, ledger } = await load(payload, deps);
  if (out) return json(out);
  const rows = Object.values(ledger.records || {}).map(r => ({
    id: r.candidate.pageAri, title: r.candidate.title,
    relevance: r.relevance ? (r.relevance.responsive ? 'responsive' : 'not responsive') : null,
    disclosure: !r.relevance?.responsive ? null : !r.disclosure ? 'undecided'
      : r.disclosure.byHand ? 'provided by hand' : !r.disclosure.release ? 'withheld' : r.disclosure.redactions?.length ? 'released with redactions' : 'released',
    exemption: r.disclosure?.exemptionId || null,
  }));
  const count = f => rows.filter(f).length;
  return json({ status: 'ok', requestKey: key, sent: !!ledger.responded,
    counts: { records: rows.length, noRelevance: count(r => !r.relevance), responsive: count(r => r.relevance === 'responsive'),
      notResponsive: count(r => r.relevance === 'not responsive'), noDisclosure: count(r => r.disclosure === 'undecided'),
      released: count(r => r.disclosure === 'released'), redacted: count(r => r.disclosure === 'released with redactions'),
      withheld: count(r => r.disclosure === 'withheld'), byHand: count(r => r.disclosure === 'provided by hand') },
    records: page(rows, payload) });
}

export async function unresolvedLeadsWith(payload, deps) {
  const { out, key, ledger } = await load(payload, deps);
  if (out) return json(out);
  const leads = openLeads(ledger, await deps.blind(key, ledger)).map(({ id, kind, label, via }) => ({ id, kind, label, via }));
  return json({ status: 'ok', requestKey: key, note: 'Only the clerk records a disposition, in the Silcrow panel.', leads: page(leads, payload) });
}

// list-open-requests: the Records docket (src/ledger/docket.js) by due date, through the same JQL the queue page runs,
// as the user. Unlike the queue page it writes nothing: it reads the docket:sent cache but never fills it.
// Kept simple: first 100 of each search, as the queue page; page with nextPageToken when an agency has more.
const PROJECT = /^[A-Z][A-Z0-9_]*$/;
export const DOCKET_STATES = {
  overdue: 'past the statutory due date', 'due-soon': 'due within one business day', 'on-track': 'more than one business day left',
  'no-clock': 'the law sets no day count', promised: 'records promised for a later date', 'promise-soon': 'promised date within one business day',
  'promise-missed': 'promised date passed', estimate: 'true when no search record exists yet, so the ticket date stands in for the received date',
};
export async function openRequestsWith(payload, deps) {
  const seeded = (await deps.seed())?.target?.jsmProjectKey;
  const projectKey = String(payload?.projectKey || '').trim().toUpperCase() || seeded;
  if (!PROJECT.test(projectKey || '')) return json({ status: 'not-visible', message: 'Give the service project key, such as REC.' });
  const [withDue, notStarted] = await Promise.all([
    deps.search(`project = ${projectKey} AND responsiveDue is not EMPTY ORDER BY responsiveDue ASC`),
    deps.search(`project = ${projectKey} AND responsiveDue is EMPTY AND statusCategory != Done ORDER BY created ASC`),
  ]);
  if (!withDue || !notStarted) return json({ status: 'not-visible', projectKey, message: `${projectKey} doesn't exist or you can't search it.` });
  const sent = await deps.sent();
  const keys = [...new Set([...withDue, ...notStarted].map(i => i.key))];
  const ledgers = Object.fromEntries((await Promise.all(keys.map(async k => [k, sent[k] || await deps.ledger(k)]))).filter(([, l]) => l));
  // As the queue page: unstarted tickets count only in the service project setup built (src/index.js, docket).
  const site = await deps.site(), today = deps.today();
  const { rows, answered } = docketRows({ withDue, notStarted: projectKey === seeded ? notStarted : [], ledgers, today, site });
  return json({ status: 'ok', projectKey, today, jurisdiction: site.id, capped: withDue.length >= 100 || notStarted.length >= 100,
    answered, states: DOCKET_STATES, requests: rows });
}

// verify-search-record: Check the record (src/ledger/verify.js) for a sent response. The panel's check also tags the
// log page for its banner; this one doesn't, so it writes nothing.
export async function verifyRecordWith(payload, deps) {
  const { out, key, ledger } = await load(payload, deps);
  if (out) return json(out);
  if (!ledger.responded) return json({ status: 'not-sent', requestKey: key, message: 'No response has been sent on this request, so there is no letter to check yet.' });
  const { pageRead, ...check } = await readCheck(key, ledger, deps.get);
  return json({ status: 'ok', requestKey: key, logPage: ledger.responded.logPageUrl || null, ...check,
    note: 'Reads only. Restoring an edited log page is done by the clerk in the Silcrow panel.' });
}

const docketLive = {
  seed: () => kv.get('seed:state'), // KEY in src/seed/seeder.js, which tests can't import (it reads corpus.json)
  site: async () => jurisdiction((await kv.get(SITE_JURISDICTION_KEY)) || DEFAULT_JURISDICTION),
  search: async jql => (r => (r.ok ? r.json.issues || [] : null))(await rest('jira', 'GET', route`/rest/api/3/search/jql?jql=${jql}&fields=summary,created,status&maxResults=100`)),
  sent: async () => (await kv.get(DOCKET_SENT)) || {},
  ledger: k => kv.get(`ledger:${k}`),
  today: () => localDate(new Date().toISOString()),
};

// Forge passes the invocation context as a second argument, so the test hooks are their own functions.
export const listOpenRequests = p => openRequestsWith(p, docketLive);
export const verifySearchRecord = p => verifyRecordWith(p, { ...live, get: rest });
export const getRequestClock = p => requestClockWith(p, live);
export const getSearchEvidence = p => searchEvidenceWith(p, live);
export const getDecisionCoverage = p => decisionCoverageWith(p, live);
export const listUnresolvedLeads = p => unresolvedLeadsWith(p, live);
