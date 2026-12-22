import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueTitle, coverageTone, notSearchedLine } from '../src/ledger/copy.js';
import { allPeople, PEOPLE_PAGE } from '../src/rovo.js';
import { webUrlOk, browserRunError } from '../src/retrieval/run.js';

const src = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

// Clock: the days left show in the title as well as the body.
test('the clock box title carries the days left, or the days late', () => {
  assert.equal(dueTitle('2026-12-21', 5), 'Decision due 2026-12-21, 5 business days left');
  assert.equal(dueTitle('2026-12-21', 1), 'Decision due 2026-12-21, 1 business days left');
  assert.equal(dueTitle('2026-12-21', 0), 'Decision due 2026-12-21, 0 business days left');
  assert.equal(dueTitle('2026-12-21', -2), 'Decision due 2026-12-21, 2 business days late');
  assert.equal(src('frontend/panel.jsx').includes('title={dueTitle(v.due, v.daysLeft, ky ? undefined : L.unitDays)}'), true);
});

// Coverage box: recolored only. Information unless the Teamwork Graph refused something.
test('the coverage box is a warning only when a query was refused; it stays where it is', () => {
  const refused = notSearchedLine({ query: 'workItems', custodian: 'Ana', errors: ['Not permitted to query this organization.'] });
  const failed = notSearchedLine({ query: 'workItems', custodian: 'Ana', errors: ['timeout'] });
  assert.match(refused, /refused this query/);
  assert.equal(coverageTone([refused]), 'warning');
  assert.equal(coverageTone([failed]), 'information', 'a failed query is not a refusal');
  assert.equal(coverageTone(['Searched: 4 records.']), 'information');
  assert.equal(coverageTone(undefined), 'information');
  const panel = src('frontend/panel.jsx');
  assert.match(panel, /<SectionMessage appearance=\{v\.graphFailed \? 'warning' : coverageTone\(v\.coverage\)\} title="What this search covered">/);
  // The box stays under the records-count line, above the records heading, as before.
  assert.ok(panel.indexOf('title="What this search covered"') < panel.indexOf("{recs.length > 0 && <Heading as=\"h4\">{recordsHeading"));
});

// First run: no "Nobody is connected" box until the graph has traced something.
test('the people box is hidden until a keyword hit has been traced', () => {
  const panel = src('frontend/panel.jsx');
  assert.match(panel, /function People\(\{ g, saved, draft, onAdd \}\) \{\n  \/\/ Nothing traced yet[^\n]*\n  if \(!g \|\| !g\.traced\) return null;/);
  assert.match(panel, /\{!g\.people\.length && <Text>Nobody is connected/);
});

test('the index-lag line sits as a warning directly under the search buttons, not in the records list', () => {
  const panel = src('frontend/panel.jsx');
  const group = panel.indexOf('<Button appearance="primary" isDisabled={!!busy || !!drafting || !v.ledger.scope.custodians.length || !v.ledger.scope.keywordPhrase} onClick={both}');
  const lag = panel.indexOf('<SectionMessage appearance="warning"><Text>{v.indexLine}</Text></SectionMessage>');
  assert.ok(group > 0 && lag > group, 'the warning follows the search buttons');
  assert.ok(panel.slice(group, lag).includes('</ButtonGroup>'), 'and comes right after their group');
  assert.equal(panel.split('{v.indexLine}').length - 1, 1, 'shown once');
  assert.match(src('frontend/setup.jsx'), /Confluence can take several hours to index pages it has just created/);
});

// Spinners on the three loading states that were bare text.
test('the loading states show a spinner', () => {
  assert.match(src('frontend/panel.jsx'), /\{\(busy \|\| drafting\) && <Inline space="space\.100" alignBlock="center"><Spinner size="small" \/><Text>\{busy \|\| drafting\}<\/Text><\/Inline>\}/);
  assert.match(src('frontend/docket.jsx'), /if \(!d\) return <Inline space="space\.100" alignBlock="center"><Spinner size="small" \/><Text>Loading the docket\.\.\.<\/Text><\/Inline>;/);
  assert.match(src('frontend/requester.jsx'), /if \(!v\) return <Inline space="space\.100" alignBlock="center"><Spinner size="small" \/><Text>Loading\.\.\.<\/Text><\/Inline>;/);
});

test('the public log shows a load failure as an error box, and says the caveat once', () => {
  const log = src('frontend/publiclog.jsx');
  assert.match(log, /if \(v\.error\) return <SectionMessage appearance="error"><Text>The log could not be loaded\. Try again later\.<\/Text><\/SectionMessage>;/);
  assert.equal(log.split('These counts cover only the requests in the table below').length - 1, 0, 'the repeated caveat is gone');
  assert.match(log, /Not a full list of the agency's requests/, 'the first caveat stays');
});

test('the full-width buttons are wrapped, and the duplicate overlap line is gone', () => {
  const panel = src('frontend/panel.jsx');
  assert.match(panel, /<Inline><Button isDisabled=\{!!busy \|\| !!drafting\} onClick=\{wholeResponse\}>\{PREVIEW_BUTTON\}<\/Button><\/Inline>/);
  assert.match(panel, /<Inline><Button isDisabled=\{!!busy\} onClick=\{check\}>/);
  assert.doesNotMatch(panel, /overlapLine\(/, 'the overlap line is no longer printed under the records');
});

test('the Delay form labels its explanation and its date', () => {
  const panel = src('frontend/panel.jsx');
  assert.match(panel, /<Label labelFor="delay-explanation">Explanation<\/Label>/);
  assert.match(panel, /<TextArea id="delay-explanation"/);
  assert.match(panel, /<Label labelFor="delay-available">Earliest date records are available<\/Label>/);
  assert.match(panel, /<DatePicker id="delay-available"/);
});

// Rovo people: every page, not the first 200.
test('the people list pages past 200 users', async () => {
  const users = Array.from({ length: 250 }, (_, i) => ({ accountId: `u${i}`, displayName: `Person ${i}`, accountType: 'atlassian', active: true }));
  const asked = [];
  const got = await allPeople(async startAt => { asked.push(startAt); return users.slice(startAt, startAt + PEOPLE_PAGE); });
  assert.equal(got.length, 250);
  assert.deepEqual(asked, [0, 100, 200], 'three pages, stopping at the short one');
  assert.deepEqual(got[249], { name: 'Person 249', accountId: 'u249' });
});

test('the people list drops apps and stops on a page that is short', async () => {
  const page = [{ accountId: 'a', displayName: 'Ana', accountType: 'atlassian', active: true }, { accountId: 'b', displayName: 'Bot', accountType: 'app', active: true }];
  const asked = [];
  const got = await allPeople(async startAt => { asked.push(startAt); return page; });
  assert.deepEqual(got.map(p => p.accountId), ['a'], 'an app is not a person');
  assert.deepEqual(asked, [0], 'a page shorter than a full one ends the walk');
});

// https only for a link in a browser-sent record.
test('a record link from the browser must be https', () => {
  assert.equal(webUrlOk('https://example.atlassian.net/wiki/spaces/A/pages/1'), true);
  assert.equal(webUrlOk('http://example.atlassian.net/wiki/x'), false);
  assert.equal(webUrlOk('javascript:alert(1)'), false);
  assert.equal(webUrlOk(42), false);
  assert.equal(webUrlOk('https://x.example/' + 'a'.repeat(2000)), false, 'and no longer than 2000');
  const sent = { candidates: [], graphItems: [], run: { queries: [], coverage: { unreadable: [], notSearched: [], workItems: 0 }, at: '2026-12-12T10:00:00.000Z' } };
  assert.equal(browserRunError(sent), null);
  const page = { pageAri: 'ari:cloud:confluence:c1:page/42', title: 'Notes', paths: [] };
  assert.equal(browserRunError({ ...sent, candidates: [{ ...page, webUrl: 'https://example.atlassian.net/wiki/x' }] }), null);
  assert.match(browserRunError({ ...sent, candidates: [{ ...page, webUrl: 'http://example.atlassian.net/wiki/x' }] }), /not https/);
});

// Guard and LOG_SPACE checks in the server code.
test('the first-run view guards a failed Jira read, and pick validates the space key before it writes', () => {
  const index = src('index.js');
  assert.match(index, /receivedDefault: issue\?\.ok && issue\.json\?\.fields\?\.created \? localDate\(issue\.json\.fields\.created\) : null/);
  const provision = src('setup/provision.js');
  const pick = provision.slice(provision.indexOf('export async function pickContainer'));
  assert.ok(pick.indexOf('validSpaceKey(key)') < pick.indexOf("kv.set(LOG_SPACE, key)"), 'checked before LOG_SPACE is written');
});

test('outside Kentucky the clock title uses the law\'s own unit, and a request with no counted clock says so', () => {
  assert.equal(dueTitle('2027-01-13', 3, 'working days'), 'Decision due 2027-01-13, 3 working days left');
  assert.equal(dueTitle(null, null, 'working days'), 'No due date counted');
});
