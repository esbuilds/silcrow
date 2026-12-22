// Card S1: mail through the Teamwork Graph, from each custodian work item to the messages that mention it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runSearch, browserRunError } from '../src/retrieval/run.js';
import { MAIL_QUERIES, messageTitle, mailRecords, mailCandidates } from '../src/retrieval/mail.js';
import { splitByWords } from '../src/retrieval/split.js';
import { coverageLines, emailLines, recordPathLines, notSearchedLine, MESSAGE_NO_ATTACH } from '../src/ledger/copy.js';
import { newLedger, mergeRun, setRelevance, setDisclosure, canRespond } from '../src/ledger/state.js';
import { releasedRecords, attachmentNames, renderLetter } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { pathSvg } from '../src/frontend/pathsvg.js';
import { corpusGraph, CLOUD } from './corpusgraph.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const WINDOW = { from: '2026-09-01', to: '2027-02-28' };
// A message the app's connector loaded (externalId under its source), in thread n without its last letter (w11a in w11).
const msg = (n, description, createdAt = '2026-10-05T14:00:00Z', externalId = `legacy-archive-spike:${n}`) => ({ __typename: 'ExternalMessage', id: `ari:cloud:graph::message/activation/a1/${n}`, externalId, containerId: `ari:cloud:graph::conversation/activation/a1/${String(n).replace(/[a-z]$/, '')}`, description, createdAt, lastUpdatedAt: createdAt });
const conv = n => ({ __typename: 'ExternalConversation', id: `ari:cloud:graph::conversation/activation/a1/${n}`, displayName: `Fictional mail: thread ${n}` });
const item = (key, summary = `Summary ${key}`) => ({ id: `ari:item/${key}`, key, summary });

test('mail: a message title is its first line and its date; without a subject it says Message', () => {
  assert.equal(messageTitle('RE: Main corridor retiming\nFictional email. Agreed.', '2026-10-05T16:20:00Z'), 'RE: Main corridor retiming, Oct 5');
  assert.equal(messageTitle('One line only', '2026-03-03T14:00:00Z'), 'One line only, Mar 3');
  assert.equal(messageTitle(null, null), 'Message');
  assert.equal(messageTitle('  \nbody', '2026-12-31'), 'Message, Dec 31');
  assert.equal(messageTitle('x'.repeat(300), null).length, 120);
});

test('mail: one record per message with every custodian and work item that reached it, kept by date like pages', () => {
  const workItems = [
    { custodian: 'Cassi Owens', relation: 'assigned', i: item('PW-11', 'Retime signals on the Main corridor') },
    { custodian: 'Cassi Owens', relation: 'reported', i: item('PW-11', 'Retime signals on the Main corridor') },
    { custodian: 'Ryan Lee', relation: 'reported', i: item('PW-12') },
  ];
  const rows = [
    { workItemKey: 'PW-11', kind: 'message', n: msg(1, 'Main corridor retiming\nbody') },
    { workItemKey: 'PW-12', kind: 'message', n: msg(1, 'Main corridor retiming\nbody') },
    { workItemKey: 'PW-11', kind: 'message', n: msg(2, 'Old\nbody', '2026-03-03T14:00:00Z') },
    { workItemKey: 'PW-11', kind: 'message', n: { __typename: 'CypherQueryResultNode', id: 'x', data: null } },
    { workItemKey: 'PW-99', kind: 'message', n: msg(3, 'Untagged\nbody') },
    { workItemKey: 'PW-11', kind: 'conversation', n: conv(1) },
    { workItemKey: 'PW-12', kind: 'conversation', n: conv(1) },
  ];
  const { records, outOfWindow, threads } = mailRecords(rows, workItems, WINDOW);
  assert.equal(outOfWindow, 1);
  assert.equal(threads, 1);
  assert.deepEqual(records.map(r => r.title), ['Main corridor retiming, Oct 5']);
  assert.deepEqual(records[0].paths.map(p => [p.custodian, p.relation, p.workItemKey]), [['Cassi Owens', 'assigned', 'PW-11'], ['Cassi Owens', 'reported', 'PW-11'], ['Ryan Lee', 'reported', 'PW-12']]);
  const [c] = mailCandidates({ records });
  assert.deepEqual({ ...c, paths: c.paths.length }, { pageAri: msg(1).id, form: 'message', contentId: '', title: 'Main corridor retiming, Oct 5', webUrl: null, lastUpdatedAt: '2026-10-05T14:00:00Z', paths: 3 });
  assert.deepEqual(recordPathLines(c), ['Cassi Owens (assigned, reported), PW-11, mentioned in a message, mail archive (fictional)', 'Ryan Lee (reported), PW-12, mentioned in a message, mail archive (fictional)']);
});

// The labeled requests through the corpus graph: scope.mail set (a connector connected) with the mail walks answering
// nothing must give exactly what the same search gives with no connector, and both match the recorded benchmark runs.
test('benchmark: with a connector connected and the mail walks answering nothing, every labeled and held-out run is unchanged', async () => {
  const corpus = load('../src/seed/corpus.json');
  const recorded = [...load('../eval/results/2026-11-14-labels.json').requests, ...load('../eval/results/2026-11-14-heldout.json').requests];
  for (const label of [...load('../eval/labels.json'), ...load('../eval/heldout.json')]) {
    const run = async mail => {
      const g = corpusGraph(corpus);
      const scope = { ...label.scope, ...(mail ? { mail } : {}), custodians: label.scope.custodians.map(name => ({ name, accountId: g.acct(name).split('/').pop() })) };
      return { g, r: await runSearch(scope, { tgFn: g.fn, now: () => 0, cloudId: CLOUD, budgetMs: 60000, concurrency: 5 }) };
    };
    const off = await run(0), on = await run(1);
    const rec = recorded.find(x => x.requestId === label.id);
    assert.deepEqual(on.r.candidates.map(c => on.g.refOf(c.pageId)).sort(), [...rec.graph].sort(), label.id);
    assert.deepEqual(on.r.candidates, off.r.candidates, label.id);
    assert.deepEqual(on.r.graphItems, off.r.graphItems, label.id);
    assert.deepEqual(on.r.run.forms, off.r.run.forms, label.id);
    assert.equal(on.r.run.coverage.workItems, rec.workItems, label.id);
    assert.deepEqual(on.r.run.coverage.notSearched, []);
    assert.deepEqual(on.r.run.mail, { records: [], outOfWindow: 0, threads: 0, letters: [] });
    assert.deepEqual(mailCandidates(on.r.run.mail), []);
    const { mail, ...rest } = on.r.run.coverage;
    assert.deepEqual(rest, off.r.run.coverage, label.id);
    const walks = 2 * new Set(on.r.graphItems.map(w => w.key)).size;
    assert.deepEqual(mail, { archives: 1, kept: 0, outOfWindow: 0, threads: 0, failed: 0, walks });
    // No connector: no mail walk runs and nothing about mail is in the run.
    assert.equal(off.g.calls.filter(n => n in MAIL_QUERIES).length, 0);
    assert.equal(off.r.run.mail, undefined);
    assert.equal(off.r.run.coverage.mail, undefined);
    // Connected: two walks per distinct work item.
    assert.equal(on.g.calls.filter(n => n in MAIL_QUERIES).length, 2 * new Set(on.r.graphItems.map(w => w.key)).size, label.id);
  }
});

// The sample request (R4, Cassi Owens) with the connector's three threads on W11, W12 and W13.
async function sampleWithMail(exclude = []) {
  const corpus = load('../src/seed/corpus.json');
  const label = load('../eval/labels.json').find(l => l.id === 'R4');
  const ari = ref => `ari:item/${ref}`;
  const g = corpusGraph(corpus, {
    workItemMessages: {
      [ari('W11')]: [msg('w11a', 'Main corridor retiming\nFictional email.', '2026-10-05T14:00:00Z'), msg('w11b', 'RE: Main corridor retiming\nFictional email.', '2026-10-05T16:20:00Z'), msg('w11c', 'RE: Main corridor retiming\nFictional email.', '2026-10-06T09:05:00Z')],
      [ari('W12')]: [msg('w12a', 'Long red at 5th and Main\nFictional email.', '2026-09-21T13:10:00Z'), msg('w12b', 'RE: Long red at 5th and Main\nFictional email.', '2026-10-02T15:45:00Z')],
      [ari('W13')]: [msg('w13a', 'Controller firmware window\nFictional email.', '2026-11-03T10:30:00Z')],
    },
    workItemConversations: { [ari('W11')]: [conv('w11')], [ari('W12')]: [conv('w12')], [ari('W13')]: [conv('w13')] },
  });
  const scope = { ...label.scope, mail: 1, custodians: label.scope.custodians.map(name => ({ name, accountId: g.acct(name).split('/').pop() })) };
  return { g, label, r: await runSearch(scope, { tgFn: g.fn, now: () => 0, cloudId: CLOUD, budgetMs: 60000, concurrency: 5, exclude }) };
}

test('mail: on the sample request the walks find six messages in three threads, apart from the page candidates, with exact path lines', async () => {
  const { r } = await sampleWithMail();
  assert.equal(r.run.mail.records.length, 6);
  assert.equal(r.run.mail.threads, 3);
  assert.ok(r.candidates.every(c => !c.form));
  const byTitle = Object.fromEntries(mailCandidates(r.run.mail).map(c => [c.title, recordPathLines(c)]));
  assert.deepEqual(byTitle['RE: Main corridor retiming, Oct 5'], ['Cassi Owens (assigned, reported), W11, mentioned in a message, mail archive (fictional)']);
  assert.deepEqual(byTitle['Long red at 5th and Main, Sep 21'], ['Cassi Owens (assigned), W12, mentioned in a message, mail archive (fictional)']);
  assert.deepEqual(byTitle['Controller firmware window, Nov 3'], ['Cassi Owens (reported), W13, mentioned in a message, mail archive (fictional)']);
  assert.deepEqual(r.run.coverage.mail, { archives: 1, kept: 6, outOfWindow: 0, threads: 3, failed: 0, walks: 16 });
  assert.equal(browserRunError(JSON.parse(JSON.stringify(r))), null);
  // The G1b split reads a message's work item summary the way it reads a page's.
  const { shares, rest } = splitByWords('Records about traffic signal timing on Main Street', '', mailCandidates(r.run.mail));
  assert.equal(shares.length, 6);
  assert.equal(rest.length, 0);
});

test('mail: the app\'s own custodian tasks are never walked, and a failed walk is reported as not searched', async () => {
  const { r } = await sampleWithMail(['W11']);
  assert.ok(!r.run.mail.records.some(m => m.paths.some(p => p.workItemKey === 'W11')));
  assert.ok(!r.run.queries.some(q => q.workItemKey === 'W11'));
  assert.ok(r.run.queries.some(q => q.workItemKey === 'W12'));
  const fail = { tgFn: async (op, q, v) => (op === 'custom:workItemMessages' ? { errors: [{ message: 'x', extensions: { code: 'GRAPH_DOWN' } }] } : corpusGraph(load('../src/seed/corpus.json')).fn(op, q, v)) };
  const label = load('../eval/labels.json').find(l => l.id === 'R4');
  const scope = { ...label.scope, mail: 1, custodians: [{ name: 'Cassi Owens', accountId: 'Cassi_Owens' }] };
  const f = await runSearch(scope, { ...fail, now: () => 0, cloudId: CLOUD, budgetMs: 60000, concurrency: 5 });
  const ns = f.run.coverage.notSearched.filter(n => n.query === 'workItemMessages');
  assert.ok(ns.length > 0);
  assert.equal(notSearchedLine(ns[0]), `Not searched: messages that mention ${ns[0].custodian} (the query failed; press Search the graph to try again).`);
});

test('mail: the browser check refuses a message in the wrong shape', async () => {
  const { r } = await sampleWithMail();
  const bad = JSON.parse(JSON.stringify(r)); bad.run.mail.records[0].ari = 'ari:cloud:confluence:c1:page/1';
  assert.match(browserRunError(bad), /message in the wrong shape/);
  const bad2 = JSON.parse(JSON.stringify(r)); bad2.run.mail.records[0].paths = [];
  assert.match(browserRunError(bad2), /message in the wrong shape/);
  const bad3 = JSON.parse(JSON.stringify(r)); bad3.run.coverage.mail.archives = 0;
  assert.match(browserRunError(bad3), /coverage statement in the wrong shape/);
});

test('mail: the coverage box says email was searched through the graph only when a connector is connected', () => {
  const base = { workItems: 3, unreadable: [], notSearched: [] };
  const off = coverageLines(base);
  assert.ok(off.includes('Email: not searched, because no mail archive is connected. Shared drives and paper: not searched, because Silcrow can\'t reach them. Track them as collection tasks below.'));
  const on = coverageLines({ ...base, mail: { archives: 1, kept: 6, outOfWindow: 2, threads: 3 } });
  assert.ok(on.includes('Email: searched through the Teamwork Graph, 1 connected mail archive. Shared drives and paper: not searched, because Silcrow can\'t reach them. Track them as collection tasks below.'));
  assert.ok(on.includes("Messages that mention the custodians' work items: 6 messages found in 3 threads. A message reaches the graph a few minutes after the archive loads it, so a message added in the last 15 minutes may not be found yet."));
  assert.ok(on.includes('2 messages left out because they were sent outside the date range.'));
  assert.ok(!on.some(l => /Email: not searched/.test(l)));
  assert.deepEqual(emailLines({ archives: 2, kept: 0, outOfWindow: 0, threads: 0 })[1], "Messages that mention the custodians' work items: 0 messages found. A message reaches the graph a few minutes after the archive loads it, so a message added in the last 15 minutes may not be found yet.");
  for (const s of [...on, MESSAGE_NO_ATTACH]) assert.doesNotMatch(s, /[—!]/);
});

// A request with one page and two messages, all marked responsive.
const PAGE = { pageAri: `ari:cloud:confluence:${CLOUD}:page/5`, pageId: '5', title: 'Main Street signal timing plan', webUrl: 'https://x/wiki/spaces/S/pages/5', lastUpdatedAt: '2026-11-20T10:00:00Z', paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PW-11', workItemSummary: 'Retime', via: 'content_link' }] };
const [M1, M2] = mailCandidates(mailRecords([
  { workItemKey: 'PW-11', n: msg('m1', 'RE: Main corridor retiming\nbody', '2026-10-05T16:20:00Z') },
  { workItemKey: 'PW-12', n: msg('m2', 'Long red at 5th and Main\nbody', '2026-09-21T13:10:00Z') },
], [{ custodian: 'Cassi Owens', relation: 'assigned', i: item('PW-11') }, { custodian: 'Cassi Owens', relation: 'assigned', i: item('PW-12') }], WINDOW));
function decided() {
  let l = newLedger({ requestKey: 'REC-9', received: '2026-12-01', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'c1' }], ...WINDOW } });
  l = mergeRun(l, { at: '2026-12-04T00:00:00Z', queries: [], coverage: { workItems: 2, unreadable: [], notSearched: [], mail: { archives: 1, kept: 2, outOfWindow: 0, threads: 2 } } }, [PAGE, M1, M2]);
  for (const a of [PAGE.pageAri, M1.pageAri, M2.pageAri]) l = setRelevance(l, a, true, 'About Main Street signal timing');
  return setDisclosure(l, PAGE.pageAri, true);
}

test('mail: a message is never attached; provided by hand or withheld with an exemption, like a whiteboard', () => {
  const l = decided();
  assert.throws(() => setDisclosure(l, M1.pageAri, true), /Emails can't be attached\. Provide it by hand or withhold it\./);
  assert.throws(() => setDisclosure(l, M1.pageAri, true, '61.878(1)(a)', 'x', ['Elm'], true), /Emails can't be redacted here/);
  assert.equal(canRespond(l).ok, false);
  const done = setDisclosure(setDisclosure(l, M1.pageAri, true, null, null, [], true), M2.pageAri, false, '61.878(1)(a)', 'The message gives a resident\'s phone number.');
  assert.ok(canRespond(done).ok);
  assert.deepEqual(releasedRecords(done).map(r => r.candidate.pageAri), [PAGE.pageAri]);
  assert.deepEqual(Object.keys(attachmentNames(done)), [PAGE.pageAri]);
});

test('mail: the letter and the search record name the message released and the message withheld', () => {
  const l = setDisclosure(setDisclosure(decided(), M1.pageAri, true, null, null, [], true), M2.pageAri, false, '61.878(1)(a)', 'The message gives a resident\'s phone number.');
  const letter = renderLetter(l, { agency: 'Fictional', today: '2026-12-04' });
  assert.match(letter, /Released records \(2\):/);
  assert.match(letter, /- RE: Main corridor retiming, Oct 5 \(an email, which can't be attached as a file, so it is provided separately\)/);
  assert.match(letter, /Withheld records \(1\):\n- Long red at 5th and Main, Sep 21\. Withheld under KRS 61\.878\(1\)\(a\)/);
  assert.doesNotMatch(letter, /Confluence message|mail archive|Cassi/);
  const html = renderLogPage(l, { agency: 'Fictional', today: '2026-12-04' });
  assert.match(html, /RE: Main corridor retiming, Oct 5/);
  assert.match(html, /Provided by hand, not attached \(an email\)/);
  assert.match(html, /Cassi Owens \(assigned\), PW-11, mentioned in a message, mail archive \(fictional\)/);
  assert.match(html, /Email: searched through the Teamwork Graph, 1 connected mail archive\./);
  assert.doesNotMatch(html, /href="null"/);
});

test('mail: the path picture draws a message from its custodian through its work item', () => {
  const svg = pathSvg([{ candidate: M1, keyword: false, relevance: null, disclosure: null }], ['Cassi Owens']);
  assert.match(svg, /PW-11/);
  assert.doesNotMatch(svg, /undefined/);
});

// Answered before (card S1, step 4).
test('answered before: a sent letter goes in as one conversation and one message, tied to the work items of the records it names', async () => {
  const { buildLetterRequests } = await import('../src/connector/objects.js');
  const { letterSubject, letterWorkItems } = await import('../src/retrieval/mail.js');
  const l = setDisclosure(setDisclosure(decided(), M1.pageAri, true, null, null, [], true), M2.pageAri, false, '61.878(1)(a)', 'The message gives a resident\'s phone number.');
  const notResp = setRelevance(l, M2.pageAri, false, 'Not about this');
  assert.deepEqual(letterWorkItems(l), ['PW-11', 'PW-12']);
  assert.deepEqual(letterWorkItems(notResp), ['PW-11']);
  const subject = letterSubject('REC-9', '2026-12-04');
  assert.equal(subject, 'Response letter for REC-9, sent 2026-12-04');
  const url = 'https://x.atlassian.net/wiki/spaces/L/pages/1';
  const [conv, msgs] = buildLetterRequests('conn-1', { requestKey: 'REC-9', sentAt: '2026-12-04T16:00:00Z', subject, workItemKeys: letterWorkItems(l), url });
  for (const o of [conv.objects[0], msgs.objects[0]]) assert.equal(o.url, url); // url is required on every object
  assert.deepEqual(buildLetterRequests('conn-1', { requestKey: 'REC-9', sentAt: '2026-12-04T16:00:00Z', subject, workItemKeys: ['PW-1'], url: null }), []);
  assert.deepEqual(conv.objects[0].associations.set, [{ associationType: 'issueIdOrKeys', values: ['PW-11', 'PW-12'] }]);
  // Subject only: the graph copy is workspace-visible, so no withheld title, explanation or custodian report (review B1).
  for (const o of [conv.objects[0], msgs.objects[0]]) {
    assert.equal(o.description, 'Response letter for REC-9, sent 2026-12-04');
    assert.equal(o.updateSequenceNumber, Math.floor(Date.parse('2026-12-04T16:00:00Z') / 1000) * 10 + 1, 'above the full-text copies the development site got first');
  }
  assert.doesNotMatch(JSON.stringify([conv, msgs]), /Body|phone|Cassi/);
  assert.equal(msgs.objects[0].containerKey.value.entityId, conv.objects[0].id);
  assert.ok(!('displayName' in msgs.objects[0]));
  assert.doesNotMatch(JSON.stringify([conv, msgs]), /ictional/);
  assert.deepEqual(buildLetterRequests('conn-1', { requestKey: 'REC-9', sentAt: '2026-12-04T16:00:00Z', subject, workItemKeys: [], url }), []);
});

test('answered before: the next search reads the letter back off the work item and lists it once, never as a record', async () => {
  const { answeredBeforeLines, letterInGraphLine } = await import('../src/ledger/copy.js');
  const letter = id => ({ __typename: 'ExternalMessage', id: `ari:cloud:graph::message/activation/a1/${id}`, externalId: 'responsive-letter:REC-4:letter', containerId: 'ari:cloud:graph::conversation/activation/a1/letter', description: 'Response letter for REC-4, sent 2026-11-27', createdAt: '2026-11-27T16:00:00Z' });
  const workItems = [{ custodian: 'Cassi Owens', relation: 'assigned', i: item('PW-11') }, { custodian: 'Cassi Owens', relation: 'assigned', i: item('PW-12') }];
  const m = mailRecords([
    { workItemKey: 'PW-11', n: letter('L') }, { workItemKey: 'PW-12', n: letter('L') },
    { workItemKey: 'PW-11', n: msg('m1', 'RE: Main corridor retiming\nbody') },
  ], workItems, WINDOW);
  assert.deepEqual(m.records.map(r => r.title), ['RE: Main corridor retiming, Oct 5']);
  assert.deepEqual(m.letters, [{ requestKey: 'REC-4', sentOn: '2026-11-27', workItemKeys: ['PW-11', 'PW-12'] }]);
  assert.deepEqual(answeredBeforeLines(m.letters, 'REC-9'), ['Answered before: the letter sent Nov 27 for REC-4 names records on PW-11 and PW-12.']);
  assert.deepEqual(answeredBeforeLines(m.letters, 'REC-4'), []);
  assert.deepEqual(answeredBeforeLines([{ requestKey: 'REC-2', sentOn: '2026-12-01', workItemKeys: ['A-1', 'A-2', 'A-3'] }], 'REC-9'), ['Answered before: the letter sent Dec 1 for REC-2 names records on A-1, A-2 and A-3.']);
  assert.equal(letterInGraphLine({ workItemKeys: ['PW-11', 'PW-12'] }), 'The letter is in the Teamwork Graph, tied to PW-11 and PW-12. A later search on those work items shows it under Answered before, once the graph has it (a few minutes).');
  assert.equal(letterInGraphLine({ skipped: true }), null);
  const run = { run: { mail: m, queries: [], coverage: { mail: { archives: 1, kept: 1, outOfWindow: 0, threads: 0 } } } };
  assert.equal(mailCandidates(run.run.mail).length, 1);
  const bad = { ...m, letters: [{ requestKey: 'rec 4', sentOn: '2026-11-27', workItemKeys: [] }] };
  const { mailShapeOk } = await import('../src/retrieval/mail.js');
  assert.equal(mailShapeOk(m), true);
  assert.equal(mailShapeOk(bad), false);
});

test('mail: the Ask custodians line and the custodian task say email was searched only when the last search walked the archive', async () => {
  const { askCustodiansIntro, mailSearchedIn } = await import('../src/ledger/copy.js');
  const { taskPlans } = await import('../src/ledger/collect.js');
  assert.equal(askCustodiansIntro(false), 'The search above covers Jira and Confluence only. Ask custodians creates one work item for each custodian, assigned to them, asking them to check their email, shared drives and paper files and answer by moving it to Done. Once you ask, sending waits for every answer.');
  assert.equal(askCustodiansIntro(true), 'The search above covers Jira, Confluence and the email in the connected mail archive. Ask custodians creates one work item for each custodian, assigned to them, asking them to check email held anywhere else, shared drives and paper files and answer by moving it to Done. Once you ask, sending waits for every answer.');
  const l = decided();
  assert.equal(mailSearchedIn(l), true);
  assert.equal(mailSearchedIn({ ...l, runs: [{ coverage: { workItems: 1 } }] }), false);
  assert.equal(mailSearchedIn(null), false);
  const plan = on => taskPlans({ requestKey: 'REC-9', scope: l.scope, received: '2026-12-01', holidays: new Set(), tasks: [], mailSearched: on })[0].description.split('\n')[0];
  assert.match(plan(true), /The agency searched Jira, Confluence and the email in its connected mail archive; it cannot search email held anywhere else, your shared drives or paper files\.$/);
  assert.match(plan(false), /The agency searched Jira and Confluence; it cannot search your email, shared drives or paper files\.$/);
});

// Review B2: email counts as searched only when a mail walk answered.
test('mail: when every mail walk fails, the coverage box says email was not searched; when some fail, partly searched', async () => {
  const { mailSearchedIn } = await import('../src/ledger/copy.js');
  const corpus = load('../src/seed/corpus.json');
  const label = load('../eval/labels.json').find(l => l.id === 'R4');
  const run = async failWhen => {
    const g = corpusGraph(corpus);
    const fn = async (op, q, v) => (failWhen(op, v) ? { errors: [{ message: 'x', extensions: { code: 'GRAPH_DOWN' } }] } : g.fn(op, q, v));
    const scope = { ...label.scope, mail: 1, custodians: [{ name: 'Cassi Owens', accountId: 'Cassi_Owens' }] };
    return runSearch(scope, { tgFn: fn, now: () => 0, cloudId: CLOUD, budgetMs: 60000, concurrency: 5 });
  };
  const all = await run(op => /workItem(Messages|Conversations)/.test(op));
  assert.equal(all.run.coverage.mail, undefined);
  assert.equal(all.run.mail, undefined);
  const lines = coverageLines(all.run.coverage);
  assert.ok(lines.includes('Email: not searched, because no mail archive is connected. Shared drives and paper: not searched, because Silcrow can\'t reach them. Track them as collection tasks below.'));
  assert.ok(lines.some(l => /^Not searched: messages that mention /.test(l)));
  assert.ok(!lines.some(l => /Email: searched/.test(l)));
  const some = await run((op, v) => op === 'custom:workItemMessages' && v.queryParams.issueAri === 'ari:item/W11');
  assert.deepEqual({ ...some.run.coverage.mail, walks: some.run.coverage.mail.walks > 1 }, { archives: 1, kept: 0, outOfWindow: 0, threads: 0, failed: 1, walks: true });
  const partly = coverageLines(some.run.coverage)[2];
  assert.match(partly, /^Email: partly searched through the Teamwork Graph, 1 connected mail archive: 1 of \d+ mail queries failed, listed below as not searched\. Shared drives and paper: not searched, because Silcrow can't reach them\. Track them as collection tasks below\.$/);
  assert.equal(mailSearchedIn({ runs: [some.run] }), false);
  assert.equal(browserRunError(JSON.parse(JSON.stringify(some))), null);
});

// Review N2: only the app's own connector's messages are read.
test('mail: a message another connector loaded is skipped, and only the app\'s letters count as Answered before', () => {
  const workItems = [{ custodian: 'Cassi Owens', relation: 'assigned', i: item('PW-11') }];
  const slack = msg('s1', 'lunch at noon?\nreal body text', '2026-10-05T14:00:00Z', 'slack:C123:1700000000.0001');
  const noId = { ...msg('s2', 'x\ny'), externalId: undefined };
  const fakeLetter = msg('s3', 'Response letter for REC-1, sent 2026-11-01', '2026-11-01T14:00:00Z', 'slack:C123:2');
  const fixtureLetterShape = msg('f1', 'Response letter for REC-2, sent 2026-11-01', '2026-11-01T14:00:00Z');
  const m = mailRecords([slack, noId, fakeLetter, fixtureLetterShape, msg('ok1', 'Ours\nbody')].map(n => ({ workItemKey: 'PW-11', n })), workItems, WINDOW);
  assert.deepEqual(m.records.map(r => r.title), ['Response letter for REC-2, sent 2026-11-01, Nov 1', 'Ours, Oct 5']);
  assert.deepEqual(m.letters, []);
});
