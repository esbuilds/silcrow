import Resolver from '@forge/resolver';
import { route } from '@forge/api';
import { kv, rest, tg, log, capAt, uploadReleased, uploadFiles, releasedFiles, attachUploaded, fetchPageBody, fetchWorkItem, fetchAttachment, fetchEmail, fetchMailbox, attachToWorkItem, pageSpaceAsApp, spaceKeyAsApp } from './forge.js';
import { needsComments } from './seed/comments.js';
import { pickWorkItems, workItemCandidates, isWorkItem } from './retrieval/workitems.js';
import { paginate, CUSTOM_QUERY, refused } from './graph/client.js';
import { QUERY_KEYS } from './graph/keys.js';
import { suggestPeople, accountIds, keepTraced, PEOPLE_QUERIES, MAX_TRACED } from './retrieval/people.js';
import { runSearch, browserRunError, runErrors } from './retrieval/run.js';
import { dropOwnPages, logPageIdsIn } from './retrieval/candidates.js';
import { formCandidates, formLink } from './retrieval/forms.js';
import { mailCandidates } from './retrieval/mail.js';
import { CONNECTIONS_KEY, STATUS_KEY } from './connector/handler.js';
import { mailWorkItems, mailCheckRuns, mailCheckResult } from './setup/mailrow.js';
import { buildLetterRequests, setObjectsCounts, LETTER_SHAPE } from './connector/objects.js';
import { letterSubject, letterWorkItems } from './retrieval/mail.js';
import { graph as twg } from '@forge/teamwork-graph';
import { crosscheck, crosscheckJql, CAP } from './retrieval/crosscheck.js';
import { runRestChain, graphCalls } from '../eval/rest/chain.mjs';
import { rankOrder, adfText } from './retrieval/rank.js';
import { seedStep, seedState, seedSample, queueWeek, queueComments, graphVisible, indexDue } from './seed/seeder.js';
import { provisionStep, pickContainer, setupState, presentSetup, ruleCovers, LOG_SPACE } from './setup/provision.js';
import { transitionBodies } from './setup/plan.js';
import { journeyLines, ruleGapRow, refusalKind } from './setup/journey.js';
import LABELS from '../eval/labels.json';
import HELDOUT from '../eval/heldout.json';
import CORPUS from './seed/corpus.json';
const CORPUS_PEOPLE = [...CORPUS.custodians, ...CORPUS.workItems.flatMap(w => [w.assignee, w.reporter])];
import { isSeededSample, isFollowUp, keyTitles, answerKey } from './ledger/answerkey.js';
import { DECIDED_KEY, decidedEntries, mergeIndex, earlierFor, decidedFacts } from './ledger/decided.js';
import { carryDecision } from './ledger/carry.js';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, markRestNotResponsive, markSelectedNotResponsive, setDisclosure, clearDisclosure, setForeseeableHarm, canRespond, ledgerHash, unfinishedSend, clearSending, originalsLine, keepUnsentPages, sealedError, attributeDecisions, acknowledgeIncomplete, blockers } from './ledger/state.js';
import { snapshotOf } from './ledger/snapshot.js';
import { compareSearches } from './ledger/compare.js';
import { STALE_LINE } from './ledger/copy.js';
import { setupOnly, isSetupCall } from './setup/gate.js';
import { guardWrite, writeRefusal, WRITE_RESOLVERS } from './authz.js';
import { pickerPeople } from './ledger/agent.js';
import { checkProposal } from './ledger/proposalcheck.js';
import { exemptionsFor } from './ledger/exemptions.js';
import { recordPathLines, mailSearchedIn, coverageLines, panelCoverage, keywordCql, localDate, logPageTitle, isLogPageTitle, logPageIssueKey, RERUN_NO_GRAPH, rerunChangedLine, blindSpotNote } from './ledger/copy.js';
import { cleanScope, scopeInputError, isSampleScope, sampleNames as sampleNamesFor } from './ledger/scope.js';
import { SAMPLE } from './seed/sample.js';
import { jurisdiction, jurisdictionList, ruleOn, DEFAULT_JURISDICTION, isBuilt } from './clock/engine.js';
import { KY_HOLIDAYS } from './clock/ky-holidays.js';
const KY_HOLIDAYS_DATES = KY_HOLIDAYS.dates;
import { jurisdictionOf, dueOf, daysLeftOf, isKentucky, traceOf, lawOf, SITE_JURISDICTION_KEY } from './clock/law.js';
import { addClockEvent, removeClockEvent, kindsFor } from './ledger/clockevents.js';
import { windowPrecedents } from './ledger/precedents.js';
import { renderLetter, toAdf, attachmentComment, previewFingerprints, releasedRecords, sendCap } from './ledger/letter.js';
import { renderLogPage } from './ledger/logpage.js';
import { declarationFacts, declarationHash, declarationTitle, renderDeclaration, withoutDeclarationLine, ATTESTATION_STATEMENT } from './ledger/declaration.js';
import { leadsOf, leadReasons, setDisposition, clearDisposition, markOpenLeadsOutOfScope } from './ledger/leads.js';
import { stopOnPhrases, confirmPhrases } from './ledger/phrasestop.js';
import { versionAtReceipt, setVersionChoice, chosenVersion, noteSeen } from './ledger/versions.js';
import { docketRows, markDelivered, docketLedgers, DOCKET_SENT } from './ledger/docket.js';
import { setDelayFor, delayNoticeError, delayNoticeText, unfinishedDelayNotice, clearDelayNoticeSending, normalizeDelay } from './ledger/delaynotice.js';
import { renderAppeal } from './ledger/appeal.js';
import { publicRow, addRow, PUBLIC_ON, PUBLIC_ROWS, PUBLIC_EXHIBIT } from './ledger/publiclog.js';
import { exhibitFor } from './ledger/exhibit.js';
import { taskPlans, askedTask, refreshTask, closeTask, pickTaskType, collectionKeys, confirmedTaskKeys, TASK_INDEX, TASK_JQL, fileCandidates, mergeFiles, lateFilesLine, mailReadStatus } from './ledger/collect.js';
import { openMailboxes, emailCandidate } from './mail/walk.js';
import { isEmail, mailboxLines, mailboxCoverage, MAILBOX_MAX_RECORDS, MAILBOX_READ_REFUSED, MAILBOX_OFF } from './mail/lines.js';
import { sampleMbox, SAMPLE_MBOX_NAME } from './mail/sample.js';
import { MAILBOX_ON } from './mail/parse.js';
import { cleanPhrases, countMatches, htmlToText } from './ledger/redact.js';
import { readCheck, sha256 } from './ledger/verify.js';
import { restoreLogPage } from './ledger/tamper.js';
import { statusLinkFor } from './status/link.js';
import { sealOf, changedQueries, rerunFindings, rerunNote } from './ledger/rerun.js';
import { rerunView, saveReview, sendLate, checkLate } from './ledger/rerunreview.js';
import { cleanUnreached, countBySpace } from './retrieval/blindspot.js';
import { listModels } from './drafts/model.js';
import { benchRows, costUsd, withoutUnanswered, draftBenchmarkOn, DRAFT_BENCHMARK_OFF } from './drafts/bench.js';
import { suggestFor, keptFor, dropKept, suggestKey } from './suggest/run.js';
import { draftsKey, draftProgress, staleDrafts, acceptDraft, applyDrafts, draftedWithholds, needCounts } from './drafts/store.js';
import { draftStep, recheckForAccept, recheckConfident } from './drafts/run.js';
import { PROMPT_VERSION } from './drafts/prompt.js';
import { BULK_ACCEPT, confidentBucket, acceptConfident } from './drafts/bucket.js';
import { bulkSkippedLine, graphFailedCount, withIncomplete } from './ledger/copy.js';
import { builtPageIds, indexCheckCql, checkAndRead, matchesWords, directLine, DIRECT_NOTE, indexState, indexLine } from './ledger/searchindex.js';

const resolver = new Resolver();
// Review F1 (src/authz.js): each write checks, on the server, that the calling user has Resolve issues on the request.
// The names are in WRITE_RESOLVERS; every resolver.define below with one of them gets the check.
const mine = issueKey => rest('jira', 'GET', route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=RESOLVE_ISSUES`);
const defineAny = resolver.define.bind(resolver);
resolver.define = (name, fn) => defineAny(name, WRITE_RESOLVERS.includes(name) ? guardWrite(mine)(fn) : fn);
const searchDeps = context => ({ tgFn: tg, now: Date.now, cloudId: context.cloudId, budgetMs: 15000, concurrency: 5 });

// ---------- Setup ----------
resolver.define('setupOptions', async () => {
  const [projects, desks, spaces] = await Promise.all([
    rest('jira', 'GET', route`/rest/api/3/project/search?maxResults=100`),
    rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk`),
    // Confluence unticked at install can throw here; the Products row then says to reinstall.
    rest('confluence', 'GET', route`/wiki/api/v2/spaces?limit=250`).catch(() => ({ ok: false, json: {} })),
  ]);
  const deskKeys = new Set((desks.json.values || []).map(d => d.projectKey));
  const all = (projects.json.values || []).map(p => ({ label: `${p.name} (${p.key})`, value: p.key }));
  return {
    jiraProjects: all.filter(p => !deskKeys.has(p.value)),
    jsmProjects: all.filter(p => deskKeys.has(p.value)),
    spaces: (spaces.json.results || []).filter(s => s.type !== 'personal').map(s => ({ label: `${s.name} (${s.key})`, value: s.key })),
    seed: await seedState().then(s => s && { done: s.done, total: s.done + s.todo.length, target: s.target, sampleRequestKey: s.sampleRequestKey, moreSamples: s.moreSamples || [], week: (s.weekKeys || []).length, addComments: needsComments(s), baseUrl: s.baseUrl, remapped: s.remapped || [], people: s.people, slice: s.slice && { items: s.slice.items.length, pages: s.slice.pages.length } }),
    setup: presentSetup(await setupState()),
    draftBenchmark: draftBenchmarkOn(process.env), // the paid eval's buttons, behind a dev-only switch (src/drafts/bench.js)
  };
});

// Every setup write runs only from the setup page (src/setup/gate.js); the panel, docket and log never reach them.
resolver.define('seed', setupOnly(async ({ payload }) => seedStep(payload?.target)));
resolver.define('seedSample', setupOnly(async () => seedSample()));
resolver.define('seedFollowUp', setupOnly(async () => seedSample(true))); // card S2: the second question
resolver.define('queueWeek', setupOnly(async () => queueWeek()));
resolver.define('queueComments', setupOnly(async () => queueComments())); // card T1: sample comments on a site seeded before them
resolver.define('indexDue', setupOnly(async () => indexDue())); // the responsive property on docket requests a Build filed before it was written
resolver.define('provision', setupOnly(async ({ payload, context }) => provisionStep(payload.step, context)));
resolver.define('pick', setupOnly(async ({ payload }) => pickContainer(payload.slot, payload.key)));
resolver.define('graphStatus', async () => graphVisible());
// The readiness panel's checks (src/setup/readiness.js): the site's clock, the seeded work items in the graph, and one
// seeded page read back through pageByAri as you. Read-only; nothing here is stored.
resolver.define('readiness', async ({ context }) => {
  const site = await siteJurisdiction();
  const jur = { name: site.name, built: isBuilt(site), rules: site.rules.length, verified: site.rules.filter(r => r.status === 'verified').length };
  const st = await seedState();
  const pageId = st && Object.values(st.map?.pages || {})[0]?.id;
  const [graph, page] = await Promise.all([
    st?.sampleRequestKey ? graphVisible().catch(e => ({ error: e.message })) : null,
    pageId && context.cloudId ? paginate(tg, 'custom:pageByAri', CUSTOM_QUERY, { queryKey: QUERY_KEYS.pageByAri, queryParams: { pageAri: `ari:cloud:confluence:${context.cloudId}:page/${pageId}` } }, 'customQuery').catch(e => ({ rows: [], errors: [e.message] })) : null,
  ]);
  const pageProbe = page && { rows: page.rows.length, errors: page.errors.map(String), refused: refused([page.errors]) };
  return { jur, graph: graph?.error ? null : graph, pageProbe };
});

// The jurisdiction whose law new requests here count under (src/clock/law.js). Kentucky until changed. A request
// keeps the jurisdiction it was opened under, so changing this never moves the clock on an open request.
// Where the law changed on a date, the rule in force today.
const siteJurisdiction = async () => ruleOn(jurisdiction((await kv.get(SITE_JURISDICTION_KEY)) || DEFAULT_JURISDICTION), localDate(new Date().toISOString()));
resolver.define('jurisdictionSetting', async () => ({ current: (await siteJurisdiction()).id, options: jurisdictionList() }));
resolver.define('setJurisdiction', async ({ payload, context }) => {
  if (!isSetupCall(context)) return { error: 'Only the Silcrow setup page can change this.' };
  const want = jurisdictionList().find(o => o.id === payload?.id);
  if (!want) return { error: 'Pick a jurisdiction from the list.' };
  if (!want.built) return { error: `${want.name}: this jurisdiction's clock isn't built yet. Silcrow won't guess a deadline.` };
  await kv.set(SITE_JURISDICTION_KEY, want.id);
  return { current: want.id, options: jurisdictionList() };
});

// The public log switch, off by default. This resolver also serves the issue panel, so the setter
// checks the platform's module key: only the setup page (either admin entry) can flip it.
resolver.define('publicLogSetting', async () => ({ on: !!(await kv.get(PUBLIC_ON)), rows: ((await kv.get(PUBLIC_ROWS)) || []).length }));
resolver.define('setPublicLog', async ({ payload, context }) => {
  if (!isSetupCall(context)) return { error: 'Only the Silcrow setup page can change this.' };
  await kv.set(PUBLIC_ON, !!payload?.on);
  return { on: !!payload?.on };
});

// The setup page's golden-journey tracker for the latest seeded sample request (src/setup/journey.js). Read-only.
resolver.define('journey', async ({ context }) => {
  if (!isSetupCall(context)) return null;
  const seed = await seedState();
  const key = seed?.moreSamples?.at(-1) || seed?.sampleRequestKey || null;
  if (!key) return { lines: journeyLines({ key }), rule: null };
  const [ledger, refusedAt, publicOn, rows, suggested, setup, cover, connections] = await Promise.all([kv.get(ledgerKey(key)), kv.get(refusedKey(key)),
    kv.get(PUBLIC_ON), kv.get(PUBLIC_ROWS), kv.get(`suggest:${key}`), setupState(), ruleCovers(key).catch(() => null), kv.get(CONNECTIONS_KEY)]);
  // The stored rule row can be green while this sample sits on another workflow (a request type added later):
  // the live check wins, and the setup page shows the row amber with Check again. Unreadable: trust the row.
  const rowOk = setup?.rows?.rule?.state === 'ok';
  const ruleOk = cover ? cover.covered : rowOk;
  // Kept simple: the same typed-scope rule as view() below, repeated so view() stays untouched this round.
  const names = sampleNamesFor(SAMPLE, seed, suggested);
  const keyed = ledger && !isSampleScope(ledger.scope, SAMPLE, names) ? null
    : ledger && answerKey({ records: ledger.records, titles: keyTitles(LABELS, CORPUS), ran: { graph: true, keyword: true }, index: indexState({ built: true, keywordRun: ledger.keywordRun }) });
  return {
    lines: journeyLines({ key, ledger, answerKey: keyed || null, refusedAt, ruleOk, logged: (rows || []).some(r => r.key === key), publicOn: !!publicOn, mail: { connections: (connections || []).length },
      noCustodian: !!suggested && !(suggested.custodians || []).length }),
    rule: rowOk && cover && !cover.covered ? ruleGapRow(key, cover.workflow) : null,
  };
});

// The setup page's Mail archive row (card T5, src/setup/mailrow.js): how many connections the connector has on this
// site and what its last load put in the graph, both written by the connector's function (src/connector/entry.js).
resolver.define('mailArchive', async ({ context }) => {
  if (!isSetupCall(context)) return null;
  const [connections, status] = await Promise.all([kv.get(CONNECTIONS_KEY), kv.get(STATUS_KEY)]);
  return { connections: (connections || []).length, status: status || null };
});
// Its Check button: the messages walk for each seeded work item an email is tied to, as the person on the page.
// Refused on the server: the page runs the same walks from the browser (src/frontend/setup.jsx).
resolver.define('mailCheck', async ({ context }) => {
  if (!isSetupCall(context)) return null;
  const items = mailWorkItems(await seedState(), context.cloudId);
  if (!items.length) return mailCheckResult(items, []);
  const runs = await mailCheckRuns(tg, items);
  if (refused(runs.map(r => r.errors))) return { graphRefused: true, items };
  return mailCheckResult(items, runs);
});

// The benchmark's REST baseline (eval/rest/chain.mjs): the same search with no Teamwork Graph, as the
// user, on scopes the app already has. One fetch per page: a 403 or 404 is a page the user cannot open.
const restChainDeps = () => ({
  searchJql: body => rest('jira', 'POST', route`/rest/api/3/search/jql`, body),
  remoteLinks: key => rest('jira', 'GET', route`/rest/api/3/issue/${key}/remotelink`),
  getPages: ([id]) => rest('confluence', 'GET', route`/wiki/api/v2/pages/${id}`),
  now: Date.now, concurrency: 5,
});

// Benchmark: for one labeled request, run the graph search, the keyword search and the REST chain
// in the same call, so all three see the same site, and map every hit back to its corpus ref (pages
// outside the corpus become "other:<title>"). The page loops requests.
resolver.define('benchmark', setupOnly(async ({ payload, context }) => {
  const st = await seedState();
  const set = payload.set === 'heldout' ? HELDOUT : LABELS;
  const label = set[payload.index];
  const scope = { ...label.scope, custodians: label.scope.custodians.map(name => ({ name, accountId: st.users[name] })) };
  const key = `bench:${label.id}`;
  let r;
  if (payload.browser) {
    // The graph half ran in the browser after a refusal (below); the keyword search, REST chain and scoring run here.
    const bad = browserRunError(payload.browser);
    if (bad) return { done: true, requestId: label.id, error: bad };
    r = { done: true, candidates: payload.browser.candidates, run: { ...payload.browser.run, via: 'browser' } };
  } else {
    r = await runSearch(scope, searchDeps(context), payload.restart ? undefined : await kv.get(key));
    if (refused(runErrors(r))) { await kv.delete(key); return { graphRefused: true, scope, cloudId: context.cloudId }; }
    if (!r.done) { await kv.set(key, r.resume); return { done: false }; }
    await kv.delete(key);
  }
  const refOf = Object.fromEntries(Object.entries(st.map.pages).map(([ref, p]) => [p.id, ref]));
  const kw = await rest('confluence', 'GET', route`/wiki/rest/api/search?cql=${keywordCql(label.keywordPhrase)}&limit=100`);
  // graphOnly: skip the REST chain, which runs in one invocation and passes Forge's 25 s limit on a site seeded
  // more than once (the development site and the second demo site, Dec 8). The REST numbers were measured separately (eval/results/2026-12-03-rest-live.md).
  const chain = payload.graphOnly ? null : await runRestChain(scope, restChainDeps());
  return {
    done: true, requestId: label.id, ...(r.run.via ? { graphFrom: 'browser' } : {}), ms: r.run.ms, workItems: r.run.coverage.workItems, notSearched: r.run.coverage.notSearched,
    graph: r.candidates.map(c => refOf[c.pageId] || `other:${c.title}`),
    graphCalls: graphCalls(r.run.queries),
    keyword: (kw.json.results || []).filter(x => x.content?.id && !isLogPageTitle(x.content.title)).map(x => refOf[x.content.id] || `other:${x.content.title}`),
    keywordStatus: kw.status,
    ...(chain ? {
      rest: chain.candidates.map(c => refOf[c.pageId] || `other:${c.title}`),
      restMs: chain.run.ms, restCalls: chain.run.calls, restLinks: chain.run.links, restCoverage: chain.run.coverage,
    } : { graphOnly: true }),
  };
}));

// ---------- Drafts eval (Task 9, eval/drafts-PROTOCOL.md) ----------
// One labeled request through the benchmark's search path (graph and keyword, as the clerk), then through the
// panel's drafting loop (draftStep) with one eval config: model class, and with or without the graph path. The
// setup page loops it. The search result is kept per request and shared by every config, so all configs grade the
// same records; each config's drafts sit under drafts:<evalKey>, so a config that stops part way resumes where it
// stopped. A running tally of tokens times the model list's prices stops the eval before it passes SPEND_STOP_USD.
// restart: true clears this config's drafts; 'search' also clears the request's search.
const SPEND_STOP_USD = 6, SPEND_MARGIN_USD = 0.05;
const DB_SPEND = 'draftbench:spend', DB_MODELS = 'draftbench:models';
resolver.define('draftBenchmark', async ({ payload, context }) => {
  if (!draftBenchmarkOn(process.env) || !isSetupCall(context)) return { done: true, error: DRAFT_BENCHMARK_OFF };
  const set = payload.set === 'heldout' ? HELDOUT : LABELS;
  const label = set[payload.index];
  if (!label) return { done: true, error: `No ${payload.set} request ${payload.index}.` };
  const cls = payload.cls === 'sonnet' ? 'sonnet' : 'haiku', withPath = payload.withPath !== false;
  const evalKey = `DRAFTBENCH-${PROMPT_VERSION}-${cls}-${withPath ? 'path' : 'nopath'}-${label.id}`; // v1 ran before the label existed: DRAFTBENCH-<cls>-...
  const searchKey = `draftbench:ledger:${label.id}`;
  if (payload.restart) {
    await kv.delete(ledgerKey(evalKey));
    await kv.delete(draftsKey(evalKey));
    if (payload.restart === 'search') await kv.delete(searchKey);
  }
  const st = await seedState();
  let base = await kv.get(searchKey);
  if (!base) {
    const scope = { ...label.scope, keywordPhrase: label.keywordPhrase, custodians: label.scope.custodians.map(name => ({ name, accountId: st.users[name] })) };
    let r;
    if (payload.browser) {
      const bad = browserRunError(payload.browser);
      if (bad) return { done: true, requestId: label.id, error: bad };
      r = { candidates: payload.browser.candidates, run: { ...payload.browser.run, via: 'browser' } };
    } else {
      const resumeKey = `${searchKey}:resume`;
      r = await runSearch(scope, searchDeps(context), await kv.get(resumeKey));
      if (refused(runErrors(r))) { await kv.delete(resumeKey); return { graphRefused: true, scope, cloudId: context.cloudId }; }
      if (!r.done) { await kv.set(resumeKey, r.resume); return { done: false, phase: 'search' }; }
      await kv.delete(resumeKey);
    }
    const cql = keywordCql(label.keywordPhrase);
    const kw = await rest('confluence', 'GET', route`/wiki/rest/api/search?cql=${cql}&limit=100`);
    if (!kw.ok) return { done: true, requestId: label.id, error: `Keyword search failed (${kw.status}).` };
    const hits = (kw.json.results || []).filter(x => x.content?.id && !isLogPageTitle(x.content.title)).map(x => ({
      pageAri: `ari:cloud:confluence:${context.cloudId}:page/${x.content.id}`, pageId: x.content.id, title: x.content.title,
      webUrl: `${kw.json._links?.base || ''}${x.content._links?.webui || x.url || ''}`, lastUpdatedAt: x.lastModified,
    }));
    const now = new Date().toISOString();
    const run = { at: now, ms: r.run.ms, via: r.run.via || 'server', coverage: r.run.coverage };
    const searched = mergeRun(newLedger({ requestKey: evalKey, received: localDate(now), scope }), run, [...r.candidates, ...formCandidates(r.run.forms)]);
    base = { ...mergeKeywordHits(searched, hits), keywordRun: { cql, at: now, hits: hits.length }, requestText: label.requestText };
    await kv.set(searchKey, base);
    return { done: false, phase: 'searched', records: Object.keys(base.records).length };
  }
  if (!(await kv.get(ledgerKey(evalKey)))) await kv.set(ledgerKey(evalKey), { ...base, requestKey: evalKey });
  const spend = (await kv.get(DB_SPEND)) || {};
  const spent = () => Object.values(spend).reduce((n, x) => n + x.usd, 0);
  const pageRef = Object.fromEntries(Object.entries(st.map.pages).map(([ref, p]) => [p.id, ref]));
  const titleRef = new Map(CORPUS.pages.map(p => [p.title, p.ref]));
  const refOf = c => pageRef[c.pageId] || titleRef.get(c.title) || `other:${c.title}`;
  const finish = async extra => {
    const [ledger, drafts] = await Promise.all([kv.get(ledgerKey(evalKey)), kv.get(draftsKey(evalKey))]);
    return { requestId: label.id, promptVersion: PROMPT_VERSION, model: drafts?.model ?? null, progress: draftProgress(ledger, drafts), spendUsd: spent(), rows: benchRows({ requestId: label.id, ledger, drafts, refOf }), ...extra };
  };
  if (spent() + SPEND_MARGIN_USD > SPEND_STOP_USD) return finish({ done: true, stopped: `Spend stop: $${spent().toFixed(4)} spent of the $${SPEND_STOP_USD} stop.` });
  // A config the platform cut short resumes with resumeUnanswered on its first call per request: only the records
  // the model never answered are drafted again, with the drafts object's own model.
  if (payload.resumeUnanswered) { const d = await kv.get(draftsKey(evalKey)); if (d) await kv.set(draftsKey(evalKey), withoutUnanswered(d)); }
  const r = await draftStep({ issueKey: evalKey, cls, withPath, budgetMs: 20000, reserveMs: 6000, modelTimeoutMs: 14000 });
  const drafts = await kv.get(draftsKey(evalKey));
  if (r.error || r.unavailable || drafts?.unavailable) return finish({ done: true, error: r.error || r.unavailable || drafts.unavailable });
  let models = await kv.get(DB_MODELS);
  if (!models) { models = (await listModels()).models; await kv.set(DB_MODELS, models); }
  const pricing = models.find(m => m.model === drafts.model)?.pricing;
  if (!pricing) return finish({ done: true, error: `No pricing listed for ${drafts.model}, so spend can't be tracked.` });
  const usage = Object.values(drafts.byAri).map(e => e.usage || {});
  if (Object.values(drafts.byAri).some(e => e.usage && (e.usage.input_tokens == null || e.usage.output_tokens == null))) return finish({ done: true, error: "A model reply came back without token counts, so spend can't be tracked." });
  const tokens = { input: usage.reduce((n, u) => n + (u.input_tokens || 0), 0), output: usage.reduce((n, u) => n + (u.output_tokens || 0), 0) };
  spend[evalKey] = { ...tokens, usd: costUsd(tokens, pricing) };
  await kv.set(DB_SPEND, spend);
  return r.done ? finish({ done: true, pricing }) : { done: false, phase: 'draft', progress: r.progress, spendUsd: spent(), modelError: r.modelError ?? null };
});

// ---------- Request panel ----------
const issueKeyOf = context => context.extension?.issue?.key;
const ledgerKey = k => `ledger:${k}`;
const versionsKey = k => `versions:${k}`;
const blindKey = k => `blindspot:${k}`;
// The blind spot's spaces for the ledger's last run, or null (the panel computes it; a stale one counts for nothing).
const blindFor = async (issueKey, ledger) => (b => (b?.runAt && b.runAt === ledger?.runs?.at(-1)?.at ? b.spaces : null))(await kv.get(blindKey(issueKey)));
// The gate: canRespond plus the search lead ledger (src/ledger/leads.js). The panel footer, the send, the issue
// property and Jira's resolve validator all read this, so a lead without a disposition holds each of them.
// toSend: also what one send can carry (sendCap: 15 files, 10 MB of custodian files), last. Jira's own Resolve leaves that out, so a
// request answered outside Silcrow can still be resolved.
async function gateOf(issueKey, ledger, toSend = true) {
  const cap = toSend && !ledger.responded ? sendCap(ledger) : null;
  const check = canRespond(ledger), more = [...leadReasons(ledger, await blindFor(issueKey, ledger)), ...(cap ? [cap] : [])];
  return more.length ? { ok: false, reasons: [...check.reasons, ...more] } : check;
}
const refusedKey = k => `refused:${k}`; // the validator's last refusal of Jira's Resolve on k: { at, kind } (refusalKind in src/setup/journey.js), nothing else
const DEFAULT_TASKS = ['Email', 'Shared drives', 'Paper files'].map(source => ({ source, status: 'Not collected' }));

async function view(context, ledger, extra = {}) {
  const issueKey = issueKeyOf(context);
  // Independent reads, so they run together: one round trip instead of three on a first load.
  const [proposal, issue, suggested, seed, versions, drafts, decided] = await Promise.all([
    kv.get(`proposal:${issueKey}`), // from the Rovo agent (src/rovo.js)
    ledger ? null : rest('jira', 'GET', route`/rest/api/3/issue/${issueKey}?fields=created`),
    kv.get(`suggest:${issueKey}`), // the sample's prefill (src/setup/plan.js): "Use the sample scope", and the answer key's custodian names
    seedState(), // which requests are the seeder's samples (src/ledger/answerkey.js)
    kv.get(versionsKey(issueKey)), // "Edited after receipt" (pageVersions below)
    ledger ? kv.get(draftsKey(issueKey)) : null, // the model's drafts, kept apart from the ledger (src/drafts/store.js)
    ledger && !ledger.responded ? kv.get(DECIDED_KEY) : null, // decided before (src/ledger/decided.js); a sent request shows only what it carried
  ]);
  // Only that a proposal exists: what it says comes from loadProposal, once its people and work items are read as this clerk.
  extra = { proposal: proposal ? { at: proposal.at } : null, ...extra };
  if (!ledger) { const site = await siteJurisdiction(); return { issueKey, ledger: null, receivedDefault: issue?.ok && issue.json?.fields?.created ? localDate(issue.json.fields.created) : null, createdAt: issue?.ok ? issue.json?.fields?.created || null : null, suggested, exemptions: exemptionsFor(site), siteJurisdiction: site.id, ...extra }; }
  const j = jurisdictionOf(ledger), due = dueOf(ledger);
  const lastRun = ledger.runs.at(-1);
  // Only on a seeded sample: what the searches so far have found of the labeled pages (LABELS R4).
  // A scope the judge typed on the sample request has no answer key (src/ledger/scope.js).
  const sample = isSeededSample(seed, issueKey) && !isFollowUp(seed, issueKey);
  // On a site where the setup page mapped the sample custodian to someone else, the prefill carries that name.
  const sampleNames = sampleNamesFor(SAMPLE, seed, suggested);
  const typedScope = sample && !isSampleScope(ledger.scope, SAMPLE, sampleNames);
  // Whether the keyword count is complete. Any request, any phrase: pages that aren't indexed can't match anything.
  const index = indexState({ built: builtPageIds(seed).length > 0, keywordRun: ledger.keywordRun });
  const sampleKey = sample && !typedScope
    ? answerKey({ records: ledger.records, titles: keyTitles(LABELS, CORPUS), ran: { graph: ledger.runs.length > 0, keyword: !!ledger.keywordRun }, index })
    : null;
  // canResolve: the same RESOLVE_ISSUES check every write makes (src/authz.js), read in parallel; it fails closed.
  const [check, blind, refusal] = await Promise.all([gateOf(issueKey, ledger), blindFor(issueKey, ledger), writeRefusal(issueKey, mine).catch(() => 'unchecked')]);
  const leads = leadsOf(ledger, blind);
  const coverage = lastRun ? panelCoverage(mailboxCoverage(coverageLines(lastRun.coverage), ledger).map(lawOf(ledger).localize), lastRun.coverage?.mail ? 1 : ((await kv.get(CONNECTIONS_KEY)) || []).length) : null;
  return {
    compare: compareSearches(ledger, { keyed: sampleKey?.keyed, index }), // src/frontend/compare.jsx
    // V19E: the one server-built snapshot (src/ledger/snapshot.js). The fields beside it stay for the classic panel.
    snapshot: snapshotOf(ledger, { issueKey, check: { ...check, states: [...blockers(ledger).map(b => b.state), ...leads.filter(l => !l.disposition).slice(0, 1).map(() => 'leads'), ...(!ledger.responded && sendCap(ledger) ? ['other'] : [])] }, leads, due, lines: coverage || [], actor: { accountId: String(context.accountId || '') || null, canResolve: refusal === null } }),
    issueKey, ledger, due, daysLeft: daysLeftOf(ledger, localDate(new Date().toISOString())), trace: traceOf(ledger), clockKinds: kindsFor(ledger),
    // Attorney General decisions on this window are Kentucky's; another jurisdiction gets none.
    precedents: isKentucky(j) ? windowPrecedents({ received: ledger.received, due, afterHours: ledger.receivedAfterHours, holidays: new Set(KY_HOLIDAYS_DATES) }) : [],
    answerKey: sampleKey, typedScope, indexLine: indexLine(index, ledger.keywordRun?.index), directLine: directLine(ledger.keywordRun?.index), graphFailed: graphFailedCount(ledger.runs?.at(-1)), check, leads, coverage,
    paths: Object.fromEntries(Object.entries(ledger.records).map(([ari, r]) => [ari, [...recordPathLines(r.candidate), ...(r.direct ? [DIRECT_NOTE] : [])]])),
    // Display order only (src/retrieval/rank.js). No score leaves the resolver.
    order: rankOrder(ledger.requestText || '', Object.entries(ledger.records).map(([id, r]) =>
      ({ id, title: r.candidate.title, keyword: !!r.keyword, paths: r.candidate.paths }))),
    mailboxes: mailboxLines(ledger), sampleMailbox: !!sampleMailboxTask(ledger, seed, issueKey), // custodians' mailboxes (src/mail)
    versions: versions?.received === ledger.received ? versions.byAri : null,
    earlier: earlierFor(ledger, decided), // only this request's pages, never the whole index
    // Which records have a kept list of suggested redactions (card T4). Their ids only: the lists stay out of the view.
    keptSuggestions: Object.keys(suggested?.byAri || {}),
    drafts: drafts ?? null, draftProgress: draftProgress(ledger, drafts), staleDrafts: staleDrafts(ledger, drafts), need: needCounts(ledger, drafts),
    bulkAccept: BULK_ACCEPT, confidentCount: BULK_ACCEPT && drafts ? confidentBucket(ledger, drafts).length : 0,
    hash: ledgerHash(ledger), unfinished: unfinishedSend(ledger), delayUnfinished: unfinishedDelayNotice(ledger), lateFiles: lateFilesLine(ledger), exemptions: exemptionsFor(j), ...extra,
  };
}

async function save(context, ledger) {
  const issueKey = issueKeyOf(context);
  ledger = { ...ledger, rev: (ledger.rev || 0) + 1 }; // V19E: outside ledgerHash; stale writes are refused (stale below)
  const [check, loaded] = await Promise.all([gateOf(issueKey, ledger), kv.get(versionsKey(issueKey))]);
  ledger = noteSeen(ledger, loaded?.at); // what Send compares a record with (changedError in src/ledger/versions.js)
  // The store, the issue property and the view don't depend on each other (view reads the ledger it is
  // given), so every click waits for one round trip instead of three.
  const [, , v] = await Promise.all([
    kv.set(ledgerKey(issueKey), ledger),
    // Indexed for JQL through the jira:entityProperty module (e.g. responsiveDue <= endOfWeek()).
    rest('jira', 'PUT', route`/rest/api/3/issue/${issueKey}/properties/responsive`, {
      received: ledger.received, due: dueOf(ledger), ready: check.ok ? 'yes' : 'no',
    }),
    view(context, ledger),
  ]);
  return v;
}

// V19E: a write that carries rev must match the stored ledger's, or nothing changes. A write without rev is
// accepted as before. Kept simple: only save() bumps rev; respond's sending marker and the delay notice write directly.
const stale = (ledger, payload) => payload?.rev != null && Number(payload.rev) !== (ledger.rev || 0);

// A step that takes seconds must not save over a decision made meanwhile: when the stored ledger has moved on since this one
// was read, the answer is the stored one with the stale line. Null when nothing changed.
async function movedOn(context, ledger) {
  const now = await kv.get(ledgerKey(issueKeyOf(context)));
  return (now?.rev || 0) === (ledger.rev || 0) ? null : { ...(await view(context, now)), error: STALE_LINE };
}

const withLedgerAsync = fn => async ({ payload, context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (!ledger) return { error: 'Start the search first.' };
  if (stale(ledger, payload)) return { ...(await view(context, ledger)), error: STALE_LINE };
  try {
    const next = await fn(ledger, payload || {});
    const moved = await movedOn(context, ledger); // fn can take seconds: a mailbox is downloaded and read
    if (moved) return moved;
    return await save(context, attributeDecisions(ledger, next, context.accountId));
  }
  catch (e) { return { ...(await view(context, ledger)), error: e.message }; }
};

const withLedger = fn => async ({ payload, context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (!ledger) return { error: 'Start the search first.' };
  if (stale(ledger, payload)) return { ...(await view(context, ledger)), error: STALE_LINE };
  try { return await save(context, attributeDecisions(ledger, fn(ledger, payload || {}), context.accountId)); }
  catch (e) { return { ...(await view(context, ledger)), error: e.message }; }
};

// V19E split review (static/review, resource "review"): a site-wide setting, set from the setup page only. Classic
// unless an admin chose split; the panel falls back to classic on its own if the Frame doesn't load.
const REVIEW_MODE = 'reviewMode';
const reviewModeOf = m => (m === 'split' ? 'split' : 'classic');
resolver.define('reviewMode', async () => ({ mode: reviewModeOf(await kv.get(REVIEW_MODE)) }));
resolver.define('setReviewMode', setupOnly(async ({ payload }) => {
  const mode = reviewModeOf(payload?.mode);
  await kv.set(REVIEW_MODE, mode);
  return { mode };
}));

resolver.define('getLedger', async ({ context }) => view(context, await kv.get(ledgerKey(issueKeyOf(context)))));

// "Edited after receipt" (src/ledger/versions.js): each Confluence page's version list, one batch, read after the
// record list renders. Kept under its own KV key, never in the ledger, so it can't overwrite a decision made
// meanwhile; it returns only the facts, which the panel merges. Same read:page:confluence scope as the page read.
resolver.define('pageVersions', async ({ context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  const stored = await kv.get(versionsKey(issueKey)), at = new Date().toISOString(); // before the reads: noteSeen relies on it
  if (ledger.responded || ledger.sending) return { versions: stored?.received === ledger.received ? stored.byAri : null };
  // The request's own timestamp splits the received day, unless the clerk set another received date.
  const issue = await rest('jira', 'GET', route`/rest/api/3/issue/${issueKey}?fields=created`);
  const created = issue.ok ? issue.json?.fields?.created : null;
  const receivedAt = created && localDate(created) === ledger.received ? created : null;
  const byAri = {};
  await Promise.all(Object.values(ledger.records).map(r => r.candidate).filter(c => !c.file && c.pageId).map(async c => {
    const r = await rest('confluence', 'GET', route`/wiki/api/v2/pages/${c.pageId}/versions?limit=250&sort=-modified-date`);
    const f = r.ok ? versionAtReceipt(r.json?.results, { received: ledger.received, receivedAt }) : null;
    if (f) byAri[c.pageAri] = f;
  }));
  // A page this person can't open, or a read that failed, keeps the facts already stored for this received date. Read
  // again here, so facts someone else stored meanwhile stay too. Without the request's own time the stored facts win,
  // because they may have been counted from it. The answer holds only what this person read.
  const now = await kv.get(versionsKey(issueKey)), known = now?.received === ledger.received ? now.byAri : {};
  await kv.set(versionsKey(issueKey), { at, received: ledger.received, byAri: issue.ok ? { ...known, ...byAri } : { ...byAri, ...known } });
  return { versions: byAri };
});

// Whiteboard and database links (card #3): the graph gives no web URL, so each one is read from Confluence's v2 API as
// the clerk, one batch after the record list renders, the same way as pageVersions. Not stored: the panel holds the
// answer, and a failed read leaves the graph's title with FORM_NO_LINK. Scopes read:whiteboard:confluence, read:database:confluence.
resolver.define('formLinks', async ({ context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  const forms = Object.values(ledger?.records || {}).map(r => r.candidate).filter(c => c.form && /^\d+$/.test(c.contentId || ''));
  const byAri = {};
  await Promise.all(forms.map(async c => {
    const r = await (c.form === 'whiteboard'
      ? rest('confluence', 'GET', route`/wiki/api/v2/whiteboards/${c.contentId}`)
      : rest('confluence', 'GET', route`/wiki/api/v2/databases/${c.contentId}`)).catch(() => ({ ok: false }));
    const link = r.ok ? formLink(r.json) : null;
    if (link) byAri[c.pageAri] = link;
  }));
  return { links: byAri };
});

// The blind-spot meter (src/retrieval/blindspot.js): pages linked from the custodians' work items that the graph, running
// as the clerk, could not open. Every one counts: the app's read is bound by page restrictions too, so it can't tell
// restricted from deleted, and the copy says either. A link that doesn't name its space is read as the app, 5 at a time,
// only for its space key. Read after the record list renders; kept under its own KV key, outside ledgerHash.
// op 'ask' posts an internal note naming the spaces and counts ("Ask the space owner"). Nothing goes to the requester.
resolver.define('blindSpot', async ({ payload = {}, context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  const run = ledger?.runs?.at(-1);
  if (!run) return { blindSpot: null };
  let kept = await kv.get(blindKey(issueKey));
  if (kept?.runAt !== run.at) {
    if (ledger.responded || ledger.sending) return { blindSpot: null };
    const unreached = cleanUnreached(run.coverage?.blindSpot, ledger.scope.custodians.map(c => c.name));
    const unnamed = unreached.filter(l => !l.spaceKey), checked = {};
    for (let k = 0; k < unnamed.length; k += 5) await Promise.all(unnamed.slice(k, k + 5).map(async l => { checked[l.pageId] = await pageSpaceAsApp(l.pageId).catch(() => ({ status: 'error', spaceId: null })); }));
    const spaceIds = [...new Set(Object.values(checked).map(c => c.spaceId).filter(Boolean))];
    const keys = Object.fromEntries(await Promise.all(spaceIds.map(async id => [id, await spaceKeyAsApp(id).catch(() => null)])));
    const spaceKeys = Object.fromEntries(Object.entries(checked).filter(([, c]) => keys[c.spaceId]).map(([id, c]) => [id, keys[c.spaceId]]));
    // Numbers only, for the live check: no titles, no URLs, no page ids.
    log('blind-spot', { unreadable: (run.coverage?.unreadable || []).reduce((n, u) => n + (u.count || 0), 0), unreached: unreached.length, checked: Object.values(checked).map(c => c.status) });
    kept = { at: new Date().toISOString(), runAt: run.at, spaces: countBySpace(unreached, spaceKeys) };
    await kv.set(blindKey(issueKey), kept);
  }
  if (payload.op !== 'ask') return { blindSpot: kept };
  if (!kept.spaces.length) return { blindSpot: kept, error: 'This search opened every linked page.' };
  const note = await rest('jira', 'POST', route`/rest/api/3/issue/${issueKey}/comment`, {
    body: toAdf(blindSpotNote(issueKey, kept.spaces)), properties: [{ key: 'sd.public.comment', value: { internal: true } }],
  });
  if (!note.ok) return { blindSpot: kept, error: `The note was not posted (${note.status}). Nothing was sent.` };
  kept = { ...kept, asked: { at: new Date().toISOString(), commentId: note.json.id } };
  await kv.set(blindKey(issueKey), kept);
  return { blindSpot: kept, notice: 'Internal note posted on the request. The requester cannot see it.' };
});

resolver.define('chooseVersion', async args => {
  const facts = (await kv.get(versionsKey(issueKeyOf(args.context))))?.byAri;
  return withLedger((l, { pageAri, which }) => setVersionChoice(l, facts, pageAri, which))(args);
});

// Pages through users/search: on a site with many app and bot accounts the people can sit past the first 200.
// Kept simple: stops at 1,000 users; a site with more people than that needs a typed search instead of a list.
resolver.define('humans', async ({ context }) => {
  const users = [];
  for (let startAt = 0; startAt < 1000; startAt += 200) {
    const r = await rest('jira', 'GET', route`/rest/api/3/users/search?startAt=${startAt}&maxResults=200`);
    const page = Array.isArray(r.json) ? r.json : [];
    users.push(...page);
    if (!r.ok || page.length < 200) break;
  }
  const id = context.accountId;
  const me = id && (users.find(u => u.accountId === id) || (await rest('jira', 'GET', route`/rest/api/3/user?accountId=${id}`).catch(() => ({}))).json) || null;
  return pickerPeople(users, me?.accountId ? me : null);
});

// The scope an agent proposed, checked as the clerk (src/ledger/proposalcheck.js). It reads only; saveScope doesn't need it.
resolver.define('loadProposal', async ({ context }) => checkProposal(await kv.get(`proposal:${issueKeyOf(context)}`), rest));

// Creates the ledger, or changes received date and scope before or between searches.
resolver.define('saveScope', async ({ payload, context }) => {
  const { received } = payload, receivedAfterHours = payload.receivedAfterHours === true;
  const scope = cleanScope(payload.scope); // trimmed phrase, one entry per custodian (src/ledger/scope.js)
  const invalid = scopeInputError(received, scope);
  if (invalid) return { error: invalid };
  const old = await kv.get(ledgerKey(issueKeyOf(context)));
  if (sealedError(old)) return { ...(await view(context, old)), error: sealedError(old) }; // after a send the scope is sealed
  // A new request takes the site's jurisdiction; Kentucky is left off the ledger, so its stored shape is unchanged.
  const site = old ? null : await siteJurisdiction();
  const ledger = old ? { ...old, received, receivedAfterHours, scope } : { ...newLedger({ requestKey: issueKeyOf(context), received, scope }), receivedAfterHours, collectionTasks: DEFAULT_TASKS, ...(isKentucky(site) ? {} : { jurisdiction: site.id }) };
  await kv.delete(`proposal:${issueKeyOf(context)}`); // a saved scope replaces any Rovo proposal
  if (old?.responded) await kv.delete(DOCKET_SENT); // the docket's kept received dates (src/ledger/docket.js); the next docket open builds them again
  return save(context, ledger);
});

// Work item keys for one JQL, as the clerk, up to CAP. A failed call is returned, never thrown, so the
// comparison can say it did not run while the search result stands.
async function jiraKeys(jql) {
  const keys = [], issues = [];
  let nextPageToken;
  do {
    const r = await rest('jira', 'POST', route`/rest/api/3/search/jql`, { jql, fields: ['summary'], maxResults: 100, nextPageToken }).catch(e => ({ ok: false, status: e.message }));
    if (!r.ok) return { ok: false, status: r.status };
    keys.push(...(r.json.issues || []).map(i => i.key));
    issues.push(...(r.json.issues || []).map(i => ({ key: i.key, summary: i.fields?.summary })));
    nextPageToken = r.json.nextPageToken;
  } while (nextPageToken && keys.length < CAP);
  return { ok: true, keys, issues, capped: !!nextPageToken };
}

// The custodian tasks of every request, this one's included (src/ledger/collect.js, TASK_INDEX). Built once from Jira on
// a site with no index yet; if Jira can't be read, only this request's are left out and the next search tries again.
// Kept simple: the one build reads as whoever searches first, up to CAP tasks; a task that person can't see stays out of it.
async function taskIndex() {
  const kept = await kv.get(TASK_INDEX);
  if (kept) return kept;
  const r = await jiraKeys(TASK_JQL);
  if (!r.ok) return null;
  const made = await confirmedTaskKeys(r.issues, k => kv.get(ledgerKey(k)));
  await kv.set(TASK_INDEX, made);
  return made;
}
// build false: at send time, inside Forge's 25 s, read the index and never build it. A failed read never throws.
async function ownTaskKeys(ledger, build = true) {
  const index = await (build ? taskIndex() : kv.get(TASK_INDEX)).catch(() => null);
  return [...new Set([...(index || []), ...collectionKeys(ledger)])];
}

// Ids of the pages the demo's Build made on this site, none on a site without it (src/retrieval/personpages.js).
// Kept simple: only the latest Build's; a site built again into a new space forgets the pages of the one before.
const buildPages = async () => Object.values((await seedState())?.map?.pages || {}).map(p => String(p.id));

resolver.define('search', async ({ payload, context }) => {
  const key = ledgerKey(issueKeyOf(context));
  const ledger = await kv.get(key);
  if (!ledger) return { error: 'Start the search first.' };
  if (sealedError(ledger)) return { ...(await view(context, ledger)), error: sealedError(ledger) };
  if (!ledger.scope.custodians?.length) return { error: 'Add at least one custodian before searching the graph. Run the keyword search to see who worked on the records it finds.' };
  // Mail (card S1): the walks from each work item to its messages run only while the app's connector is connected
  // (src/connector/entry.js keeps the connection ids). The number goes to the search, never into the saved scope.
  // personPages: the request's text turns on the pages reached from a person (src/retrieval/personpages.js). Read once,
  // on the first call; a resumed search carries its words, and the ids of the pages the demo's Build made.
  const kept = payload?.restart ? undefined : await kv.get(`${key}:resume`);
  const scope = { ...ledger.scope, mail: ((await kv.get(CONNECTIONS_KEY)) || []).length, ...(kept ? { personPages: kept.personText ?? undefined } : { personPages: await readRequestText(context), buildPages: await buildPages() }) };
  const exclude = await ownTaskKeys(ledger);
  const r = await runSearch(scope, { ...searchDeps(context), exclude }, kept);
  // The graph refused the app's server: the panel runs the same search from the clerk's browser and sends it to
  // saveBrowserSearch. Nothing from the refused run is kept.
  if (refused(runErrors(r))) {
    await kv.delete(`${key}:resume`);
    return { graphRefused: true, scope, exclude, cloudId: context.cloudId };
  }
  if (!r.done) {
    await kv.set(`${key}:resume`, r.resume);
    return { done: false, progress: { queries: r.resume.queries.length, pending: r.resume.pending.length, phase: r.resume.phase, ...(r.resume.waitUntil > Date.now() ? { busy: true } : {}) } };
  }
  await kv.delete(`${key}:resume`);
  return finishSearch(context, ledger, r);
});

resolver.define('saveBrowserSearch', async ({ payload, context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (!ledger) return { error: 'Start the search first.' };
  if (sealedError(ledger)) return { ...(await view(context, ledger)), error: sealedError(ledger) };
  const bad = browserRunError(payload);
  if (bad) return { ...(await view(context, ledger)), error: bad };
  return finishSearch(context, ledger, { candidates: payload.candidates, graphItems: payload.graphItems, run: { ...payload.run, via: 'browser', queries: payload.run.queries.map(q => ({ ...q, via: 'browser' })) } });
});

// The end of every search, wherever its graph calls ran: the Jira comparison and the save run on the server.
async function finishSearch(context, ledger, r) {
  // The graph checked against Jira (src/retrieval/crosscheck.js): one JQL per custodian, as the clerk.
  const { custodians } = ledger.scope;
  // The request text read below runs alongside the Jira comparison. It only orders the records, so a
  // failed read falls back to no text (the order is then undecided first, then by title).
  const issueRead = readRequestText(context);
  const own = dropOwnPages(r.candidates, await ownLogPageIds(r.candidates)); // before the work items, whose rule reads the page titles
  r.candidates = own.kept;
  if (own.own) r.run.coverage.ownPages = own.own;
  r.run.found = r.candidates.map(c => c.pageAri); // what this run reached (src/ledger/compare.js); outside ledgerHash
  const exclude = await ownTaskKeys(ledger);
  const jira = Object.fromEntries(await Promise.all(custodians.map(async c => [c.name, await jiraKeys(crosscheckJql(c.accountId))])));
  r.run.coverage.crosscheck = crosscheck(custodians, r.graphItems, jira, exclude);
  r.run.queries.push(...custodians.map(c => ({ opName: 'Jira search (check)', custodian: c.name, params: { jql: crosscheckJql(c.accountId) },
    rows: jira[c.name].keys?.length ?? 0, errors: jira[c.name].ok ? [] : [`status ${jira[c.name].status}`] })));
  // The request's own words, used only to order the records. Description first, summary if it is empty.
  const requestText = await issueRead;
  const workItems = await workItemRecords(ledger, r, requestText, exclude);
  // Whiteboards and databases the custodians created or contributed to (card #3) and messages that mention their work
  // items (card S1) join the records to decide.
  // by: who pressed the button, on the run, which ledgerHash never reads (the search declaration names them).
  return { done: true, ...(await save(context, { ...mergeRun(ledger, { ...r.run, ...ranBy(context) }, [...r.candidates, ...formCandidates(r.run.forms), ...mailCandidates(r.run.mail), ...workItems]), requestText })) };
}

// Search and rerun both drop the app's own search record pages (src/retrieval/candidates.js).
const ownLogPageIds = candidates => logPageIdsIn(candidates, k => kv.get(ledgerKey(k)));

// The work item is a record too (card T1, src/retrieval/workitems.js). From the rows the search already has, the
// work items whose summary shares words with the request are read as the clerk (summary, dates, how many comments,
// the attachment list) and join the records to decide, in their own group. The rest are only counted. Only here:
// the benchmark resolvers never list work items, so the published numbers count what they always counted.
async function workItemRecords(ledger, r, requestText, exclude) {
  // The request's own project is the records service project setup built or picked: its work items are requests.
  const requestProject = ledger.requestKey.slice(0, ledger.requestKey.lastIndexOf('-'));
  const picked = pickWorkItems({ graphItems: r.graphItems, candidates: r.candidates, requestText: requestText || ledger.requestText || '', keywordPhrase: ledger.scope.keywordPhrase, exclude, requestProject });
  const details = new Map();
  for (let k = 0; k < picked.listed.length; k += 5) await Promise.all(picked.listed.slice(k, k + 5).map(async w => {
    const issue = await rest('jira', 'GET', route`/rest/api/3/issue/${w.key}?fields=summary,created,updated,comment,attachment,assignee,reporter`).catch(() => ({ ok: false }));
    details.set(w.key, issue.ok ? issue.json?.fields ?? null : null);
  }));
  const made = workItemCandidates(picked.listed, details, ledger.scope);
  r.run.coverage.workItemRecords = { listed: made.candidates.length, rest: picked.rest, unreadable: made.unreadable, outOfWindow: made.outOfWindow,
    ...(picked.requests ? { requests: picked.requests, project: requestProject } : {}) };
  log('work-item-records', { ...r.run.coverage.workItemRecords, total: picked.total, files: made.files.length });
  return [...made.candidates, ...made.files];
}

// The request's own words: the description, or the summary if it is empty; '' if the read fails. They order the
// records and are the REQUEST block every draft reads, so every search that saves records saves them too.
const readRequestText = context => rest('jira', 'GET', route`/rest/api/3/issue/${issueKeyOf(context)}?fields=summary,description`)
  .then(issue => adfText(issue.json?.fields?.description) || issue.json?.fields?.summary || '').catch(() => '');

// How many of the pages Build made are in Confluence's search index, for this user? Before Build there are none to ask about,
// and storing that keeps a later Build from making this search look like one an earlier version ran.
async function checkIndex() {
  const ids = builtPageIds(await seedState());
  if (!ids.length) return { index: { of: 0, found: 0 }, pages: [] };
  return checkAndRead(ids, () => rest('confluence', 'GET', route`/wiki/rest/api/search?cql=${indexCheckCql(ids)}&limit=100`), id => rest('confluence', 'GET', route`/wiki/api/v2/pages/${id}`),
    missing => rest('confluence', 'GET', route`/wiki/api/v2/pages?id=${missing.join(',')}&body-format=storage&limit=100`));
}

resolver.define('keywordSearch', async ({ context }) => {
  const key = ledgerKey(issueKeyOf(context));
  const ledger = await kv.get(key);
  if (sealedError(ledger)) return { ...(await view(context, ledger)), error: sealedError(ledger) };
  if (!ledger?.scope?.keywordPhrase) return { error: 'Add a keyword phrase to the scope first.' };
  const cql = keywordCql(ledger.scope.keywordPhrase);
  // A keyword-only search starts drafting too (JUDGES More to try 3), so it saves the request text as well.
  const textRead = readRequestText(context);
  // Before the search, so a page indexed in between is called missing and not a page the keywords didn't match.
  const { index, pages } = await checkIndex();
  const r = await rest('confluence', 'GET', route`/wiki/rest/api/search?cql=${cql}&limit=100`);
  if (!r.ok) return { ...(await view(context, ledger)), error: `Keyword search failed (${r.status}).` };
  const hits = (r.json.results || []).filter(x => x.content?.id && !isLogPageTitle(x.content.title)).map(x => ({
    pageAri: `ari:cloud:confluence:${context.cloudId}:page/${x.content.id}`, pageId: x.content.id, title: x.content.title,
    webUrl: `${r.json._links?.base || ''}${x.content._links?.webui || x.url || ''}`, lastUpdatedAt: x.lastModified,
  }));
  // Pages Confluence's search didn't list, read directly: counted apart from its own hits.
  const listed = new Set(hits.map(h => String(h.pageId)));
  const direct = pages.filter(p => !listed.has(String(p.id)) && matchesWords(ledger.scope.keywordPhrase, p.title, htmlToText(p.body.storage.value))).map(p => ({
    pageAri: `ari:cloud:confluence:${context.cloudId}:page/${p.id}`, pageId: String(p.id), title: p.title, webUrl: `${r.json._links?.base || ''}${p._links?.webui || ''}`, lastUpdatedAt: p.version?.createdAt, direct: true,
  }));
  if (index.read) { index.direct = direct.length; log('direct-read', index); }
  const requestText = (await textRead) || ledger.requestText || '';
  const moved = await movedOn(context, ledger);
  if (moved) return moved;
  return save(context, { ...mergeKeywordHits(ledger, [...hits, ...direct]), keywordRun: { cql, at: new Date().toISOString(), hits: hits.length, ...(r.json._links?.next && { more: true }), index, ...ranBy(context) }, requestText });
});

// "Who worked on this?" (src/retrieval/people.js): for each keyword hit, the people assigned to or
// reporting the work items that page links, read from the graph as the clerk, with names from Jira.
// Stores the suggestions on the ledger for the panel and the log page. It never searches and never
// changes the scope: the clerk adds a person in the scope form and saves.
resolver.define('suggestCustodians', async ({ context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (!ledger) return { error: 'Start the search first.' };
  if (sealedError(ledger)) return { ...(await view(context, ledger)), error: sealedError(ledger) };
  // Until the two keys are pasted into src/graph/keys.js the step is skipped quietly, so the keyword search looks as before.
  if (!QUERY_KEYS[PEOPLE_QUERIES.assigned] || !QUERY_KEYS[PEOPLE_QUERIES.reported]) return view(context, ledger);
  const hits = Object.values(ledger.records).filter(r => r.keyword).map(r => r.candidate);
  const jobs = hits.slice(0, MAX_TRACED).flatMap(page => Object.entries(PEOPLE_QUERIES).map(([relation, opName]) => ({ page, relation, opName })));
  const traced = new Array(jobs.length);
  // A busy graph is waited out longer here while the queries are few, since one round of five takes the waits only once.
  const waits = jobs.length <= 5 ? [1000, 3000, 5000, 6000] : jobs.length <= 10 ? [1000, 3000, 4000] : undefined;
  let next = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let k = next++; k < jobs.length; k = next++) {
      const { page, relation, opName } = jobs[k];
      const r = await paginate(tg, `custom:${opName}`, CUSTOM_QUERY, { queryKey: QUERY_KEYS[opName], queryParams: { pageAri: page.pageAri } }, 'customQuery', undefined, undefined, waits);
      traced[k] = { page: { pageAri: page.pageAri, title: page.title }, relation, opName, nodes: r.rows, errors: r.errors };
    }
  }));
  // Refused on the server: the panel traces the same pages from the clerk's browser (saveBrowserSuggestions).
  if (refused(traced.map(t => t.errors))) return { graphRefused: true, jobs: jobs.map(j => ({ page: { pageAri: j.page.pageAri, title: j.page.title }, relation: j.relation, opName: j.opName, queryKey: QUERY_KEYS[j.opName] })) };
  return finishSuggestions(context, ledger, hits, traced);
});

resolver.define('saveBrowserSuggestions', async ({ payload, context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (!ledger) return { error: 'Start the search first.' };
  if (sealedError(ledger)) return { ...(await view(context, ledger)), error: sealedError(ledger) };
  const hits = Object.values(ledger.records).filter(r => r.keyword).map(r => r.candidate);
  return finishSuggestions(context, ledger, hits, keepTraced(payload?.traced, hits.slice(0, MAX_TRACED).map(h => h.pageAri)), 'browser');
});

async function finishSuggestions(context, ledger, hits, traced, via) {
  // Only people, only active: an app or automation account is counted, never offered.
  // Kept simple: at most 200 people looked up, 10 at a time; past that the rest are left unnamed (never offered).
  const ids = accountIds(traced).slice(0, 200), names = {};
  for (let k = 0; k < ids.length; k += 10) await Promise.all(ids.slice(k, k + 10).map(async id => {
    const u = await rest('jira', 'GET', route`/rest/api/3/user?accountId=${id}`);
    names[id] = u.ok && u.json?.accountType === 'atlassian' && u.json.active !== false ? u.json.displayName : null;
  }));
  const suggestions = {
    at: new Date().toISOString(), hits: hits.length, traced: Math.min(hits.length, MAX_TRACED),
    queries: traced.map(t => ({ opName: t.opName, page: t.page.title, params: { pageAri: t.page.pageAri }, rows: t.nodes.length, errors: t.errors })),
    ...suggestPeople(traced, names, ledger.scope),
    ...(via ? { via } : {}),
  };
  return save(context, { ...ledger, suggestions });
}

// relevance and disclosure together: a drafted withholding the clerk changed and saved (the panel's Change), as one
// hand decision, responsive and withheld, so neither half lands alone. With release true it is the other way out of a
// drafted KRS 61.878(1)(a) withholding (card T4): responsive, and released with the ticked phrases redacted.
resolver.define('decide', withLedger((l, { pageAri, relevance, disclosure }) =>
  relevance && disclosure ? setDisclosure(setRelevance(l, pageAri, true, relevance.reason), pageAri, disclosure.release === true, disclosure.exemptionId, disclosure.explanation, disclosure.release === true ? disclosure.redactions : [], false)
  : relevance ? setRelevance(l, pageAri, relevance.responsive, relevance.reason)
    : disclosure ? setDisclosure(l, pageAri, disclosure.release, disclosure.exemptionId, disclosure.explanation, disclosure.redactions, disclosure.byHand === true)
      : clearDisclosure(l, pageAri)));

// Drafted decisions (src/drafts/run.js): after a search the panel calls this in a loop until done, as it does
// search. A few records a call, saved as it goes; a hand decision made meanwhile wins. redraft: one pageAri whose
// draft is cleared and made again (a stale one, say). Drafts never touch the ledger.
resolver.define('draft', async ({ payload, context }) => {
  const issueKey = issueKeyOf(context), p = payload || {};
  let r;
  try {
    r = await draftStep({ issueKey, restart: p.restart === true, redraft: typeof p.redraft === 'string' ? p.redraft : null, budgetMs: 18000 });
  } catch (e) {
    log('draft-error', { message: e.message });
    r = { done: true, progress: null, error: `Drafting stopped: ${e.message}` };
  }
  // draftStep reads the ledger itself and does nothing without one, so it isn't read here first: one read of the
  // ledger fewer on every call of the drafting loop. Read after, for decisions made while the model answered.
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  return { ...r, ...(await view(context, ledger)) };
});

// Agree on one draft. The record is read again as the clerk and the draft checked against it first (a page edited
// since the draft is marked stale, not accepted); then it is written through setRelevance and setDisclosure with
// drafted = { model, at }.
resolver.define('acceptDraft', async args => {
  const issueKey = issueKeyOf(args.context);
  // Card T4: suggested phrases the clerk ticked ride on the Agree, with how the exemption applies. Never logged.
  const redact = { redactions: cleanPhrases(Array.isArray(args.payload?.redactions) ? args.payload.redactions : []), explanation: args.payload?.explanation, unredacted: args.payload?.unredacted === true };
  // Phrases kept as suggestions for this record: a release with none ticked then needs unredacted (acceptPlan).
  redact.suggested = (await kv.get(suggestKey(issueKey)))?.byAri?.[args.payload?.pageAri]?.suggestions?.length || 0;
  const r = await recheckForAccept({ issueKey, pageAri: args.payload?.pageAri, phrases: redact.redactions });
  if (r.error) {
    const ledger = await kv.get(ledgerKey(issueKey));
    return ledger ? { ...(await view(args.context, ledger)), error: r.error } : { error: r.error };
  }
  return withLedger((l, { pageAri }) => acceptDraft(l, r.drafts, pageAri, redact))(args); // the drafts the recheck just read, not read again
});

// Suggested redactions (card T4, src/suggest/run.js): one record read as the clerk, one model call, each phrase kept
// only if code finds it in the record word for word. The answer goes to the clerk's panel. suggestFor keeps it in KV
// by record version so a panel opened again makes no model call, and respond deletes it. The log line holds counts
// and never a phrase.
resolver.define('suggestRedactions', async ({ payload, context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (ledger && !isKentucky(jurisdictionOf(ledger))) return { error: 'Redaction suggestions are built on KRS 61.878(1)(a), so they run only on Kentucky requests.' };
  const r = await suggestFor({ issueKey: issueKeyOf(context), pageAri: payload?.pageAri });
  if (r.error) return { error: r.error };
  log('suggest-redactions', r.stats);
  return { suggestions: r.suggestions, cut: r.cut, ...(r.note ? { note: r.note } : {}) };
});

// The rows whose lists are already kept, all in one call when the panel opens: one ledger read where asking row by
// row read it once per row (keptFor). No model call. The log line holds two counts.
resolver.define('keptRedactions', async ({ payload, context }) => {
  const r = await keptFor({ issueKey: issueKeyOf(context), pageAris: payload?.pageAris });
  log('suggest-kept', r.stats);
  return { byAri: r.byAri };
});

// Agree with a decision sent on an earlier request (card S2, src/ledger/decided.js). The page's newest version is
// read again first, as the clerk, so a page edited since the panel loaded is refused, not carried. opened: the panel
// had the earlier withholding open; a withholding is refused without it. Written through setRelevance and
// setDisclosure with carried = { from, sentAt, version }.
resolver.define('agreeEarlier', async args => {
  const issueKey = issueKeyOf(args.context), { pageAri, opened } = args.payload || {};
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  const earlier = earlierFor(ledger, await kv.get(DECIDED_KEY));
  const pageId = earlier[pageAri] && ledger.records[pageAri]?.candidate.pageId;
  const versions = {};
  if (pageId) {
    const r = await rest('confluence', 'GET', route`/wiki/api/v2/pages/${pageId}/versions?limit=1&sort=-modified-date`);
    const newest = r.ok ? r.json?.results?.[0] : null;
    if (newest) versions[pageAri] = { latest: { number: newest.number, createdAt: newest.createdAt } };
  }
  const facts = decidedFacts(ledger, earlier, versions);
  return withLedger(l => carryDecision(l, facts[pageAri], pageAri, { opened: opened === true }))(args);
});

// Bulk accept (src/drafts/bucket.js): every undecided not-responsive draft the rule trusts, each re-read as the clerk
// first. Off (BULK_ACCEPT false) until the eval shows the rule safe. Skipped records are named in a line, not accepted.
resolver.define('acceptConfident', async args => {
  if (!BULK_ACCEPT) return { error: 'Bulk accept is off.' };
  const issueKey = issueKeyOf(args.context);
  const { aris, skipped } = await recheckConfident({ issueKey });
  const drafts = await kv.get(draftsKey(issueKey));
  const r = await withLedger(l => acceptConfident(l, drafts, aris))(args);
  return skipped && !r.error ? { ...r, notice: bulkSkippedLine(skipped) } : r;
});

// "Draft the whole response": the letter as it would go out if every acceptable draft were agreed to. Built in
// memory from the ledger and the drafts and never saved. The released files are built as the send builds them
// (fetched as the clerk, not uploaded) so each gets the same SHA-256 line; no status link yet, so that line is left
// out. withheld: the drafted withholdings, each agreed on its own.
resolver.define('letterPreview', async ({ context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  const drafts = await kv.get(draftsKey(issueKey));
  const applied = applyDrafts(ledger, drafts);
  const today = localDate(new Date().toISOString());
  // A slow or failed read leaves the SHA-256 lines out (filesLeftOut); the send reads again and says why. Logs counts only.
  const { files, leftOut, status } = await previewFingerprints(() => releasedFiles(applied, today));
  if (leftOut) log('preview-files', { released: releasedRecords(applied).length, leftOut, status });
  const letter = renderLetter(applied, { agency: agencyFor(applied), today, files, statusUrl: null });
  return { letter, filesLeftOut: !!leftOut, undecided: Object.values(applied.records).filter(r => !r.relevance).length, withheld: draftedWithholds(ledger, drafts) };
});

// How many times each phrase appears in the page right now, read as the clerk. A count for the panel
// only: nothing is stored, and the send counts again and stops on a zero.
resolver.define('markRest', withLedger((l, { reason }) => markRestNotResponsive(l, reason)));
resolver.define('markSelected', withLedger((l, { pageAris, reason }) => markSelectedNotResponsive(l, pageAris, reason)));

// The search lead ledger (src/ledger/leads.js): the clerk's disposition for each lead. No agent action reaches these.
const withLeadLedger = fn => async ({ payload, context }) => {
  const issueKey = issueKeyOf(context), ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  if (stale(ledger, payload)) return { ...(await view(context, ledger)), error: STALE_LINE };
  try { return await save(context, fn(ledger, payload || {}, context.accountId, await blindFor(issueKey, ledger))); }
  catch (e) { return { ...(await view(context, ledger)), error: e.message }; }
};
resolver.define('acknowledgeIncomplete', withLeadLedger((l, p, by) => acknowledgeIncomplete(l, by)));
resolver.define('setForeseeableHarm', withLedger((l, { pageAri, text }) => setForeseeableHarm(l, pageAri, text)));
resolver.define('confirmPhrases', withLeadLedger((l, p, by) => confirmPhrases(l, by)));
resolver.define('disposeLead', withLeadLedger((l, { id, kind, note }, by) => setDisposition(l, id, kind, note, by)));
resolver.define('clearLead', withLeadLedger((l, { id }) => clearDisposition(l, id)));
resolver.define('markLeadsOutOfScope', withLeadLedger((l, { reason }, by, blind) => markOpenLeadsOutOfScope(l, blind, reason, by)));

resolver.define('redactionPreview', async ({ payload, context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  const rec = ledger?.records?.[payload?.pageAri];
  if (!rec) return { error: 'Unknown record.' };
  const phrases = cleanPhrases(payload.phrases);
  if (isWorkItem(rec.candidate)) { // card T1: the same count over the work item's text, comments included
    const item = await fetchWorkItem(rec.candidate.workItem.key);
    if (!item) return { error: `Could not read ${rec.candidate.title}.` };
    return { counts: countMatches(item.body, phrases), inTitle: countMatches(rec.candidate.title, phrases).some(n => n > 0) };
  }
  if (isEmail(rec.candidate)) {
    const mail = await fetchEmail(rec.candidate).catch(() => null);
    if (!mail) return { error: `Could not read ${rec.candidate.title}.` };
    return { counts: countMatches(mail.body, phrases), inTitle: countMatches(rec.candidate.title, phrases).some(n => n > 0) };
  }
  const page = await fetchPageBody(rec.candidate.pageId, chosenVersion(ledger, payload.pageAri));
  if (!page) return { error: `Could not read ${rec.candidate.title}.` };
  return { counts: countMatches(htmlToText(page.bodyHtml), phrases), inTitle: countMatches(rec.candidate.title, phrases).some(n => n > 0) };
});

const AGENCY = 'City of Ashford, Kentucky, Public Works IT (fictional)';
// The fictional demo agency, named for the request's law: Kentucky's name is unchanged.
const agencyFor = ledger => isKentucky(jurisdictionOf(ledger)) ? AGENCY : `Ashford Public Works IT (fictional agency, ${jurisdictionOf(ledger).name})`;

// Two presses that read the same ledger would both send. Each first makes a key named for the ledger's rev, which the
// store creates only once, so one goes on and the other answers here. The marker then moves rev on, so a later press
// has its own key. A press that died between its key and its marker would hold that rev: after a minute (a resolver
// gets 25 s) the next press saves the ledger, which moves rev on. Null when this press may go on.
// Kept simple: the keys stay, about 100 bytes a press; no TTL, because Forge may refuse an expired key until it sweeps it.
async function pressTaken(context, issueKey, ledger) {
  const key = `sendlock:${issueKey}:${ledger.rev || 0}`;
  try { await kv.set(key, { at: new Date().toISOString(), by: context.accountId }, { keyPolicy: 'FAIL_IF_EXISTS' }); return null; } catch (e) { log('sendlock', { issueKey, message: e.message }); }
  const [first, now] = await Promise.all([kv.get(key), kv.get(ledgerKey(issueKey))]);
  if (!first) return { ...(await view(context, now)), error: "Silcrow couldn't start this, so nothing was sent. Try again." };
  const died = (now.rev || 0) === (ledger.rev || 0) && Date.now() - Date.parse(first.at) > 60000;
  return died ? { ...(await save(context, now)), error: 'An earlier press stopped before it sent anything. Press it again.' }
    : { ...(await view(context, now)), error: 'Another press got there first, so this one sent nothing. Reload the request in a minute to see how it ended.' };
}

// A call with no answer, or a 5xx, may have taken effect. respond and sendDelayNotice throw on one that posts to the
// requester, which leaves the marker on: the next press is refused, and this press says what to check. An error before
// the marker, or after it came off, passes through.
const unclear = r => !r.ok && !(r.status < 500);
const noAnswer = e => { log('no-answer', { message: e.message }); return { ok: false, status: 'no answer', json: {} }; };
const orUnfinished = fn => async args => {
  try { return await fn(args); } catch (e) {
    const ledger = await kv.get(ledgerKey(issueKeyOf(args.context))), error = unfinishedSend(ledger) || unfinishedDelayNotice(ledger);
    if (!error) throw e;
    log('unfinished', { message: e.message });
    return { ...(await view(args.context, ledger)), error };
  }
};

// Uploads the released pages, writes the production log page, posts the letter as the public reply,
// attaches the files in a second public comment, then resolves the request.
resolver.define('respond', orUnfinished(async ({ payload, context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  if (stale(ledger, payload)) return { ...(await view(context, ledger)), error: STALE_LINE };
  // The clerk's attestation on the search declaration (ATTESTATION_STATEMENT): confirmed in the panel, never an oath.
  if (payload?.attest?.confirmed !== true) return { ...(await view(context, ledger)), error: 'Confirm the statement above Send first: it goes on the search declaration with your name.' };
  // A partial graph search is named in the statement the clerk ticked; a search run since the panel last read it would
  // change that statement, so the clerk reads it again first.
  const graphFailed = graphFailedCount(ledger.runs?.at(-1));
  if (Number(payload.attest.graphFailed || 0) !== graphFailed) return { ...(await view(context, ledger)), error: 'The search changed since you ticked the statement above Send. Read it again and tick it.' };
  const attestation = { accountId: String(context.accountId || ''), role: String(payload.attest.role || '').trim().slice(0, 80) || null, at: new Date().toISOString(), statement: withIncomplete(ATTESTATION_STATEMENT, graphFailed) };
  const check = await gateOf(issueKey, ledger);
  if (!check.ok) return { ...(await view(context, ledger)), error: check.reasons.join(' ') };
  if (ledger.responded) return { ...(await view(context, ledger)), error: 'A response was already sent.' };
  const stuck = unfinishedSend(ledger) || unfinishedDelayNotice(ledger);
  if (stuck) return { ...(await view(context, ledger)), error: stuck };
  const today = localDate(new Date().toISOString());
  const opts = { agency: agencyFor(ledger), today };
  // One log line per step, as it finishes, so a send Forge stops at 25 s still shows which step it was in.
  const t0 = Date.now(), mark = step => log('respond-step', { issueKey, step, ms: Date.now() - t0 });
  // The status link and the log page read-back each have a fallback, so each gets STEP_CAP_MS before the send goes on without it.
  const STEP_CAP_MS = 3000;
  // The log space is checked before anything is uploaded, so a missing space has no side effects.
  const spaceKey = (await kv.get(LOG_SPACE)) || (await seedState())?.target?.spaceKey;
  const space = spaceKey && await rest('confluence', 'GET', route`/wiki/api/v2/spaces?keys=${spaceKey}`);
  const spaceId = space?.json?.results?.[0]?.id;
  if (!spaceId) return { ...(await view(context, ledger)), error: 'No space for the production log. Pick one on the Silcrow setup page.' };

  const taken = await pressTaken(context, issueKey, ledger);
  if (taken) return taken;
  // The marker goes on before the first outward write. Each failure below that leaves nothing out takes it off
  // again; a send that dies part way (the 25 s limit) keeps it, so the next press refuses (unfinishedSend).
  const sending = { at: new Date().toISOString(), by: context.accountId };
  // V19E: the Send marker moves rev on, so a view read before it can't write during or after the send.
  const marked = (ledger.rev || 0) + 1;
  await kv.set(ledgerKey(issueKey), { ...ledger, sending, rev: marked });
  // Each page this send writes is noted on sending as soon as it exists, so a stop at the 25 s limit can't leave one
  // that later searches list as a record. A stop below keeps them as unsentPages (keepUnsentPages in state.js).
  // out: the letter and the files, once posted, for unfinishedSend.
  const made = [], out = {};
  const noteMade = () => kv.set(ledgerKey(issueKey), { ...ledger, sending: { ...sending, pageIds: [...made], ...out }, rev: marked }).catch(e => log('sending-pages-error', { message: e.message }));
  const stop = async error => { const kept = { ...keepUnsentPages(ledger, made), rev: marked }; await kv.set(ledgerKey(issueKey), kept); return { ...(await view(context, kept)), error }; };
  let uploaded;
  try { uploaded = await uploadReleased(ledger, today, files => stopOnPhrases(ledger, files, renderLetter(ledger, opts))); } catch (e) { if (e.places) ledger.phraseStop = { places: e.places, at: sending.at }; return stop(e.message); }
  mark('uploaded');
  // The no-login status link (src/status/) doesn't depend on the page, so it is made alongside it. A failure must not
  // block the letter, so it falls back to none.
  const [page, statusUrl] = await Promise.all([rest('confluence', 'POST', route`/wiki/api/v2/pages`, {
    spaceId, status: 'current', title: logPageTitle(issueKey, new Date().toISOString()),
    body: { representation: 'storage', value: renderLogPage(ledger, { ...opts, redacted: uploaded.redacted, files: uploaded.files, versions: (v => (v?.received === ledger.received ? v.byAri : null))(await kv.get(versionsKey(issueKey))), blindSpot: await blindFor(issueKey, ledger) }) },
  }), capAt(statusLinkFor(issueKey).catch(() => null), STEP_CAP_MS, null, () => mark('capped: status link'))]);
  mark('log page');
  if (!page.ok) return stop(`The production log page was not created (${page.status}). Nothing was sent.`);
  made.push(String(page.json.id));
  const logPageUrl = `${page.json._links?.base || ''}${page.json._links?.webui || ''}`;
  // Read the page back as Confluence stored it, so "Check the record" compares like with like. If the read
  // fails, the check falls back to the version and the hash on the page.
  // The search declaration page is written alongside the read-back, so the send waits for one call, not two.
  const [back, declaration] = await Promise.all([
    capAt(rest('confluence', 'GET', route`/wiki/api/v2/pages/${page.json.id}?body-format=storage`), STEP_CAP_MS, { ok: false }, () => mark('capped: read-back')),
    writeDeclaration(ledger, spaceId, issueKey, today, attestation, page.json._links?.base),
    noteMade(),
  ]);
  if (declaration) made.push(String(declaration.pageId));
  mark('declaration');
  const backBody = back.ok ? back.json.body?.storage?.value : null;
  const record = {
    logPageId: page.json.id, logPageVersion: (back.ok && back.json.version?.number) || page.json.version?.number || 1,
    logPageSha256: typeof backBody === 'string' ? sha256(backBody) : null, ledgerHash: ledgerHash(ledger), files: uploaded.files,
    ...(declaration ? { declaration } : {}),
  };

  // Jira platform comment with ADF, marked public for the customer (the service desk API would
  // parse the letter as wiki markup and turn "(i)" into an icon).
  const letter = renderLetter(ledger, { ...opts, files: uploaded.files, statusUrl, declarationUrl: declaration?.url || null });
  const [reply] = await Promise.all([rest('jira', 'POST', route`/rest/api/3/issue/${issueKey}/comment`, {
    body: toAdf(letter), properties: [{ key: 'sd.public.comment', value: { internal: false } }],
  }), declaration ? noteMade() : null]);
  if (unclear(reply)) throw new Error(`letter: ${reply.status}`);
  if (!reply.ok) return stop(`The letter was not posted (${reply.status}). The log page exists: ${logPageUrl}`);
  mark('letter');

  Object.assign(out, { letter: reply.json.id, files: uploaded.files.map(f => f.name) });
  const [, attached] = await Promise.all([noteMade(), attachUploaded(issueKey, uploaded.ids, attachmentComment(ledger)).catch(noAnswer)]);
  mark('attached');
  if (attached.ok) out.attached = true;
  const [resolved] = attached.ok ? await Promise.all([resolveIssue(issueKey).catch(e => ({ ok: false, note: `Jira didn't answer (${e.message}). If the request is still open, press Resolve request.` })), noteMade()])
    : [{ ok: false, note: unclear(attached) ? `The letter was posted, but Jira didn't confirm its files (${attached.status}). Not resolved. Check that these files are on the request: ${out.files.join(', ')}. Attach any that are missing, then press Resolve request.${originalsLine(ledger)}`
      : `The letter was posted but the files were not attached (${attached.status}). Not resolved. Attach the released records by hand, then press Resolve request.${originalsLine(ledger)}` }];
  mark('resolved');
  const ownTasks = await ownTaskKeys(ledger, false);
  const responded = { at: new Date().toISOString(), logPageUrl, commentId: reply.json.id, resolved: resolved.ok, resolveNote: resolved.note, ...record, attestation };
  // The search behind this response, sealed for "Rerun the search" (src/ledger/rerun.js). Top level, outside ledgerHash.
  const next = { ...ledger, phraseStop: undefined, responded, sealedSearch: sealOf(ledger, QUERY_KEYS, ownTasks) };
  // What follows only records the send; none of it depends on the rest, so it runs together. A failure in one never
  // undoes the sent response.
  await Promise.all([
    (async () => {
      if (await kv.get(PUBLIC_ON)) {
        // A failed public row never undoes a sent response. Requests sent while the log was off are not added.
        try { await kv.set(PUBLIC_ROWS, addRow(await kv.get(PUBLIC_ROWS), publicRow(next))); } catch (e) { log('publiclog-error', { message: e.message }); }
        // The open exhibit: only for a request the seeder created (decided from seed:state here, never from input). Latest only.
        // The declaration stays off the public log: the exhibit's letter drops the line that links it.
        try { const ex = exhibitFor(await seedState(), next, withoutDeclarationLine(letter), CORPUS_PEOPLE); if (ex) await kv.set(PUBLIC_EXHIBIT, ex); } catch (e) { log('publiclog-error', { message: e.message }); }
      }
    })(),
    (async () => {
      // Decided before (card S2): this send's releases and withholdings, by page id and version, for the next request
      // that finds the same pages. A failed write never undoes a sent response.
      try {
        const vs = await kv.get(versionsKey(issueKey));
        const entries = decidedEntries(next, vs?.received === ledger.received ? vs.byAri : null);
        if (Object.keys(entries).length) await kv.set(DECIDED_KEY, mergeIndex(await kv.get(DECIDED_KEY), entries));
      } catch (e) { log('decided-index-error', { message: e.message }); }
    })(),
    tagLogPage(record.logPageId, issueKey),
    // Suggested redactions kept for the panel (card T4) are personal details with no use after the send.
    dropKept(issueKey).catch(e => log('suggest-delete-error', { message: e.message })),
  ]);
  mark('recorded');
  return save(context, { ...next, rev: marked });
}));

// Answered before (card S1): after a send, the letter goes into the graph as a message tied to the work items on the
// paths of the records it names, through the app's connector (src/connector/objects.js, buildLetterRequests). Separate
// from respond, which already runs close to the 25 s limit; the panel calls it when it shows a sent request. Only while
// the connector is connected, and only when the letter names a record found through a work item; otherwise it skips
// quietly. Subject and work item keys only, never the letter's text. Kept under its own KV key, outside the ledger;
// a result written in an older shape (LETTER_SHAPE) is written again. Never changes the sent response.
resolver.define('letterToGraph', async ({ context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger?.responded) return { error: 'Send the response first.' };
  const [connectionId] = (await kv.get(CONNECTIONS_KEY)) || [];
  if (!connectionId) return { skipped: true };
  const key = `graphletter:${issueKey}`, kept = await kv.get(key);
  if (kept?.sentAt === ledger.responded.at && kept.shape === LETTER_SHAPE && !kept.error) return kept;
  const sentAt = ledger.responded.at, sentOn = localDate(sentAt);
  const workItemKeys = letterWorkItems(ledger);
  if (!workItemKeys.length) return { skipped: true };
  const results = [];
  try {
    const requests = buildLetterRequests(connectionId, { requestKey: issueKey, sentAt, subject: letterSubject(issueKey, sentOn), workItemKeys, url: ledger.responded.logPageUrl });
    if (!requests.length) throw new Error('The letter was not written to the Teamwork Graph: the search record page has no link. The response itself was sent.');
    for (const request of requests) {
      const r = await twg.setObjects(request);
      results.push({ batch: request.properties.batch, ...setObjectsCounts(r), ...(r?.success === false ? { error: String(r.error ?? '').slice(0, 300) } : {}) });
      if (r?.success === false || setObjectsCounts(r).rejected) throw new Error(`The letter was not written to the Teamwork Graph (${request.properties.batch}). The response itself was sent.`);
    }
  } catch (e) {
    log('letter-graph', { issueKey, results, error: e.message });
    const out = { sentAt, error: /^The letter/.test(e.message) ? e.message : 'The letter was not written to the Teamwork Graph. The response itself was sent.' };
    await kv.set(key, out);
    return out;
  }
  log('letter-graph', { issueKey, workItems: workItemKeys.length, results });
  const out = { sentAt, shape: LETTER_SHAPE, writtenAt: new Date().toISOString(), workItemKeys, results };
  await kv.set(key, out);
  return out;
});

// The Confluence banner (confluence:pageBanner) loads only on pages with this content property, so it never
// runs on anyone's other pages. A property doesn't change the page version Check the record compares. Never fails a send.
const LOG_PROP = 'responsive-log';

// Who ran a search: the account that pressed the button, stored on the run (outside ledgerHash, like decidedBy).
const ranBy = context => (context?.accountId ? { by: String(context.accountId) } : {});
// The display names of the accounts that ran this request's searches, for the declaration. Usually one person. A failed
// lookup leaves the name out, and the declaration then says "run as the clerk" for that run.
async function searcherNames(ledger, more = []) {
  const ids = [...new Set([...(ledger.runs || []).map(r => r.by), ledger.keywordRun?.by,
    ...Object.values(ledger.leadDispositions || {}).map(d => d.by), ...more].filter(Boolean))].slice(0, 10);
  const names = await Promise.all(ids.map(id => rest('jira', 'GET', route`/rest/api/3/user?accountId=${id}`).then(u => (u.ok && u.json?.displayName) || null).catch(() => null)));
  return Object.fromEntries(ids.map((id, n) => [id, names[n]]).filter(([, n]) => n));
}
// The search declaration (src/ledger/declaration.js): the search record restated as courts judge an adequate search,
// on its own Confluence page with its own hash. It names the request's own law (src/clock/law.js). Returns
// { pageId, url, sha256 } or null. Never fails a send: a send without one simply has no declaration line in the letter.
async function writeDeclaration(ledger, spaceId, issueKey, today, attestation, wikiBase) {
  try {
    const j = jurisdictionOf(ledger);
    const [people, blind] = await Promise.all([searcherNames(ledger, [attestation?.accountId]), blindFor(issueKey, ledger)]);
    const facts = declarationFacts(ledger, { jurisdiction: j, due: dueOf(ledger), sentOn: today, exemptions: exemptionsFor(j), people,
      leads: leadsOf(ledger, blind), siteUrl: String(wikiBase || '').replace(/\/wiki\/?$/, ''),
      attestation: attestation && { name: people[attestation.accountId] || null, role: attestation.role, at: attestation.at, statement: attestation.statement } });
    const page = await rest('confluence', 'POST', route`/wiki/api/v2/pages`, {
      spaceId, status: 'current', title: declarationTitle(issueKey, new Date().toISOString()),
      body: { representation: 'storage', value: renderDeclaration(facts, { agency: AGENCY }) },
    });
    if (!page.ok) { log('declaration-error', { status: page.status }); return null; }
    return { pageId: page.json.id, url: `${page.json._links?.base || ''}${page.json._links?.webui || ''}`, sha256: declarationHash(facts) };
  } catch (e) { log('declaration-error', { message: e.message }); return null; }
}

async function tagLogPage(id, issueKey) {
  try { await rest('confluence', 'POST', route`/wiki/api/v2/pages/${id}/properties`, { key: LOG_PROP, value: { issueKey } }); } catch (e) { log('logprop-error', { message: e.message }); }
}

// Moves the request to its resolved status. Returns a note the clerk can read when it fails.
async function resolveIssue(issueKey) {
  // Set "Done" when the site has it (setup adds it on a site with no resolutions), else the bare move.
  const [transitions, resolutions] = await Promise.all([
    rest('jira', 'GET', route`/rest/api/3/issue/${issueKey}/transitions`),
    rest('jira', 'GET', route`/rest/api/3/resolution/search?maxResults=50`),
  ]);
  const list = transitions.json.transitions || [];
  // Prefer a transition named like "Resolve" (CANCELED and CLOSED are also done-category statuses).
  const toDone = list.filter(t => t.to?.statusCategory?.key === 'done' && !/cancel/i.test(`${t.name} ${t.to?.name}`));
  const done = toDone.find(t => /resolv/i.test(`${t.name} ${t.to?.name}`)) || toDone[0];
  if (!done) return { ok: false, note: `No resolving transition available (${transitions.status}). Offered: ${list.map(t => `${t.name} to ${t.to?.name} [${t.to?.statusCategory?.key}]`).join('; ') || 'none'}.` };
  const tries = [];
  for (const body of transitionBodies(done.id, resolutions.ok ? resolutions.json?.values : [])) {
    const r = await rest('jira', 'POST', route`/rest/api/3/issue/${issueKey}/transitions`, body);
    if (r.ok) return { ok: true, note: `Resolved with "${done.name}".` };
    tries.push(`${r.status} ${JSON.stringify(r.json?.errorMessages || r.json?.errors || r.json).slice(0, 200)}`);
  }
  return { ok: false, note: `"${done.name}" was refused: ${tries.join(' | ')}` };
}

// The clerk checked the request after an unfinished send (unfinishedSend) and wants to send again.
resolver.define('clearSending', withLedger(l => clearSending(l)));

resolver.define('resolve', withLedgerAsync(async l => {
  if (!l.responded) throw new Error('Send the response first.');
  const r = await resolveIssue(l.requestKey);
  return { ...l, responded: { ...l.responded, resolved: r.ok, resolveNote: r.note } };
}));

// "Check the record" (src/ledger/verify.js): re-reads the stored ledger, the log page and the files on the
// request, as the clerk, and says whether each still matches what was sent. Reads only; never repairs.
resolver.define('verifyRecord', async ({ context }) => verifyFor(issueKeyOf(context)));

// given: the ledger when the caller has just read it (logBanner), so a log page view reads it once, not twice.
async function verifyFor(issueKey, given = null) {
  const ledger = given ?? await kv.get(ledgerKey(issueKey));
  if (!ledger?.responded) return { error: 'Send the response first.' };
  const { pageRead, ...check } = await readCheck(issueKey, ledger, rest);
  if (pageRead) await tagLogPage(ledger.responded.logPageId, issueKey); // log pages written before the banner existed get the property on their first check
  return check;
}

// The banner on Confluence pages (src/frontend/banner.jsx). Shows only on a log page the app wrote, found by
// its title and confirmed against the request's stored logPageId, and runs the same check as the panel.
// Kept simple: one page read per Confluence page view, as the viewer; cache by page version if views get heavy.
resolver.define('logBanner', async ({ context }) => {
  const id = String(context.extension?.content?.id || '');
  if (!/^\d+$/.test(id)) return { show: false };
  const pg = await rest('confluence', 'GET', route`/wiki/api/v2/pages/${id}`);
  const issueKey = pg.ok ? logPageIssueKey(pg.json.title) : null;
  if (!issueKey) return { show: false };
  const ledger = await kv.get(ledgerKey(issueKey));
  if (String(ledger?.responded?.logPageId || '') !== id) return { show: false };
  return { show: true, issueKey, ...(await verifyFor(issueKey, ledger)) };
});

// "Restore the page the app wrote" after Check the record found the log page edited (src/ledger/tamper.js): publishes
// the version the app wrote as a new version, as the clerk. Only on the clerk's confirmed press; the edit stays in history.
resolver.define('restoreLogPage', async ({ context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  const id = ledger?.responded?.logPageId;
  if (!id || !ledger.responded.ledgerHash) return { error: 'Send the response first.' };
  return restoreLogPage(ledger.responded, {
    read: v => rest('confluence', 'GET', v == null ? route`/wiki/api/v2/pages/${id}?body-format=storage` : route`/wiki/api/v2/pages/${id}?body-format=storage&version=${v}`),
    write: body => rest('confluence', 'PUT', route`/wiki/api/v2/pages/${id}`, body),
  });
});

// The Delay form's save (src/ledger/delaynotice.js): a ground is required, and nothing changes once a notice or response is out.
// The clerk's closure, toll and extension days on this request's clock (src/ledger/clockevents.js).
resolver.define('addClockEvent', withLedger((l, { event }) => addClockEvent(l, event)));
resolver.define('removeClockEvent', withLedger((l, { index }) => removeClockEvent(l, index)));
resolver.define('setDelay', withLedger((l, { delay }) => setDelayFor(l, delay)));

// "Send delay notice (KRS 61.872(5))" (src/ledger/delaynotice.js): one public reply to the requester, before the
// final response. The delay saved on the form is what the notice says. The marker goes on before the post, so
// a press during a timeout is refused (delayNoticeError) until the clerk checks the request and clears it.
resolver.define('sendDelayNotice', orUnfinished(async ({ payload, context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  if (stale(ledger, payload)) return { ...(await view(context, ledger)), error: STALE_LINE };
  const delay = normalizeDelay(payload?.delay);
  const err = delayNoticeError(ledger, delay);
  if (err) return { ...(await view(context, ledger)), error: err };
  const taken = await pressTaken(context, issueKey, ledger);
  if (taken) return taken;
  const at = new Date().toISOString();
  const marked = (ledger.rev || 0) + 1; // V19E: like the Send marker, the delay-notice marker moves rev on
  await kv.set(ledgerKey(issueKey), { ...ledger, delay, sendingDelay: { at, by: context.accountId }, rev: marked });
  const notice = { at, ground: delay.ground, explanation: delay.explanation, availableOn: delay.availableOn };
  const statusUrl = await statusLinkFor(issueKey).catch(() => null); // same token the letter will reuse
  const reply = await rest('jira', 'POST', route`/rest/api/3/issue/${issueKey}/comment`, {
    body: toAdf([delayNoticeText({ ...ledger, delay, delayNotice: notice }, agencyFor(ledger)), statusUrl && `Track this request without signing in: ${statusUrl}`].filter(Boolean).join('\n\n')), properties: [{ key: 'sd.public.comment', value: { internal: false } }],
  });
  if (unclear(reply)) throw new Error(`delay notice: ${reply.status}`);
  if (!reply.ok) {
    await kv.set(ledgerKey(issueKey), { ...ledger, rev: marked });
    return { ...(await view(context, { ...ledger, rev: marked })), error: `The delay notice was not posted (${reply.status}). Nothing was sent.` };
  }
  return save(context, { ...ledger, delay, delayNotice: { ...notice, commentId: reply.json.id }, rev: marked });
}));

// The clerk checked the request after an unfinished delay notice and wants to clear the marker.
resolver.define('clearDelayNotice', withLedger(l => clearDelayNoticeSending(l)));

// "Mark delayed records delivered" (src/ledger/docket.js). Top-level field, outside ledgerHash.
resolver.define('markDelivered', async ({ context }) => {
  const ledger = await kv.get(ledgerKey(issueKeyOf(context)));
  if (!ledger) return { error: 'Start the search first.' };
  try { return await save(context, markDelivered(ledger, context.accountId, new Date().toISOString())); }
  catch (e) { return { ...(await view(context, ledger)), error: e.message }; }
});

// "Draft appeal response" (src/ledger/appeal.js): an internal note on the request for the agency to review.
// The requester cannot see it, and nothing goes to the Attorney General from here.
resolver.define('draftAppeal', async ({ context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  if (!isKentucky(jurisdictionOf(ledger))) return { ...(await view(context, ledger)), error: 'The appeal note answers a Kentucky Attorney General appeal, so it is built only for Kentucky requests.' };
  let text;
  try { text = renderAppeal(ledger); } catch (e) { return { ...(await view(context, ledger)), error: e.message }; }
  const note = await rest('jira', 'POST', route`/rest/api/3/issue/${issueKey}/comment`, {
    body: toAdf(text), properties: [{ key: 'sd.public.comment', value: { internal: true } }],
  });
  const v = await view(context, ledger);
  return note.ok
    ? { ...v, notice: 'Internal note posted on the request. The requester cannot see it.' }
    : { ...v, error: `The note was not posted (${note.status}). Nothing was sent.` };
});

// "Rerun the search" (src/ledger/rerun.js): on a sent request, the same graph search again, with the scope and query
// keys sealed at send time, through runSearch and the browser fallback exactly as search does. The result is kept
// under its own KV key; the ledger, its hash and the responded record never change. op 'read' returns the kept
// result, 'run' reruns or resumes (payload.browser: a run from the clerk's browser after a refusal), 'note' posts
// the kept result as an internal comment, which needs Resolve issues like every other post. Nothing here is public.
// What goes out names only pages the person asking can open now (src/ledger/rerunaccess.js),
// with the decisions made on them (src/ledger/rerunreview.js).
resolver.define('rerun', async ({ payload = {}, context }) => {
  const issueKey = issueKeyOf(context), key = ledgerKey(issueKey), keep = `rerun:${issueKey}`;
  const ledger = await kv.get(key);
  if (!ledger?.responded) return { error: 'Send the response first.' };
  const shown = kept => rerunView({ issueKey, ledger, kept, kv, get: rest, mine });
  if (!payload.op || payload.op === 'read') return { rerun: await shown(await kv.get(keep)) };
  if (payload.op === 'note') {
    const refusal = await writeRefusal(issueKey, mine);
    if (refusal) return { error: refusal };
    const stored = await kv.get(keep);
    if (!stored) return { error: 'Rerun the search first.' };
    const r = await shown(stored);
    const note = await rest('jira', 'POST', route`/rest/api/3/issue/${issueKey}/comment`, {
      body: toAdf(rerunNote(r)), properties: [{ key: 'sd.public.comment', value: { internal: true } }],
    });
    if (!note.ok) return { rerun: r, error: `The note was not posted (${note.status}). Nothing was sent.` };
    const noted = { at: new Date().toISOString(), commentId: note.json.id };
    await kv.set(keep, { ...stored, noted });
    return { rerun: { ...r, noted }, notice: 'Internal note posted on the request. The requester cannot see it.' };
  }
  const sealed = ledger.sealedSearch || sealOf(ledger, QUERY_KEYS, await ownTaskKeys(ledger)); // sent before sealing existed
  if (!sealed.scope?.custodians?.length) return { error: RERUN_NO_GRAPH };
  const changed = changedQueries(sealed, QUERY_KEYS);
  if (changed.length) return { error: rerunChangedLine(changed) };
  // Pages reached from a person are followed again only when the sealed search followed them.
  const scope = { ...sealed.scope, personPages: sealed.queryKeys?.userCreatedPages ? ledger.requestText || '' : undefined, buildPages: await buildPages() };
  let r;
  if (payload.browser) {
    const bad = browserRunError(payload.browser);
    if (bad) return { error: bad };
    r = { candidates: payload.browser.candidates, run: { ...payload.browser.run, via: 'browser' } };
  } else {
    const resumeKey = `${key}:rerun-resume`;
    r = await runSearch(scope, { ...searchDeps(context), exclude: sealed.exclude }, payload.restart ? undefined : await kv.get(resumeKey));
    if (refused(runErrors(r))) { await kv.delete(resumeKey); return { graphRefused: true, scope, exclude: sealed.exclude, cloudId: context.cloudId }; }
    if (!r.done) {
      await kv.set(resumeKey, r.resume);
      return { done: false, progress: { queries: r.resume.queries.length, pending: r.resume.pending.length, phase: r.resume.phase, ...(r.resume.waitUntil > Date.now() ? { busy: true } : {}) } };
    }
    await kv.delete(resumeKey);
  }
  const own = dropOwnPages(r.candidates, await ownLogPageIds(r.candidates));
  const result = { at: r.run.at, sealedAt: sealed.at, failed: r.run.coverage.notSearched.length, ...(r.run.via ? { via: 'browser' } : {}), ...rerunFindings(ledger, own.kept) };
  await kv.set(keep, result);
  return { done: true, rerun: await shown(result) };
});

// A clerk's decision on a page a rerun found (src/ledger/rerunreview.js). Kept apart from the ledger: nothing sent changes.
resolver.define('reviewFind', async ({ payload, context }) => {
  const issueKey = issueKeyOf(context);
  const [ledger, kept] = await Promise.all([kv.get(ledgerKey(issueKey)), kv.get(`rerun:${issueKey}`)]);
  return saveReview({ issueKey, ledger, kept, payload, by: context.accountId, kv, get: rest, mine });
});

// Sending a page marked Needs follow-up to the requester, and the check after a send that didn't finish (same file).
const lateArgs = async ({ payload, context }) => {
  const issueKey = issueKeyOf(context);
  const [ledger, kept] = await Promise.all([kv.get(ledgerKey(issueKey)), kv.get(`rerun:${issueKey}`)]);
  return { issueKey, ledger, kept, payload, by: context.accountId, kv, get: rest, mine };
};
resolver.define('sendFind', async args => sendLate({ ...(await lateArgs(args)), read: fetchPageBody, upload: uploadFiles, attach: attachUploaded }));
resolver.define('checkFind', async args => checkLate(await lateArgs(args)));

// Records docket (src/ledger/docket.js), on the service project's queue page, agents only. Two JQL
// searches as the clerk: requests with an indexed due date (open or answered, for the on-time count),
// and open requests with none yet. Then each one's stored ledger, or for an answered request with nothing owed
// the few fields kept under docket:sent (docketLedgers). It writes nothing but that key.
resolver.define('docket', async ({ context }) => {
  const projectKey = context.extension?.project?.key;
  if (!/^[A-Z][A-Z0-9_]*$/.test(projectKey || '')) return { error: 'Open the docket from a service project.' };
  const fields = ['summary', 'created', 'status'];
  const search = jql => rest('jira', 'POST', route`/rest/api/3/search/jql`, { jql, fields, maxResults: 100 });
  const [withDue, notStarted] = await Promise.all([
    search(`project = ${projectKey} AND responsiveDue is not EMPTY ORDER BY responsiveDue ASC`),
    search(`project = ${projectKey} AND responsiveDue is EMPTY AND statusCategory != Done ORDER BY created ASC`),
  ]);
  if (!withDue.ok || !notStarted.ok) return { error: `The docket search failed (${withDue.status}, ${notStarted.status}).` };
  const issues = [...(withDue.json.issues || []), ...(notStarted.json.issues || [])];
  const ledgers = await docketLedgers(issues.map(i => i.key), kv, ledgerKey);
  // Unstarted tickets count as records requests only in the service project setup built or picked. In
  // any other project (a real help desk) only requests a clerk started a search record on are listed.
  const seeded = await seedState();
  const known = projectKey === seeded?.target?.jsmProjectKey;
  // Kept simple: first 100 of each search; page with nextPageToken when an agency has more open requests.
  const shown = docketRows({ withDue: withDue.json.issues || [], notStarted: known ? notStarted.json.issues || [] : [], ledgers, today: localDate(new Date().toISOString()), site: await siteJurisdiction() });
  // Seeded sample requests are fictional (src/seed/week.js); the docket says so only when one is listed.
  const fictional = new Set([seeded?.sampleRequestKey, ...(seeded?.moreSamples || []), ...(seeded?.weekKeys || [])].filter(Boolean));
  return {
    ...shown,
    jurisdiction: (await siteJurisdiction()).id,
    capped: (withDue.json.issues || []).length >= 100 || (notStarted.json.issues || []).length >= 100,
    fictional: shown.rows.some(r => fictional.has(r.key)),
  };
});

// "Ask custodians" (src/ledger/collect.js): one work item per custodian in the work-items project,
// assigned to them, due a business day before the deadline, linked to the request. Opt-in; the
// response then waits for each answer (canRespond).
resolver.define('askCustodians', async ({ context }) => {
  const issueKey = issueKeyOf(context);
  const ledger = await kv.get(ledgerKey(issueKey));
  if (!ledger) return { error: 'Start the search first.' };
  const fail = async error => ({ ...(await view(context, ledger)), error });
  if (ledger.responded) return fail('A response was already sent.');
  const st = await seedState();
  const projectKey = st?.target?.projectKey || (await setupState()).keys?.jira;
  if (!projectKey) return fail('No work items project to put the tasks in. Build or pick one on the Silcrow setup page.');
  const meta = await rest('jira', 'GET', route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  const type = pickTaskType(meta.json?.issueTypes || meta.json?.values);
  if (!type) return fail(`Could not find a work item type in ${projectKey} (${meta.status}).`);
  const requestUrl = st?.baseUrl ? `${st.baseUrl}/browse/${issueKey}` : null;
  const plans = taskPlans({ requestKey: issueKey, requestUrl, scope: ledger.scope, received: ledger.received, receivedAfterHours: ledger.receivedAfterHours, j: jurisdictionOf(ledger), tasks: ledger.collectionTasks, mailSearched: mailSearchedIn(ledger) });
  const today = localDate(new Date().toISOString());
  const asked = [], problems = [];
  for (const p of plans) {
    const fields = { project: { key: projectKey }, issuetype: { id: type.id }, summary: p.summary, description: toAdf(p.description), assignee: { accountId: p.custodian.accountId } };
    let r = await rest('jira', 'POST', route`/rest/api/3/issue`, { fields: { ...fields, duedate: p.due } });
    if (!r.ok) r = await rest('jira', 'POST', route`/rest/api/3/issue`, { fields }); // Due date not on the create screen; it is in the description
    if (!r.ok) { problems.push(`${p.custodian.name}: the work item was not created (${r.status}).`); continue; }
    // "Relates" is Jira's default link type; a site without it gets a web link to the request instead.
    const link = await rest('jira', 'POST', route`/rest/api/3/issueLink`, { type: { name: 'Relates' }, inwardIssue: { key: issueKey }, outwardIssue: { key: r.json.key } });
    if (!link.ok && requestUrl) await rest('jira', 'POST', route`/rest/api/3/issue/${r.json.key}/remotelink`, { object: { url: requestUrl, title: `Records request ${issueKey}` } });
    asked.push(askedTask(p, r.json.key, today));
  }
  // The index is read before the new tasks are saved, and no index means it is built from Jira by the next search.
  const index = asked.length ? await taskIndex().catch(() => null) : null;
  if (index) await kv.set(TASK_INDEX, [...new Set([...index, ...asked.map(t => t.issueKey)])]).catch(e => log('task-index-error', { message: e.message }));
  const saved = await save(context, { ...ledger, collectionTasks: [...ledger.collectionTasks, ...asked] });
  return problems.length ? { ...saved, error: problems.join(' ') } : saved;
});

// Reads each custodian task's status, the custodian's last comment, and the files attached to it. Each file
// becomes a record for the clerk to decide (src/ledger/collect.js), also on a closed task.
resolver.define('refreshCollection', withLedgerAsync(async l => {
  const read = await Promise.all(l.collectionTasks.map(async t => {
    if (!t.issueKey) return { t, files: [] };
    const r = await rest('jira', 'GET', route`/rest/api/3/issue/${t.issueKey}?fields=status,comment,resolutiondate,attachment`);
    return r.ok ? { t: refreshTask(t, r.json.fields), files: fileCandidates(t, r.json.fields?.attachment) } : { t, files: [] };
  }));
  // A mailbox among them is opened, and its matching emails become the records (src/mail/walk.js).
  const { files, mailboxes, drop } = await openMailboxes(l, read.flatMap(x => x.files), fetchAttachment);
  if (Object.keys(mailboxes).length) log('mailboxes', Object.values(mailboxes).map(({ filename, custodian, attachedBy, ...n }) => n));
  return mergeFiles({ ...l, collectionTasks: mailReadStatus(read.map(x => x.t), mailboxes), ...(l.mailboxes || Object.keys(mailboxes).length ? { mailboxes } : {}) }, files, drop);
}));

// The two reads below show mail nobody has released, so they ask for the same Resolve issues permission as a write, on top
// of the clerk's own access to the attachment. Fails closed (src/authz.js).
const readsMail = fn => async args => ((await writeRefusal(issueKeyOf(args.context), mine)) ? { error: MAILBOX_READ_REFUSED } : fn(args));

// One email as the clerk reads it before deciding: the text a release would send. It answers with the mailbox switch off
// too: an email that is already a record still has to be read and decided.
resolver.define('readEmail', readsMail(async ({ payload, context }) => {
  const c = (await kv.get(ledgerKey(issueKeyOf(context))))?.records?.[payload?.pageAri]?.candidate;
  if (!isEmail(c)) return { error: 'Unknown record.' };
  try { return { body: (await fetchEmail(c)).body }; } catch { return { error: `Could not read ${c.title}.` }; }
}));

// The emails of an opened mailbox that aren't records, by sender, date and subject. Read again each time, as the clerk:
// their text and subjects are never stored. Returns the file record too, for addEmail.
async function restOf(ledger, id) {
  if (!MAILBOX_ON) throw new Error(MAILBOX_OFF);
  const box = ledger?.mailboxes?.[id];
  if (!box?.read) throw new Error('Unknown mailbox.');
  const r = await rest('jira', 'GET', route`/rest/api/3/issue/${box.taskKey}?fields=attachment`);
  const c = fileCandidates({ custodian: { name: box.custodian }, issueKey: box.taskKey }, r.json?.fields?.attachment).find(f => f.file.attachmentId === String(id));
  if (!c) throw new Error(`${box.filename} is not on ${box.taskKey} any more.`);
  const seen = new Set();
  const rest_ = (await fetchMailbox(c)).filter(m => !seen.has(m.sha256) && seen.add(m.sha256)).filter(m => !ledger.records[emailCandidate(c, m, null).pageAri]);
  return { c, messages: rest_ };
}
resolver.define('mailboxRest', readsMail(async ({ payload, context }) => {
  try {
    const { messages } = await restOf(await kv.get(ledgerKey(issueKeyOf(context))), payload?.id);
    return { emails: messages.map(m => ({ n: m.n, subject: m.subject.slice(0, 200), from: m.from.slice(0, 80), date: m.date ? localDate(m.date) : 'no date' })) };
  } catch (e) { return { error: e.message }; }
}));
resolver.define('addEmail', withLedgerAsync(async (l, { id, n }) => {
  if (l.responded || l.sending) throw new Error('A response was already sent.');
  if (Object.keys(l.records).filter(k => k.startsWith(`file:${id}#`)).length >= MAILBOX_MAX_RECORDS) throw new Error(`A mailbox can add at most ${MAILBOX_MAX_RECORDS} records.`);
  const { c, messages } = await restOf(l, id), m = messages.find(x => x.n === n);
  if (!m) throw new Error('That email is already a record.');
  return mergeFiles(l, [emailCandidate(c, m, { by: 'clerk' })]);
}));

// The sample request only: a fictional mailbox (src/mail/sample.js) put on the custodian's task as an ordinary attachment.
// It becomes records through Refresh answers, like any other file.
const sampleMailboxTask = (l, seed, issueKey) => (MAILBOX_ON && !l?.responded && !l?.sending && !Object.values(l?.mailboxes || {}).some(b => b.filename === SAMPLE_MBOX_NAME) && isSeededSample(seed, issueKey) && !isFollowUp(seed, issueKey)
  ? (l?.collectionTasks || []).find(t => t.issueKey && !t.closed)?.issueKey : null) || null;
resolver.define('attachSampleMailbox', async ({ context }) => {
  const issueKey = issueKeyOf(context), [ledger, seed] = await Promise.all([kv.get(ledgerKey(issueKey)), seedState()]);
  const taskKey = sampleMailboxTask(ledger, seed, issueKey), items = seed?.map?.items || {};
  if (!taskKey || !items.W11 || !items.W12) return { error: 'The sample mailbox goes on the sample request, once a custodian is asked.' };
  try { await attachToWorkItem(taskKey, [{ name: SAMPLE_MBOX_NAME, content: Buffer.from(sampleMbox(ref => items[ref].key)), type: 'application/mbox' }]); } catch (e) { return { error: e.message }; }
  return { taskKey };
});

resolver.define('closeCollection', withLedger((l, { issueKey, reason }) => {
  if (l.responded) throw new Error('A response was already sent.');
  return closeTask(l, issueKey, reason, localDate(new Date().toISOString()));
}));

resolver.define('setCollectionTask', withLedger((l, { index, status }) => {
  if (!['Not collected', 'Partly collected', 'Collected', 'None held'].includes(status)) throw new Error('Unknown status.');
  if (l.collectionTasks[index]?.issueKey) throw new Error('A custodian task changes through Refresh or Close, not this list.');
  return { ...l, collectionTasks: l.collectionTasks.map((t, i) => (i === index ? { ...t, status } : t)) };
}));

export const handler = resolver.getDefinitions();

// Workflow rule on the resolve transition: refuses while any record is undecided or no search ran.
// Each refusal stores its time under refusedKey (the setup page's tracker, src/setup/journey.js). Only on a refusal,
// and a failed write never changes the answer.
export async function validator(event) {
  const key = event?.issue?.key;
  const ledger = await kv.get(ledgerKey(key));
  const check = ledger && await gateOf(key, ledger, false);
  if (check?.ok) return { result: true };
  await kv.set(refusedKey(key), { at: new Date().toISOString(), kind: refusalKind(ledger) }).catch(() => {});
  return { result: false, errorMessage: ledger ? `Silcrow: ${check.reasons.join(' ')}` : 'Silcrow: start the search record on this request before resolving it.' };
}
