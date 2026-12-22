import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLedger, mergeRun, setRelevance, setDisclosure, canRespond } from '../src/ledger/state.js';
import { taskPlans, askedTask, refreshTask, closeTask, pickTaskType, sourcesLines } from '../src/ledger/collect.js';
import { renderLetter } from '../src/ledger/letter.js';
import { renderLogPage } from '../src/ledger/logpage.js';
import { buildCandidates } from '../src/retrieval/candidates.js';
import { dueDate } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const H = new Set(KY_HOLIDAYS.dates);
const CASSI = { name: 'Cassi Owens', accountId: 'acc-cassi' }, RYAN = { name: 'Ryan Lee', accountId: 'acc-ryan' };
const SCOPE = { custodians: [CASSI, RYAN], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
const ari = id => `ari:cloud:confluence:c:page/${id}`;
const cand = (id, title) => ({ pageAri: ari(id), pageId: id, title, webUrl: `https://x/wiki/pages/${id}`, lastUpdatedAt: '2026-11-13T22:38:20Z', paths: [{ custodian: 'Cassi Owens', relation: 'assigned', workItemKey: 'PWIT-11', via: 'content_link' }] });
const run = { at: '2026-11-30T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } };
const DEFAULT_TASKS = ['Email', 'Shared drives', 'Paper files'].map(source => ({ source, status: 'Not collected' }));
const OPTS = { agency: 'City of Ashford, Kentucky, Public Works IT (fictional)', today: '2026-12-03' };

// Received Monday 2026-11-30: due Monday 2026-12-07, so the custodians' date is Friday 2026-12-04.
function ready() {
  let l = { ...newLedger({ requestKey: 'REC-2', received: '2026-11-30', scope: SCOPE }), collectionTasks: DEFAULT_TASKS };
  l = mergeRun(l, run, [cand('1', 'Corridor retiming field notes')]);
  l = setRelevance(l, ari('1'), true, 'Field notes on the corridor');
  return setDisclosure(l, ari('1'), true);
}
const plans = l => taskPlans({ requestKey: l.requestKey, requestUrl: 'https://x/browse/REC-2', scope: l.scope, received: l.received, tasks: l.collectionTasks });
const asked = (l, keys = ['PWIT-50', 'PWIT-51']) => ({ ...l, collectionTasks: [...l.collectionTasks, ...plans(l).map((p, i) => askedTask(p, keys[i], '2026-12-01'))] });
const done = (author, text, resolved = '2026-12-02T15:00:00.000Z') => ({
  status: { name: 'Done', statusCategory: { key: 'done' } }, resolutiondate: resolved,
  comment: { comments: [{ author: { accountId: author }, body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }] },
});

test('one task per custodian with the due date a business day before the deadline', () => {
  const l = ready();
  assert.equal(dueDate('2026-11-30', H), '2026-12-07');
  const p = plans(l);
  assert.deepEqual(p.map(x => [x.custodian.name, x.due]), [['Cassi Owens', '2026-12-04'], ['Ryan Lee', '2026-12-04']]);
  assert.equal(p[0].summary, 'Records search for REC-2: check your email, shared drives and paper files');
  for (const s of ['Main Street signal timing', '2026-09-01 to 2027-02-28', '2026-12-04', 'Nothing further', 'https://x/browse/REC-2']) assert.ok(p[0].description.includes(s), s);
  assert.equal(plans(asked(l)).length, 0, 'a custodian already asked is not asked twice');
  const one = { ...l, scope: { ...SCOPE, custodians: [CASSI, { name: 'Cassi Owens', accountId: 'acc-cassi' }] } };
  assert.equal(plans(one).length, 1, 'one person on the site: one task, however many demo custodians mapped onto them');
  // A deadline on a Monday after a holiday weekend still lands on a business day.
  const thanksgiving = taskPlans({ requestKey: 'REC-3', scope: SCOPE, received: '2026-11-19', tasks: [] });
  assert.equal(dueDate('2026-11-19', H), '2026-11-30');
  assert.equal(thanksgiving[0].due, '2026-11-25', 'skips the weekend and the Thanksgiving closures back to Wednesday');
});

test('an asked, unanswered custodian blocks the response and names them', () => {
  const r = canRespond(asked(ready()));
  assert.equal(r.ok, false);
  assert.equal(r.reasons.length, 1);
  assert.match(r.reasons[0], /Cassi Owens \(PWIT-50\) and Ryan Lee \(PWIT-51\)/);
});

test('Done with "Nothing further" from the custodian unblocks; any other answer needs the clerk', () => {
  let l = asked(ready(), ['PWIT-50']);
  l = { ...l, scope: { ...SCOPE, custodians: [CASSI] } };
  const [i] = [l.collectionTasks.findIndex(t => t.issueKey)];
  const t = refreshTask(l.collectionTasks[i], done('acc-cassi', 'Nothing further.'));
  assert.deepEqual([t.status, t.answer, t.answeredAt], ['answered', 'nothing further', '2026-12-02']);
  assert.equal(canRespond({ ...l, collectionTasks: l.collectionTasks.with(i, t) }).ok, true);

  const found = refreshTask(l.collectionTasks[i], done('acc-cassi', 'Two emails from the vendor, in my Outlook folder Signals.'));
  assert.equal(found.answer, 'see comment');
  assert.match(found.note, /Two emails/);
  const r = canRespond({ ...l, collectionTasks: l.collectionTasks.with(i, found) });
  assert.match(r.reasons.join(' '), /Cassi Owens \(PWIT-50\) answered/);

  const byClerk = refreshTask(l.collectionTasks[i], done('acc-dana', 'Nothing further.'));
  assert.equal(byClerk.answer, 'see comment', 'only the custodian\'s own comment counts as their answer');
  const open = refreshTask(t, { status: { statusCategory: { key: 'indeterminate' } }, comment: { comments: [] } });
  assert.equal(open.status, 'asked', 'reopened work goes back to waiting');
});

test('closing without an answer needs a reason and then unblocks', () => {
  const l = asked({ ...ready(), scope: { ...SCOPE, custodians: [CASSI] } }, ['PWIT-50']);
  assert.throws(() => closeTask(l, 'PWIT-50', '  ', '2026-12-04'), /reason/);
  assert.throws(() => closeTask(l, 'PWIT-99', 'x', '2026-12-04'), /Unknown/);
  const c = closeTask(l, 'PWIT-50', 'Out on leave until January; IT searched the mailbox.', '2026-12-04');
  assert.equal(canRespond(c).ok, true);
  assert.deepEqual(c.collectionTasks.at(-1).closed, { reason: 'Out on leave until January; IT searched the mailbox.', at: '2026-12-04' });
});

test('a ledger that never asked passes as before, and its letter and log page are unchanged', () => {
  const l = ready();
  assert.deepEqual(canRespond(l), { ok: true, reasons: [] });
  assert.deepEqual(sourcesLines(l), []);
  assert.equal(renderLetter(l, OPTS), renderLetter({ ...l, collectionTasks: [] }, OPTS));
  assert.ok(!renderLogPage(l, OPTS).includes('Custodians asked'));
});

test('collection task keys are excluded from candidates', () => {
  const i = key => ({ key, summary: key });
  const p = (id, title) => ({ id: ari(id), pageId: id, title, lastUpdatedAt: '2026-10-01T00:00:00Z' });
  const rows = {
    workItems: [{ custodian: 'Cassi Owens', relation: 'assigned', i: i('PWIT-11') }, { custodian: 'Cassi Owens', relation: 'assigned', i: i('PWIT-50') }],
    contentRows: [{ custodian: 'Cassi Owens', relation: 'assigned', i: i('PWIT-11'), p: p('1', 'Field notes') }, { custodian: 'Cassi Owens', relation: 'assigned', i: i('PWIT-50'), p: p('9', 'Search record REC-2 task page') }],
    remoteRows: [{ custodian: 'Cassi Owens', relation: 'assigned', i: i('PWIT-50'), r: { webUrl: 'https://x/wiki/pages/8' } }],
    hydrated: new Map(),
  };
  const r = buildCandidates(rows, SCOPE, ['PWIT-50']);
  assert.deepEqual(r.candidates.map(c => c.title), ['Field notes']);
  assert.equal(r.coverage.workItems, 1);
  assert.equal(r.coverage.unresolvedLinks, 0);
  assert.equal(buildCandidates(rows, SCOPE).candidates.length, 2, 'nothing excluded by default');
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(src, /exclude = await ownTaskKeys\(ledger\)/, 'the request search passes the task keys');
});

test('the letter names who reported and the date, and uses no word from the forbidden list in test/copy.test.js', () => {
  let l = asked(ready());
  const [a, b] = [l.collectionTasks.length - 2, l.collectionTasks.length - 1];
  l = { ...l, collectionTasks: l.collectionTasks.with(a, refreshTask(l.collectionTasks[a], done('acc-cassi', 'Nothing further'))) };
  l = closeTask(l, 'PWIT-51', 'Did not answer by the deadline; IT searched the mailbox for the phrase and found nothing.', '2026-12-04');
  assert.ok(canRespond(l).ok);
  const t = renderLetter(l, OPTS);
  assert.match(t, /Sources outside Jira and Confluence/);
  assert.match(t, /- Cassi Owens: asked 2026-12-01, reported 2026-12-02: nothing further\./);
  assert.match(t, /- Ryan Lee: asked 2026-12-01, no answer before this response\. The agency's note: Did not answer/);
  assert.ok(t.includes('These are the custodians\' own reports.'));
  const avoided = ['clerks already use JSM for records requests', 'FedRAMP authorized for state government', 'complete search', 'prevents', '16 of 16', 'never later than the AG', String.fromCharCode(8212), 'certif', 'complete', 'all records', 'guarantee'];
  const para = sourcesLines(l).join('\n').toLowerCase();
  for (const w of avoided) assert.ok(!para.includes(w.toLowerCase()), `letter paragraph says "${w}"`);
  const h = renderLogPage(l, OPTS);
  for (const s of ['Custodians asked', 'PWIT-50', 'Nothing further', 'Did not answer by the deadline']) assert.ok(h.includes(s), s);
  assert.ok(!/<td>Custodian<\/td>/.test(h), 'custodian tasks are not repeated in the source table');
});

test('the work item type is Task when the project has one, else the first that is not a subtask', () => {
  assert.equal(pickTaskType([{ id: '1', name: 'Epic' }, { id: '2', name: 'Task' }]).id, '2');
  assert.equal(pickTaskType([{ id: '3', name: 'Subtask', subtask: true }, { id: '4', name: 'Story' }]).id, '4');
  assert.equal(pickTaskType([]), null);
});
