// Runs one search: for each custodian, the work items they are assigned or reported, the pages that
// link those items, and the remote links on them; then hydrates remote-link pages so permission
// filtering applies. Resumable: stops starting new graph calls when the time budget is spent and
// returns a JSON-safe resume state for the next resolver call.
import { paginate, curatedQuery, CUSTOM_QUERY, FORMS_QUERY, MAIL_QUERY, PERSON_QUERY, rowsOf } from '../graph/client.js';
import { QUERY_KEYS } from '../graph/keys.js';
import { buildCandidates, hydrationTargets } from './candidates.js';
import { FORM_QUERIES, formRecords, formsShapeOk } from './forms.js';
import { MAIL_QUERIES, mailRecords, mailShapeOk } from './mail.js';
import { PERSON_QUERIES, personRows, personCandidates } from './personpages.js';

const userAri = id => `ari:cloud:identity::user/${id}`;
const CURATED = { assigned: 'atlassianUserAssignedJiraWorkItems', reported: 'atlassianUserReportedJiraWorkItems' };
const CUSTOM = {
  assigned: { content: 'assignedToLinkingPages', remote: 'assignedToRemoteLinks' },
  reported: { content: 'reportedToLinkingPages', remote: 'reportedToRemoteLinks' },
};

// The older records system the app's connector loaded into the graph (src/connector/). One query per search.
const ARCHIVE = 'connectorDocuments';

function queryJobs(scope) {
  return [...scope.custodians.flatMap(c => ['assigned', 'reported'].flatMap(relation => [
    { kind: 'items', relation, custodian: c },
    { kind: 'content', relation, custodian: c },
    { kind: 'remote', relation, custodian: c },
  ])), ...scope.custodians.flatMap(c => Object.keys(FORM_QUERIES).map(name => ({ kind: 'forms', name, custodian: c }))),
  ...(QUERY_KEYS[ARCHIVE] && phraseWords(scope.keywordPhrase).length ? [{ kind: 'archive' }] : [])];
}

const STOP = new Set(['about', 'from', 'with', 'this', 'that', 'records', 'record', 'request', 'copies', 'copy', 'documents', 'including', 'regarding']);
export const phraseWords = phrase => [...new Set(String(phrase || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !STOP.has(w)))];

// Archive documents whose title shares at least two of the requester's words (one, when the phrase has only one).
// Kept simple: title words only, no stemming; the documents' text isn't readable through the query yet
export function archiveRecords(rows, phrase) {
  const words = phraseWords(phrase), need = Math.min(2, words.length), seen = new Set(), out = [];
  for (const { d } of rows) {
    const f = d?.data ?? d ?? {};
    const title = f.displayName ?? f.name ?? f.title;
    if (typeof title !== 'string' || !title.trim() || !need) continue;
    const t = title.toLowerCase();
    const matched = words.filter(w => t.split(/[^a-z0-9]+/).includes(w));
    if (matched.length < need) continue;
    const key = d?.id ?? f.id ?? title;
    if (seen.has(key)) continue;
    seen.add(key);
    const url = typeof f.url === 'string' && /^https:\/\//.test(f.url) ? f.url : null;
    out.push({ title: title.slice(0, 500), url, matched });
  }
  return out.sort((a, b) => b.matched.length - a.matched.length || a.title.localeCompare(b.title));
}

// Rows came back with an error alongside them: searched, but some results may be missing (client.js paginate).
const notePartial = (st, r, query, custodian) => { if (r.partial?.length) (st.partial ||= []).push({ query, custodian, errors: r.partial }); };

// When the graph is busy (client.js, transient), a query goes back in line and the search waits these many ms, then goes on with
// fewer queries at a time. Dec 21, 2026: Atlassian refused queries on two sites for many minutes, in the first 100 ms of each, and
// two short retries a query were not enough. The waits are for the whole search, 62 s at most, and run across resolver
// calls: one call waits at most 10 s and starts nothing after its time budget, so it ends inside Forge's 25 s. Once they are
// used up, a refused query counts as failed, as before, and the panel says the search is incomplete.
export const BUSY_WAITS = [2000, 5000, 5000, 10000, 10000, 10000, 10000, 10000];
const BUSY_CONCURRENCY = 2;
const BUSY = Symbol('busy');
// Each query of a job. Every job asks before it changes the state, so a job stopped here can run again from the start.
const asker = (st, d) => async (...args) => {
  const r = await paginate(d.tgFn, ...args, undefined, d.sleep, st.busy ? [] : undefined);
  if (r.transient && (st.busy || 0) < BUSY_WAITS.length) throw BUSY;
  return r;
};

async function runJob(job, st, d) {
  if (job.kind === 'hydrate') {
    const pageAri = `ari:cloud:confluence:${d.cloudId}:page/${job.pageId}`;
    const r = await d.ask('custom:pageByAri', CUSTOM_QUERY, { queryKey: QUERY_KEYS.pageByAri, queryParams: { pageAri } }, 'customQuery');
    const p = rowsOf(r.rows)[0]?.p;
    if (p?.__typename === 'ConfluencePage') st.hydrated.push([job.pageId, p]);
    else if (p && p.data === null) st.hydrated.push([job.pageId, null]);
    // A failed lookup is kept, so a refusal here is seen (runErrors) and the page is reported as not searched.
    if (r.errors.length) { (st.hydrateErrors ||= []).push(...r.errors); st.notSearched.push({ query: 'pageByAri', custodian: 'linked pages', errors: r.errors }); }
    notePartial(st, r, 'pageByAri', 'linked pages');
    // no row at all: page not found; left out so the candidate builder counts the link as unresolved
    st.hydrations++;
    return;
  }
  if (job.kind === 'archive') {
    const r = await d.ask(`custom:${ARCHIVE}`, CUSTOM_QUERY, { queryKey: QUERY_KEYS[ARCHIVE], queryParams: {} }, 'customQuery');
    st.queries.push({ opName: ARCHIVE, params: {}, rows: r.rows.length, pages: r.pages.length, errors: r.errors, ...(r.partial?.length ? { partial: r.partial } : {}) });
    if (r.errors.length) st.notSearched.push({ query: ARCHIVE, custodian: 'older records system', errors: r.errors });
    notePartial(st, r, ARCHIVE, 'older records system');
    (st.archiveRows ||= []).push(...rowsOf(r.rows).map(row => ({ d: row.d })));
    return;
  }
  if (job.kind === 'mail') {
    const { name, workItemKey, issueAri } = job;
    const r = await d.ask(`custom:${name}`, MAIL_QUERY, { queryKey: QUERY_KEYS[name], queryParams: { issueAri } }, 'customQuery');
    st.queries.push({ opName: name, params: { issueAri }, workItemKey, rows: r.rows.length, pages: r.pages.length, errors: r.errors, ...(r.partial?.length ? { partial: r.partial } : {}) });
    if (r.errors.length) st.notSearched.push({ query: name, custodian: workItemKey, errors: r.errors });
    notePartial(st, r, name, workItemKey);
    (st.mailRows ||= []).push(...rowsOf(r.rows).map(row => ({ workItemKey, n: Object.values(row)[0] })));
    return;
  }
  if (job.kind === 'person') {
    const { name, custodian } = job, userId = userAri(custodian.accountId);
    const r = await d.ask(`custom:${name}`, PERSON_QUERY, { queryKey: QUERY_KEYS[name], queryParams: { userId } }, 'customQuery');
    st.queries.push({ opName: name, params: { userId }, custodian: custodian.name, rows: r.rows.length, pages: r.pages.length, errors: r.errors, ...(r.partial?.length ? { partial: r.partial } : {}) });
    if (r.errors.length) st.notSearched.push({ query: name, custodian: custodian.name, errors: r.errors });
    notePartial(st, r, name, custodian.name);
    (st.personParts ||= []).push(personRows(rowsOf(r.rows).map(row => Object.values(row)[0]), { custodian: custodian.name, relation: PERSON_QUERIES[name], text: st.personText, skip: st.buildPages }));
    return;
  }
  if (job.kind === 'forms') {
    const { name, custodian } = job, userId = userAri(custodian.accountId);
    const r = await d.ask(`custom:${name}`, FORMS_QUERY, { queryKey: QUERY_KEYS[name], queryParams: { userId } }, 'customQuery');
    st.queries.push({ opName: name, params: { userId }, custodian: custodian.name, rows: r.rows.length, pages: r.pages.length, errors: r.errors, ...(r.partial?.length ? { partial: r.partial } : {}) });
    if (r.errors.length) st.notSearched.push({ query: name, custodian: custodian.name, errors: r.errors });
    notePartial(st, r, name, custodian.name);
    (st.formRows ||= []).push(...rowsOf(r.rows).map(row => ({ custodian: custodian.name, relation: FORM_QUERIES[name], n: Object.values(row)[0] })));
    return;
  }
  const { relation, custodian } = job;
  const userId = userAri(custodian.accountId);
  const name = job.kind === 'items' ? CURATED[relation] : CUSTOM[relation][job.kind];
  const r = job.kind === 'items'
    ? await d.ask(`curated:${name}`, curatedQuery(name), { userId }, name)
    : await d.ask(`custom:${name}`, CUSTOM_QUERY, { queryKey: QUERY_KEYS[name], queryParams: { userId } }, 'customQuery');
  st.queries.push({ opName: name, params: { userId }, custodian: custodian.name, rows: r.rows.length, pages: r.pages.length, errors: r.errors, ...(r.partial?.length ? { partial: r.partial } : {}) });
  if (r.errors.length) st.notSearched.push({ query: name, custodian: custodian.name, errors: r.errors });
  notePartial(st, r, name, custodian.name);
  const tag = { custodian: custodian.name, relation };
  if (job.kind === 'items') st.workItems.push(...r.rows.map(i => ({ ...tag, i })));
  else (job.kind === 'content' ? st.contentRows : st.remoteRows).push(...rowsOf(r.rows).map(row => ({ ...tag, ...row })));
}

// Mail (./mail.js), only when a connector is connected (scope.mail, the number of connections, set by the search
// resolver): from every custodian work item, once per item, to the messages and conversations that mention it.
// The app's own custodian tasks (exclude) are left out, as they are for pages.
function mailJobs(workItems, exclude = []) {
  const skip = new Set(exclude), seen = new Map();
  for (const { i } of workItems) if (i?.key && typeof i.id === 'string' && !skip.has(i.key) && !seen.has(i.key)) seen.set(i.key, i.id);
  return [...seen].flatMap(([workItemKey, issueAri]) => Object.keys(MAIL_QUERIES).map(name => ({ kind: 'mail', name, workItemKey, issueAri })));
}

// Starts jobs until the deadline; jobs already started always finish. At least one job starts per call. A busy graph stops
// new starts, and the stopped jobs go back to the front.
async function drainOnce(st, d, deadline) {
  let started = 0;
  const stopped = [];
  const worker = async () => {
    while (st.pending.length && !stopped.length && (started === 0 || d.now() < deadline)) {
      const job = st.pending.shift(); started++;
      try { await runJob(job, st, d); } catch (e) { if (e !== BUSY) throw e; stopped.push(job); }
    }
  };
  await Promise.all(Array.from({ length: st.busy ? Math.min(BUSY_CONCURRENCY, d.concurrency) : d.concurrency }, worker));
  if (!stopped.length) return false;
  st.pending.unshift(...stopped);
  st.waitUntil = d.now() + BUSY_WAITS[st.busy || 0];
  st.busy = (st.busy || 0) + 1;
  return true;
}
// Leaves jobs pending only when the time budget is spent, or a wait would pass it: the next call waits the rest and goes on.
async function drain(st, d, deadline) {
  for (;;) {
    const left = (st.waitUntil || 0) - d.now();
    if (left > 0) {
      if (d.now() + left >= deadline) return;
      await d.sleep(left);
    }
    if (!(await drainOnce(st, d, deadline))) return;
  }
}

// Query families that ran for every custodian without an error and returned no rows at all. A missing or switched-off
// graph scope gives exactly that (src/ledger/copy.js, graphLimitLines), so the coverage statement says so. When the
// work items come back empty the other two families are empty because of it, so only the work items are named.
const FAMILY = {
  atlassianUserAssignedJiraWorkItems: 'workItems', atlassianUserReportedJiraWorkItems: 'workItems',
  assignedToLinkingPages: 'linkedPages', reportedToLinkingPages: 'linkedPages',
  assignedToRemoteLinks: 'remoteLinks', reportedToRemoteLinks: 'remoteLinks',
  ...Object.fromEntries(Object.keys(PERSON_QUERIES).map(n => [n, 'personPages'])),
};
export function emptyFamilies(queries) {
  const by = {};
  for (const q of queries) if (FAMILY[q.opName]) (by[FAMILY[q.opName]] ||= []).push(q);
  const empty = Object.keys(by).filter(f => by[f].every(q => !q.errors?.length && !q.rows));
  return empty.includes('workItems') ? empty.filter(f => f === 'workItems' || f === 'personPages') : empty;
}

export async function runSearch(scope, deps, resume) {
  const d = { sleep: ms => new Promise(ok => setTimeout(ok, ms)), ...deps };
  const t0 = d.now();
  const st = resume || {
    startedAt: t0, phase: 'queries', pending: queryJobs(scope), queries: [], notSearched: [],
    workItems: [], contentRows: [], remoteRows: [], hydrated: [], hydrations: 0,
    // The request's words, when its own search asks for pages reached from a person (./personpages.js). Kept here, so a
    // resumed search needs no second read of the request.
    personText: scope.personPages == null ? null : `${scope.personPages} ${scope.keywordPhrase || ''}`,
    buildPages: scope.buildPages || [],
  };
  d.ask = asker(st, d);
  const deadline = t0 + d.budgetMs;

  if (st.phase === 'queries') {
    await drain(st, d, deadline);
    if (st.pending.length) return { done: false, resume: st };
    const known = new Set(st.contentRows.map(r => r.p?.pageId).filter(Boolean));
    st.pending = [...hydrationTargets(st.remoteRows, known).map(pageId => ({ kind: 'hydrate', pageId })), ...(scope.mail ? mailJobs(st.workItems, d.exclude) : [])];
    st.phase = 'hydrate';
  }
  if (st.phase === 'hydrate') {
    await drain(st, d, deadline);
    if (st.pending.length) return { done: false, resume: st };
    // Last of all, so a throttled graph fails these before anything the search already did.
    st.pending = st.personText == null ? [] : scope.custodians.flatMap(c => Object.keys(PERSON_QUERIES).map(name => ({ kind: 'person', name, custodian: c })));
    st.phase = 'person';
  }
  await drain(st, d, deadline);
  if (st.pending.length) return { done: false, resume: st };

  const archive = archiveRecords(st.archiveRows || [], scope.keywordPhrase);
  const archiveRan = st.queries.some(q => q.opName === ARCHIVE && !q.errors?.length);
  const forms = formRecords(st.formRows || [], scope);
  const formsRan = st.queries.some(q => q.opName in FORM_QUERIES && !q.errors?.length);
  // Email counts as searched only when at least one mail walk answered without an error, as formsRan does above; the
  // failed walks are counted so the coverage box can say the search was partial (review B2).
  const mailQueries = st.queries.filter(q => q.opName in MAIL_QUERIES), mailFailed = mailQueries.filter(q => q.errors?.length).length;
  const mail = scope.mail && mailQueries.length > mailFailed ? mailRecords(st.mailRows || [], st.workItems, scope) : null;
  const { candidates: linked, coverage } = buildCandidates({ ...st, hydrated: new Map(st.hydrated) }, scope, d.exclude);
  const personRan = st.queries.some(q => q.opName in PERSON_QUERIES && !q.errors?.length);
  const { candidates: byPerson, outOfWindow: personLate, ...personPages } = personCandidates(st.personParts || [], new Set([...st.contentRows.map(r => r.p?.pageId), ...st.hydrated.map(([id]) => id)].map(String)), scope);
  const candidates = [...linked, ...byPerson];
  coverage.outOfWindow += personLate;
  const queries = [...st.queries, { opName: 'pageByAri', params: { pages: st.hydrations }, rows: st.hydrated.length, errors: [...new Set(st.hydrateErrors || [])] }];
  return {
    done: true,
    candidates,
    // Raw keys per custodian from the curated queries, for the Jira comparison (./crosscheck.js).
    // relation, id, summary and webUrl ride along for the work item records (./workitems.js, card T1).
    graphItems: st.workItems.map(w => ({ custodian: w.custodian, key: w.i?.key, relation: w.relation, id: w.i?.id ?? null, summary: w.i?.summary ?? null, webUrl: w.i?.webUrl ?? null })),
    // Whiteboards and databases (./forms.js): kept apart from the page candidates; finishSearch (src/index.js)
    // adds them to the records to decide.
    run: { at: new Date(st.startedAt).toISOString(), ms: d.now() - st.startedAt, queries, archive, forms, ...(mail ? { mail } : {}), coverage: { ...coverage, notSearched: st.notSearched, partial: st.partial || [],
      ...(mail ? { mail: { archives: scope.mail, kept: mail.records.length, outOfWindow: mail.outOfWindow, threads: mail.threads, failed: mailFailed, walks: mailQueries.length } } : {}),
      ...(personRan ? { personPages } : {}),
      ...(formsRan ? { forms: { kept: forms.records.length, outOfWindow: forms.outOfWindow } } : {}),
      ...(archiveRan ? { archive: { rows: (st.archiveRows || []).length, kept: archive.length } } : {}),
      limits: { from: scope.from, to: scope.to, on: new Date(st.startedAt).toISOString().slice(0, 10), empty: emptyFamilies(st.queries) } } },
  };
}

// Every error list a run has so far, finished or not, hydration included: what refused() reads.
export const runErrors = r => (r.done ? r.run.queries.map(q => q.errors) : [...r.resume.queries.map(q => q.errors), r.resume.hydrateErrors || []]);

// A search that ran in the clerk's browser (the graph refused the app's server) comes back through a resolver, so
// its shape is checked before anything is saved: what runSearch returns, within what a search can return. Returns
// the reason it was refused, or null.
export const webUrlOk = u => typeof u === 'string' && u.length <= 2000 && u.startsWith('https://');
const PAGE_ARI = /^ari:cloud:confluence:[^:]+:page\/\d+$/;
export function browserRunError(p) {
  const ok = p && Array.isArray(p.candidates) && Array.isArray(p.graphItems) && Array.isArray(p.run?.queries) && p.run.coverage && typeof p.run.at === 'string';
  if (!ok) return 'The search from this browser sent no usable result. Press Search the graph to try again.';
  if (p.candidates.length > 2000 || p.graphItems.length > 20000 || p.run.queries.length > 1000) return 'The search from this browser sent more than one search returns.';
  if (!p.candidates.every(c => PAGE_ARI.test(c?.pageAri) && typeof c.title === 'string' && c.title.length <= 1000 && Array.isArray(c.paths) && c.paths.length <= 200)) return 'The search from this browser sent a record without a page, title or path.';
  // The link a record carries goes into the search record and the log page; only an https link is kept (webUrlOk).
  if (!p.candidates.every(c => c.archived === undefined || c.archived === true)) return 'The search from this browser sent a record in the wrong shape.';
  if (!p.candidates.every(c => c.webUrl == null || webUrlOk(c.webUrl))) return 'The search from this browser sent a record with a link that is not https.';
  const a = p.run.archive;
  if (a !== undefined && !(Array.isArray(a) && a.length <= 200 && a.every(r => typeof r?.title === 'string' && r.title.length <= 500
    && (r.url === null || (typeof r.url === 'string' && r.url.length <= 2000 && r.url.startsWith('https://'))) && Array.isArray(r.matched) && r.matched.length <= 50 && r.matched.every(w => typeof w === 'string' && w.length <= 100)))) return 'The search from this browser sent an archive record in the wrong shape.';
  if (p.run.forms !== undefined && !formsShapeOk(p.run.forms)) return 'The search from this browser sent a whiteboard or database in the wrong shape.';
  if (p.run.mail !== undefined && !mailShapeOk(p.run.mail)) return 'The search from this browser sent a message in the wrong shape.';
  const cov = p.run.coverage, list = x => Array.isArray(x) && x.every(e => typeof e === 'string');
  if (!p.run.queries.every(q => typeof q?.opName === 'string' && list(q.errors))) return 'The search from this browser sent a query without its name or errors.';
  if (cov.forms !== undefined && !(Number.isInteger(cov.forms?.kept) && Number.isInteger(cov.forms?.outOfWindow) && cov.forms.kept >= 0 && cov.forms.outOfWindow >= 0 && cov.forms.kept + cov.forms.outOfWindow <= 1000)) return 'The search from this browser sent a coverage statement in the wrong shape.';
  if (cov.ownTasks !== undefined && !(Number.isInteger(cov.ownTasks) && cov.ownTasks > 0 && cov.ownTasks <= 10000)) return 'The search from this browser sent a coverage statement in the wrong shape.';
  if (cov.personPages !== undefined && !['listed', 'rest', 'hidden', 'notCurrent', 'built'].every(k => Number.isInteger(cov.personPages?.[k]) && cov.personPages[k] >= 0 && cov.personPages[k] <= 100000)) return 'The search from this browser sent a coverage statement in the wrong shape.';
  const m = cov.mail;
  if (m !== undefined && !([m?.archives, m?.kept, m?.outOfWindow, m?.threads, m?.failed, m?.walks].every(n => Number.isInteger(n) && n >= 0 && n <= 10000) && m.archives >= 1 && m.failed < m.walks)) return 'The search from this browser sent a coverage statement in the wrong shape.';
  if (cov.archive !== undefined && !(Number.isInteger(cov.archive?.rows) && Number.isInteger(cov.archive?.kept) && cov.archive.kept <= cov.archive.rows && cov.archive.rows <= 10000)) return 'The search from this browser sent a coverage statement in the wrong shape.';
  if (!Array.isArray(cov.unreadable) || !Array.isArray(cov.notSearched) || !cov.notSearched.every(f => list(f?.errors)) || !Number.isFinite(cov.workItems)) return 'The search from this browser sent a coverage statement in the wrong shape.';
  return null;
}
