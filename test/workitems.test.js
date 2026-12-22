import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickWorkItems, workItemCandidates, workItemPathLines, workItemBody, workItemFile, adfPlain, workItemsHeading, workItemsRestLine, workItemCoverageLines, isWorkItem, inWorkItemGroup, WORK_ITEM_CAP } from '../src/retrieval/workitems.js';
import { runSearch } from '../src/retrieval/run.js';
import { score } from '../eval/score.js';
import { corpusGraph, CLOUD } from './corpusgraph.js';
import { SAMPLE } from '../src/seed/sample.js';
import { SEED_COMMENTS, SAMPLE_PHONE, commentTasks, commentText, needsComments, COMMENTS_PLANNED } from '../src/seed/comments.js';
import { newLedger, mergeRun, mergeKeywordHits, setRelevance, setDisclosure, ledgerHash, canRespond } from '../src/ledger/state.js';
import { recordsHeading, overlapCounts, overlapLine, recordPathLines, coverageLines } from '../src/ledger/copy.js';
import { answerKey, keyTitles } from '../src/ledger/answerkey.js';
import { renderLetter, attachmentNames, releasedRecords, releasedWorkItem, multipartBody } from '../src/ledger/letter.js';
import { redactText } from '../src/ledger/redact.js';
import { decidedEntries, earlierFor } from '../src/ledger/decided.js';
import { kindOf, judgeReply } from '../src/drafts/store.js';
import { splitByWords } from '../src/retrieval/split.js';
import { KY_EXEMPTIONS } from '../src/ledger/exemptions.js';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const corpus = load('../src/seed/corpus.json');
const labels = load('../eval/labels.json');
const heldout = load('../eval/heldout.json');

const ari = ref => `ari:cloud:jira:${CLOUD}:issue/${10000 + Number(ref.slice(1))}`;
const keyOf = ref => `PWIT-${Number(ref.slice(1))}`;
const refOfKey = key => `W${String(key.split('-')[1]).padStart(2, '0')}`;
// The rows the curated queries return for a scope, in the shape runSearch hands on (graphItems).
const graphItemsFor = custodians => corpus.workItems.flatMap(w => [['assignee', 'assigned'], ['reporter', 'reported']]
  .filter(([role]) => custodians.includes(w[role]))
  .map(([role, relation]) => ({ custodian: w[role], relation, key: keyOf(w.ref), id: ari(w.ref), summary: w.summary, webUrl: `https://x.atlassian.net/browse/${keyOf(w.ref)}` })));
const pagesFor = custodians => {
  const mine = new Map(corpus.workItems.filter(w => custodians.includes(w.assignee) || custodians.includes(w.reporter)).map(w => [w.ref, w]));
  return corpus.pages.map(p => ({ pageAri: `ari:cloud:confluence:${CLOUD}:page/${p.ref}`, pageId: p.ref, title: p.title,
    paths: [...p.linksFrom, ...p.remoteLinkFrom].filter(w => mine.has(w)).map(w => ({ custodian: custodians[0], relation: 'assigned', workItemKey: keyOf(w), workItemSummary: mine.get(w).summary, via: 'content_link' })) }))
    .filter(c => c.paths.length);
};
const pick = (l, text = l.requestText) => pickWorkItems({ graphItems: graphItemsFor(l.scope.custodians), candidates: pagesFor(l.scope.custodians), requestText: text, keywordPhrase: l.keywordPhrase });

test('the listing rule on the labeled requests: the counts from the Dec 5 kill test', () => {
  // Labels written before the rule ran (T1-KILL.md part a): work items on a responsive path that are about the request.
  const about = { R1: ['W01', 'W04'], R2: [], R3: ['W08', 'W09'], R4: ['W11', 'W12'], R5: ['W14', 'W15', 'W16'], R6: ['W17', 'W18'], H1: ['W19', 'W20'], H2: ['W22'] };
  const expected = { R1: [3, 2], R2: [1, 0], R3: [1, 1], R4: [2, 2], R5: [3, 3], R6: [2, 2], H1: [2, 2], H2: [2, 1] };
  let listed = 0, hits = 0;
  for (const l of [...labels, ...heldout]) {
    const r = pick(l), refs = r.listed.map(w => refOfKey(w.key));
    const hit = refs.filter(x => about[l.id].includes(x)).length;
    assert.deepEqual([refs.length, hit], expected[l.id], `${l.id}: ${refs}`);
    assert.equal(r.rest, r.total - refs.length);
    if (l.id.startsWith('R')) { listed += refs.length; hits += hit; }
  }
  assert.deepEqual([listed, hits], [12, 10]);
});

test('the seeded sample lists exactly its two on-path work items, with the full sample text', () => {
  const l = labels.find(x => x.id === SAMPLE.labelId);
  const r = pick(l, SAMPLE.text);
  assert.deepEqual(r.listed.map(w => refOfKey(w.key)).sort(), ['W11', 'W12']);
  assert.equal(r.total, 8);
  assert.equal(r.rest, 6);
  assert.deepEqual(r.listed.find(w => w.key === 'PWIT-12').tags, [{ custodian: 'Cassi Owens', relation: 'assigned' }]);
  assert.equal(workItemsHeading(2), 'Work items that share words with the request: 2. Each is a record in its own right (KRS 61.870(2)).');
  assert.equal(workItemsRestLine(6, 2), '6 more work items assigned to or reported by the custodians are not listed as records: their summaries share too few words with the request. Open them in Jira if the request reaches further.');
  assert.equal(workItemsRestLine(1, 0), '1 work item assigned to or reported by the custodians is not listed as a record: its summary shares too few words with the request. Open it in Jira if the request reaches further.');
});

test('pickWorkItems: no request words lists nothing; custodian tasks, bad rows and the cap are left out', () => {
  const items = graphItemsFor(['Cassi Owens']);
  assert.equal(pickWorkItems({ graphItems: items, candidates: [], requestText: '', keywordPhrase: '' }).listed.length, 0);
  const base = { candidates: pagesFor(['Cassi Owens']), requestText: SAMPLE.text, keywordPhrase: SAMPLE.keywordPhrase };
  assert.deepEqual(pickWorkItems({ ...base, graphItems: items, exclude: ['PWIT-12'] }).listed.map(w => w.key), ['PWIT-11']);
  // A browser-run search sends graphItems itself: anything out of shape is dropped, never listed.
  const bad = [{ custodian: 'X', relation: 'assigned', key: 'not a key', id: ari('W11'), summary: 'Main Street signal timing' },
    { custodian: 'X', relation: 'owner', key: 'PWIT-90', id: ari('W11'), summary: 'Main Street signal timing' },
    { custodian: 'X', relation: 'assigned', key: 'PWIT-91', id: 'javascript:alert(1)', summary: 'Main Street signal timing' },
    { custodian: 'X', relation: 'assigned', key: 'PWIT-92', id: ari('W12'), summary: 'Main Street signal timing', webUrl: 'javascript:alert(1)' }];
  const r = pickWorkItems({ ...base, graphItems: bad });
  assert.deepEqual(r.listed.map(w => [w.key, w.webUrl]), [['PWIT-92', null]]);
  assert.equal(pickWorkItems({ ...base, graphItems: null }).total, 0);
  const many = Array.from({ length: 30 }, (_, i) => ({ custodian: 'X', relation: 'assigned', key: `PWIT-${100 + i}`, id: `ari:cloud:jira:${CLOUD}:issue/${100 + i}`, summary: 'Main Street signal timing' }));
  const capped = pickWorkItems({ ...base, graphItems: many });
  assert.equal(capped.listed.length, WORK_ITEM_CAP);
  assert.equal(capped.rest, 30 - WORK_ITEM_CAP);
});

const fieldsFor = (summary, extra = {}) => ({ summary, created: '2026-09-09T10:00:00.000-0400', updated: '2026-10-05T10:00:00.000-0400', comment: { total: 3, comments: [] }, attachment: [], ...extra });
const sampleCandidates = (extra = {}) => {
  const l = labels.find(x => x.id === 'R4');
  const { listed } = pick(l, SAMPLE.text);
  const details = new Map(listed.map(w => [w.key, fieldsFor(w.summary, w.key === 'PWIT-12' ? extra : {})]));
  return workItemCandidates(listed, details, l.scope);
};

test('workItemCandidates: the row, the date range, an unreadable work item, and attachment file rows', () => {
  const made = sampleCandidates({ attachment: [{ id: 77, filename: 'intersection photo.jpg', size: 2048, mimeType: 'image/jpeg', author: { displayName: 'Jennifer Evans' }, created: '2026-09-10T09:00:00.000-0400', content: 'https://x.atlassian.net/rest/api/3/attachment/content/77' }] });
  const c = made.candidates.find(x => x.workItem.key === 'PWIT-12');
  assert.equal(c.title, 'PWIT-12, Citizen complaint: long red at 5th and Main');
  assert.equal(c.pageAri, ari('W12'));
  assert.equal(c.pageId, undefined); // nothing that reads a Confluence page body can reach it
  assert.ok(isWorkItem(c) && !c.form && !c.file);
  assert.deepEqual(workItemPathLines(c), ['Work item, 3 comments, 1 attachment. Cassi Owens (assigned).']);
  assert.deepEqual(recordPathLines(c), workItemPathLines(c));
  assert.equal(kindOf(c), 'work item');
  assert.equal(made.files.length, 1);
  assert.equal(made.files[0].pageAri, 'file:77');
  assert.equal(made.files[0].file.taskKey, 'PWIT-12');
  assert.ok(inWorkItemGroup(made.files[0]) && !isWorkItem(made.files[0]));
  assert.deepEqual(recordPathLines(made.files[0]), ['Attached by Jennifer Evans to PWIT-12']);
  const one = workItemPathLines({ workItem: { comments: 1, attachments: 0 }, paths: [{ custodian: 'A B', relation: 'assigned' }, { custodian: 'A B', relation: 'reported' }] });
  assert.deepEqual(one, ['Work item, 1 comment, 0 attachments. A B (assigned, reported).']);

  const l = labels.find(x => x.id === 'R4'), { listed } = pick(l, SAMPLE.text);
  const late = workItemCandidates(listed, new Map([['PWIT-11', null], ['PWIT-12', fieldsFor('x', { created: '2027-03-02T00:00:00.000Z', updated: '2027-03-03T00:00:00.000Z' })]]), l.scope);
  assert.deepEqual([late.candidates.length, late.unreadable, late.outOfWindow], [0, 1, 1]);
  const old = workItemCandidates(listed, new Map([['PWIT-11', fieldsFor('x', { created: '2026-01-02T00:00:00.000Z', updated: '2026-08-30T00:00:00.000Z' })], ['PWIT-12', fieldsFor('y', { created: '2026-01-02T00:00:00.000Z' })]]), l.scope);
  assert.deepEqual([old.candidates.length, old.outOfWindow], [1, 1]); // created before the range and updated inside it is kept
});

const ledgerWith = (workItems = []) => {
  const l = labels.find(x => x.id === 'R4');
  const pages = pagesFor(l.scope.custodians).map(c => ({ ...c, webUrl: 'https://x/wiki/p', lastUpdatedAt: '2026-11-14T12:00:00Z' }));
  const run = { at: '2026-12-05T12:00:00.000Z', ms: 1, queries: [], coverage: { workItems: 8, unreadable: [], notSearched: [] } };
  const base = mergeRun(newLedger({ requestKey: 'REC-1', received: '2026-12-05', scope: { ...l.scope, custodians: [{ name: 'Cassi Owens', accountId: 'a1' }], keywordPhrase: l.keywordPhrase } }), run, [...pages, ...workItems]);
  const hits = pages.filter(p => /Main Street signal timing/.test(p.title)).map(({ paths, ...h }) => h);
  return mergeKeywordHits(base, hits);
};

test('the benchmark and the answer key count what they counted before work items were records', async () => {
  // 1. The search the benchmark resolvers run returns the same pages, and no work item: scored against the labels it
  // gives the numbers the README publishes for the graph on this corpus (modeled, every link visible).
  const g = corpusGraph(corpus);
  const results = [];
  for (const l of [...labels, ...heldout]) {
    const scope = { ...l.scope, custodians: l.scope.custodians.map(name => ({ name, accountId: name.replace(/ /g, '_') })) }; // no phrase: the archive query isn't part of this graph
    const r = await runSearch(scope, { tgFn: g.fn, now: Date.now, cloudId: CLOUD, budgetMs: 60000, concurrency: 5 });
    assert.ok(r.done);
    assert.ok(r.candidates.every(c => !isWorkItem(c) && /:page\//.test(c.pageAri)), l.id);
    assert.ok(r.graphItems.every(w => typeof w.key === 'string' && (w.relation === 'assigned' || w.relation === 'reported')));
    assert.equal(r.run.coverage.workItemRecords, undefined); // only finishSearch adds it, never the search itself
    results.push({ requestId: l.id, graph: r.candidates.map(c => g.refOf(c.pageId)), keyword: [] });
  }
  const rows = score([...labels, ...heldout], results).filter(x => x.method === 'graph');
  const sum = k => rows.reduce((n, x) => n + x[k], 0);
  assert.deepEqual([sum('hits'), sum('responsive')], [29, 32]); // six labeled plus two held-out; the misses are pages no work item links
  assert.deepEqual(rows.filter(x => x.id.startsWith('R')).map(x => `${x.id} ${x.hits}/${x.responsive}`), ['R1 4/5', 'R2 5/5', 'R3 4/4', 'R4 3/4', 'R5 4/4', 'R6 3/3']);

  // 2. On the sample, the heading, the split and the answer key read the same with the work item records listed.
  const made = sampleCandidates({ attachment: [{ id: 77, filename: 'photo.jpg', size: 10, author: { displayName: 'J' } }] });
  const before = ledgerWith(), after = ledgerWith([...made.candidates, ...made.files]);
  assert.equal(Object.keys(after.records).length, Object.keys(before.records).length + 3);
  const B = Object.values(before.records), A = Object.values(after.records);
  assert.equal(recordsHeading(A), recordsHeading(B));
  assert.match(recordsHeading(A), /^Records: 11 \(graph 11, keyword 1\)$/); // 11 here: the twelfth on a live site is a keyword-only hit
  assert.deepEqual(overlapCounts(A), overlapCounts(B));
  assert.equal(overlapLine(A), overlapLine(B));
  const titles = keyTitles(labels, corpus), ran = { graph: true, keyword: true };
  const keyB = answerKey({ records: before.records, titles, ran }), keyA = answerKey({ records: after.records, titles, ran });
  assert.equal(keyA.line, keyB.line);
  assert.deepEqual(keyA.keyed, keyB.keyed);
  assert.deepEqual(keyA.counts, keyB.counts);
  // 3. The benchmark resolvers never build work item records.
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const bench = src.slice(src.indexOf("resolver.define('benchmark'"), src.indexOf('// ---------- Request panel ----------'));
  assert.ok(bench.length > 1000 && !/workItemRecords|pickWorkItems|workItemCandidates/.test(bench));
  assert.equal(src.match(/await workItemRecords\(/g).length, 1); // called from finishSearch only
});

test('a ledger with no work item records keeps its hash, and a work item record is decided like any record', () => {
  const before = ledgerWith();
  assert.equal(ledgerHash(before), ledgerHash(ledgerWith()));
  const made = sampleCandidates();
  let l = ledgerWith(made.candidates);
  assert.notEqual(ledgerHash(l), ledgerHash(before));
  const id = ari('W12');
  assert.equal(l.records[id].stillFound, true);
  assert.match(canRespond(l).reasons.join(' '), /13 records have no relevance decision/);
  l = setRelevance(l, id, true, 'The complaint the requester asks about.');
  l = setDisclosure(l, id, true, '61.878(1)(a)', 'A resident\'s home phone number.', [SAMPLE_PHONE]);
  assert.deepEqual(l.records[id].disclosure.redactions, [SAMPLE_PHONE]);
  assert.throws(() => setDisclosure(l, id, true, null, null, [], true), /Only a whiteboard, database or email is provided by hand/);
  // Another graph search that no longer lists it marks it, the way a page is marked.
  const again = mergeRun(l, { at: 'x', ms: 1, queries: [], coverage: {} }, []);
  assert.equal(again.records[id].stillFound, false);
});

test('decided before (card S2) never indexes or matches a work item: it has no page id and no version', () => {
  const made = sampleCandidates();
  let l = ledgerWith(made.candidates);
  const id = ari('W12');
  l = setDisclosure(setRelevance(l, id, true, 'r'), id, true);
  const sent = { ...l, responded: { at: '2026-12-05T13:00:00.000Z', files: [{ pageAri: id, name: 'x.txt', sha256: 'a'.repeat(64) }] } };
  assert.deepEqual(decidedEntries(sent, null), {});
  assert.deepEqual(earlierFor(ledgerWith(made.candidates), { [id]: { requestKey: 'REC-0', sentAt: 'x', version: 1, outcome: 'released' } }), {});
});

const COMMENTS = SEED_COMMENTS.W12.map((text, i) => ({ author: { displayName: 'Dana Clerk' }, created: `2026-12-0${i + 1}T09:00:00.000-0500`, body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }));
const FIELDS = { summary: 'Citizen complaint: long red at 5th and Main', description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'City of Ashford, Kentucky, Public Works IT (fictional). Seeded record W12.' }] }] },
  status: { name: 'To Do' }, assignee: { displayName: 'Cassi Owens' }, reporter: { displayName: 'Jennifer Evans' }, created: '2026-12-01T09:00:00.000-0500', updated: '2026-12-03T09:00:00.000-0500',
  attachment: [{ id: 5, filename: 'call log.pdf', author: { displayName: 'Jennifer Evans' }, created: '2026-12-02T09:00:00.000-0500' }] };

test('adfPlain: one line per block, lists, mentions, hard breaks and links kept as text', () => {
  const doc = { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }, { type: 'mention', attrs: { text: '@Cassi Owens' } }, { type: 'hardBreak' }, { type: 'text', text: 'second line', marks: [{ type: 'strong' }] }] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] }, { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'two' }, { type: 'inlineCard', attrs: { url: 'https://x/y' } }] }] }] },
    { type: 'paragraph', content: [] },
  ] };
  assert.equal(adfPlain(doc), 'Hello @Cassi Owens\nsecond line\none\ntwohttps://x/y');
  assert.equal(adfPlain(null), '');
  assert.equal(adfPlain('plain'), 'plain');
});

test('a released work item is a text file: summary, description, each comment with author and date, files by name', () => {
  const body = workItemBody({ key: 'PWIT-12', fields: FIELDS, comments: COMMENTS });
  assert.match(body, /^Summary: Citizen complaint: long red at 5th and Main\nStatus: To Do\. Assignee: Cassi Owens\. Reporter: Jennifer Evans\. Created 2026-12-01\.\n\nDescription\nCity of Ashford/);
  assert.match(body, /\nComments \(3\)\n\nDana Clerk, 2026-12-01:\nA resident phoned the Streets desk on September 9\./);
  assert.match(body, /\nFiles attached to the work item \(1\)\n- call log\.pdf, attached by Jennifer Evans, 2026-12-02$/);
  assert.ok(body.includes(SAMPLE_PHONE));
  const none = workItemBody({ key: 'PWIT-1', fields: { summary: 'x' }, comments: [] });
  assert.match(none, /Description\n\(none\)\n\nComments \(0\)\n\(none\)\n\nFiles attached to the work item \(0\)\n\(none\)$/);

  const made = sampleCandidates();
  let l = ledgerWith(made.candidates);
  const id = ari('W12');
  l = setDisclosure(setRelevance(l, id, true, 'r'), id, true);
  const name = attachmentNames(l)[id];
  assert.equal(name, 'REC-1 - PWIT-12, Citizen complaint long red at 5th and Main.txt');
  assert.equal(releasedRecords(l).length, 1);
  const file = releasedWorkItem({ requestKey: 'REC-1', record: l.records[id], name, updated: FIELDS.updated, exportedOn: '2026-12-05', body });
  assert.equal(file.redacted, 0);
  assert.ok(file.content.startsWith('PWIT-12, Citizen complaint: long red at 5th and Main\nJira work item PWIT-12, last updated 2026-12-03. Released 2026-12-05 in response to request REC-1. Files attached to the work item are listed by name and are not part of this file.\n----'));
  assert.ok(file.content.includes(SAMPLE_PHONE));
  assert.ok(!/<[a-z]/i.test(file.content)); // plain text, no markup
  const sent = multipartBody([{ ...file }], 'b').toString('utf8');
  assert.match(sent, /filename="REC-1 - PWIT-12, Citizen complaint long red at 5th and Main\.txt"\r\nContent-Type: text\/plain; charset=utf-8/);
  assert.match(multipartBody([{ name: 'p.html', content: '<p>x</p>' }], 'b').toString('utf8'), /Content-Type: text\/html; charset=utf-8/); // pages as before

  const letter = renderLetter({ ...l }, { agency: 'City of Ashford, Kentucky, Public Works IT (fictional)', today: '2026-12-05', files: [{ pageAri: id, name, sha256: 'ab'.repeat(32) }] });
  assert.ok(letter.includes(`- PWIT-12, Citizen complaint: long red at 5th and Main (attached as "${name}", a Jira work item with its comments, SHA-256 abababababababab)`));
  assert.ok(letter.includes('A released work item is provided as a text file with its summary, its description and each comment with its author and date.'));
  assert.ok(!renderLetter(ledgerWith(), { agency: 'A', today: '2026-12-05' }).includes('work item is provided'));
});

test('redaction phrases apply to a released work item, and fail closed', () => {
  const body = workItemBody({ key: 'PWIT-12', fields: FIELDS, comments: COMMENTS });
  const made = sampleCandidates();
  let l = ledgerWith(made.candidates);
  const id = ari('W12');
  l = setDisclosure(setRelevance(l, id, true, 'r'), id, true, '61.878(1)(a)', 'A resident\'s phone number.', [SAMPLE_PHONE]);
  const file = releasedWorkItem({ requestKey: 'REC-1', record: l.records[id], name: 'n.txt', updated: FIELDS.updated, exportedOn: '2026-12-05', body });
  assert.equal(file.redacted, 1);
  assert.ok(!file.content.includes('555-0147'));
  assert.ok(file.content.includes('Callback number [Redacted, KRS 61.878(1)(a)].'));
  assert.ok(file.content.includes('Parts of this record are redacted under KRS 61.878(1)(a). Each redaction is marked in brackets where the text was.'));
  assert.ok(file.content.includes('Called the resident back on October 5')); // the rest is provided
  const missing = { ...l.records[id], disclosure: { ...l.records[id].disclosure, redactions: ['not in the work item'] } };
  assert.throws(() => releasedWorkItem({ requestKey: 'REC-1', record: missing, name: 'n.txt', exportedOn: '2026-12-05', body }), /Could not redact: PWIT-12, Citizen complaint: long red at 5th and Main\. Redaction phrase 1 of 1 was not found in the work item\. Nothing was sent\./);
  assert.throws(() => redactText({ title: 'PWIT-12, long red', text: 'the long red again', phrases: ['long red'], citation: 'KRS 61.878(1)(a)' }), /still appears in the work item or its title/);
  const two = redactText({ title: 't', text: 'call 555-0147 or\n555​-0147', phrases: ['555-0147'], citation: 'KRS 61.878(1)(a)' });
  assert.deepEqual([two.total, two.text], [2, 'call [Redacted, KRS 61.878(1)(a)] or\n[Redacted, KRS 61.878(1)(a)]']);
  assert.throws(() => setDisclosure(setRelevance(ledgerWith(made.candidates), id, true, 'r'), id, true, '61.878(1)(a)', 'x', ['long red']), /title of this record contains a phrase/);
});

test('a work item is drafted from its text, like a page: the quote may come from a comment', () => {
  const body = workItemBody({ key: 'PWIT-12', fields: FIELDS, comments: COMMENTS });
  const reply = quote => JSON.stringify({ responsive: true, reason: 'The record is a complaint about the signal at 5th and Main.', quote, release: true, exemptionId: null, explanation: null, confidence: 'high' });
  const record = { title: 'PWIT-12, Citizen complaint: long red at 5th and Main', text: body, kind: 'work item' };
  const ok = judgeReply(reply('The red at 5th and Main held her close to three minutes'), record, KY_EXEMPTIONS);
  const bad = judgeReply(reply('a sentence that is nowhere in the work item at all'), record, KY_EXEMPTIONS);
  assert.ok(ok.draft, JSON.stringify(ok));
  assert.ok(bad.dropped, 'a quote not in the work item is dropped');
});

test('coverage lines for the panel and the search record', () => {
  assert.deepEqual(workItemCoverageLines(undefined), []);
  assert.deepEqual(workItemCoverageLines({ listed: 2, rest: 6, unreadable: 0, outOfWindow: 0 }),
    ['Work items as records (KRS 61.870(2), "regardless of physical form or characteristics"): 2 work items listed because their summaries share words with the request, with their comments read as you. 6 other work items of the custodians were not listed.']);
  assert.deepEqual(workItemCoverageLines({ listed: 1, rest: 0, unreadable: 1, outOfWindow: 2 }), [
    'Work items as records (KRS 61.870(2), "regardless of physical form or characteristics"): 1 work item listed because its summary shares words with the request, with its comments read as you.',
    '1 work item could not be opened as you, so it is not listed.',
    '2 work items left out because they were created after the date range or last updated before it.']);
  const cov = { workItems: 8, unreadable: [], notSearched: [] };
  const without = coverageLines(cov), withThem = coverageLines({ ...cov, workItemRecords: { listed: 2, rest: 6, unreadable: 0, outOfWindow: 0 } });
  assert.equal(withThem.length, without.length + 1);
  assert.deepEqual(withThem.filter(x => !x.startsWith('Work items as records')), without); // a run without them reads as before
});

test('the seeded comments are fictional, say so, and carry one fictional phone number', () => {
  const all = Object.values(SEED_COMMENTS).flat();
  assert.equal(all.length, 5);
  for (const text of all) {
    assert.ok(text.endsWith('(Fictional sample comment.)'), text);
    assert.ok(!text.includes(String.fromCharCode(8212)) && !text.includes('!'));
  }
  assert.equal(all.filter(t => /\d{3}\D{1,2}\d{3}-\d{4}/.test(t)).length, 1);
  assert.match(SAMPLE_PHONE, /^\(502\) 555-01\d\d$/); // 555-0100 to 555-0199 is reserved for fiction
  // Only the sample custodian's work items carry them, so a one-person site (the sample slice) seeds them too.
  for (const ref of Object.keys(SEED_COMMENTS)) assert.equal(corpus.workItems.find(w => w.ref === ref).assignee, SAMPLE.custodian);
  assert.deepEqual(commentTasks(null).map(t => `${t.ref}:${t.n}`), ['W12:0', 'W12:1', 'W12:2', 'W11:0', 'W11:1']);
  assert.deepEqual(commentTasks(['W11', 'W40']).map(t => t.ref), ['W11', 'W11']);
  assert.equal(commentText({ ref: 'W11', n: 0 }), SEED_COMMENTS.W11[0]);
  assert.equal(commentText({ ref: 'W99', n: 0 }), null);
  // With the comments on them, both still share words with the sample request, so the draft is told so.
  const made = sampleCandidates();
  for (const c of made.candidates) assert.equal(splitByWords(SAMPLE.text, SAMPLE.keywordPhrase, [{ title: c.title, keyword: false, paths: c.paths }]).shares.length, 1);
});

test('"Add the sample comments" shows only on a site seeded before the comments existed, never on a fresh Build', () => {
  const src = readFileSync(new URL('../src/seed/seeder.js', import.meta.url), 'utf8');
  // A fresh Build's state is marked, and its task list carries the comments itself, right after the work items.
  assert.ok(src.includes("if (!st || target) st = { target, todo: tasks(), done: 0, users: {}, names: {}, map: { items: {}, pages: {} }, ...COMMENTS_PLANNED };"));
  assert.match(src, /\{ op: 'items' \},\n\s*\.\.\.commentTasks\(null\),/);
  const fresh = { ...COMMENTS_PLANNED, todo: [], done: 0 };
  // Every step of a fresh Build: before the sample, during the comment tasks, finished, and finished with a comment task skipped.
  assert.equal(needsComments(null), false);
  assert.equal(needsComments(fresh), false);
  assert.equal(needsComments({ ...fresh, todo: commentTasks(null) }), false);
  assert.equal(needsComments({ ...fresh, sampleRequestKey: 'REC-1', comments: 5 }), false);
  assert.equal(needsComments({ ...fresh, sampleRequestKey: 'REC-1' }), false);
  assert.equal(needsComments({ ...fresh, sampleRequestKey: 'REC-1', todo: [{ op: 'week' }] }), false);
  // A site seeded before: offered once its sample exists, while a run that stopped part way is unfinished, then gone.
  assert.equal(needsComments({ todo: [] }), false);
  assert.equal(needsComments({ sampleRequestKey: 'REC-1', todo: [] }), true);
  assert.equal(needsComments({ sampleRequestKey: 'REC-1', comments: 2, todo: [{ op: 'comment', ref: 'W11', n: 0 }] }), true);
  assert.equal(needsComments({ sampleRequestKey: 'REC-1', comments: 5, todo: [] }), false);
  // The setup page shows the button on that answer alone.
  assert.match(readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8'), /\{sample && opts\.seed\.addComments && <Button isDisabled=\{busy\} onClick=\{addComments\}>Add the sample comments<\/Button>\}/);
  assert.match(readFileSync(new URL('../src/index.js', import.meta.url), 'utf8'), /addComments: needsComments\(s\),/);
});

// JUDGE-RUN-1060 FAIL 5 and FAIL 2 together, on the shapes above. On a one-person site (src/setup/plan.js sampleSlice)
// the seeder files only Cassi Owens's slice, every name maps to the one account, and that account also reports REC-1,
// the 18 docket requests (src/seed/week.js summaries) and whatever earlier samples were sent, whose search record pages
// are linked from the custodian's work item. The records to decide, the work item group and the answer key must read
// as they do on a multi-person site.
test('a one-person site lists no records request, no search record page, and keeps the sample counts and the answer key', async () => {
  const { dropOwnPages, logPageIdsIn } = await import('../src/retrieval/candidates.js');
  const { logPageTitle } = await import('../src/ledger/copy.js');
  const l = labels.find(x => x.id === SAMPLE.labelId);
  const DOCKET = ['Storm drain inspection logs, Ridge Creek basin', 'Pothole complaint log, Oak Avenue', 'Street light outage records, Ward 2',
    'Bridge inspection reports, Cutler Road', 'Stop sign placement requests, school zones'];
  const recs = [['REC-1', SAMPLE.summary], ['REC-7', SAMPLE.summary], ['REC-21', 'Traffic signal maintenance tickets, Main Street'],
    ['REC-22', SAMPLE.summary], ...DOCKET.map((t, n) => [`REC-${2 + n}`, `Public records request: ${t}`])];
  const issue = n => `ari:cloud:jira:${CLOUD}:issue/${20000 + n}`;
  const recItems = recs.map(([key, summary], n) => ({ custodian: 'Jordan', relation: 'reported', key, id: issue(n), summary, webUrl: `https://x.atlassian.net/browse/${key}` }));
  const one = items => items.map(g => ({ ...g, custodian: 'Jordan' }));
  const multi = { graphItems: graphItemsFor(['Cassi Owens']), candidates: pagesFor(['Cassi Owens']), requestText: SAMPLE.text, keywordPhrase: SAMPLE.keywordPhrase };
  const site1 = { ...multi, graphItems: [...one(multi.graphItems), ...recItems] };

  // Work items: without the project rule the requests themselves are listed (what the judge saw); with it, the same two as on a demo site.
  const before = pickWorkItems(site1);
  assert.ok(['REC-1', 'REC-21', 'REC-22'].every(k => before.listed.some(w => w.key === k)), before.listed.map(w => w.key).join());
  const after = pickWorkItems({ ...site1, requestProject: 'REC' });
  const demo = pickWorkItems({ ...multi, requestProject: 'REC' });
  assert.deepEqual(after.listed.map(w => w.key), demo.listed.map(w => w.key));
  assert.deepEqual(after.listed.map(w => w.key).sort(), ['PWIT-11', 'PWIT-12']);
  assert.deepEqual([after.rest, after.total, after.requests], [demo.rest, demo.total, recs.length]);
  assert.equal(demo.requests, 0);
  // Another project's key that only starts the same stays a work item.
  assert.equal(pickWorkItems({ ...multi, graphItems: [{ ...recItems[0], key: 'RECX-1' }], requestProject: 'REC' }).listed.length, 1);
  assert.deepEqual(workItemCoverageLines({ listed: 2, rest: 6, unreadable: 0, outOfWindow: 0, requests: 9, project: 'REC' }).at(-1),
    '9 work items in REC left out, with the files on them: they are records requests, not records of this one.');
  assert.deepEqual(workItemCoverageLines({ listed: 2, rest: 6, unreadable: 0, outOfWindow: 0, requests: 1, project: 'REC' }).at(-1),
    '1 work item in REC left out, with the files on it: it is a records request, not a record of this one.');
  assert.equal(workItemCoverageLines({ listed: 2, rest: 6, unreadable: 0, outOfWindow: 0 }).length, 1);

  // Pages: REC-22's search record, linked from PWIT-2 as in the judge run, is dropped; the records and the key match a demo site.
  const at = { webUrl: 'https://x/wiki/p', lastUpdatedAt: '2026-11-14T12:00:00Z' };
  const pages = multi.candidates.map(c => ({ ...c, ...at }));
  const log = { pageAri: `ari:cloud:confluence:${CLOUD}:page/9001`, pageId: '9001', title: logPageTitle('REC-22', '2026-12-07T17:43:37.000Z'), ...at,
    paths: [{ custodian: 'Jordan', relation: 'assigned', workItemKey: 'PWIT-2', workItemSummary: 'x', via: 'content_link' }] };
  const own = dropOwnPages([...pages, log], await logPageIdsIn([...pages, log], k => (k === 'REC-22' ? { responded: { logPageId: '9001' } } : null)));
  assert.equal(own.own, 1);
  const run = { at: '2026-12-07T18:00:00.000Z', ms: 1, queries: [], coverage: { workItems: 8, unreadable: [], notSearched: [] } };
  const ledgerOf = cands => {
    const base = mergeRun(newLedger({ requestKey: 'REC-23', received: '2026-12-07', scope: { ...l.scope, custodians: [{ name: 'Jordan', accountId: 'a1' }], keywordPhrase: l.keywordPhrase } }), run, cands);
    return mergeKeywordHits(base, keywordHits);
  };
  // The keyword search's two hits: P401 (also on the graph) and P405, which no work item links (pageIds as in test/corpusgraph.js).
  const keywordHits = corpus.pages.filter(p => /Main Street signal timing/.test(p.title)).map(p => {
    const id = pages.find(c => c.title === p.title)?.pageId ?? `k${p.ref}`;
    return { pageAri: `ari:cloud:confluence:${CLOUD}:page/${id}`, pageId: id, title: p.title, ...at };
  });
  assert.equal(keywordHits.length, 2);
  const made = workItemCandidates(after.listed, new Map(after.listed.map(w => [w.key, fieldsFor(w.summary)])), l.scope);
  const A = Object.values(ledgerOf([...own.kept, ...made.candidates]).records), D = Object.values(ledgerOf(pages).records);
  const leaked = Object.values(ledgerOf([...pages, log]).records);
  assert.equal(recordsHeading(A), 'Records: 12 (graph 11, keyword 2)'); // the guide's count
  assert.equal(recordsHeading(leaked), 'Records: 13 (graph 12, keyword 2)'); // a search record page counted as a record
  const titles = keyTitles(labels, corpus), ran = { graph: true, keyword: true };
  const key = recs => answerKey({ records: Object.fromEntries(recs.map(r => [r.candidate.pageAri, r])), titles, ran });
  assert.equal(key(A).line, 'Answer key for this seeded request: 4 records answer it. Graph found 3 of 4, keyword 2 of 4, either search 4 of 4. We wrote the key.');
  assert.equal(key(A).line, key(D).line);
  assert.equal(A.filter(r => inWorkItemGroup(r.candidate)).length, 2);
});

test('a work item record keeps its assignee and reporter for the lead ledger, and nothing when Jira sent neither', () => {
  const listed = [{ key: 'PWIT-12', id: 'ari:cloud:jira:c:issue/12', summary: 'x', webUrl: null, tags: [{ custodian: 'Cassi Owens', relation: 'assigned' }] }];
  const f = { summary: 'x', created: '2026-10-01T00:00:00Z', updated: '2026-10-02T00:00:00Z', comment: { total: 0 }, attachment: [] };
  const win = { from: '2026-09-01', to: '2027-02-28' };
  assert.equal(workItemCandidates(listed, new Map([['PWIT-12', f]]), win).candidates[0].workItem.people, undefined);
  const withPeople = { ...f, assignee: { accountId: 'c', displayName: 'Cassi Owens' }, reporter: { accountId: 'j', displayName: 'Jennifer Evans' } };
  assert.deepEqual(workItemCandidates(listed, new Map([['PWIT-12', withPeople]]), win).candidates[0].workItem.people,
    [{ accountId: 'c', name: 'Cassi Owens', role: 'assignee' }, { accountId: 'j', name: 'Jennifer Evans', role: 'reporter' }]);
});
