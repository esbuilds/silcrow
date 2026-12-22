// Who sees what a rerun found, and who can post it. The handler under test is the real one: node can't import
// src/index.js, so its source is cut out of the file and run against a fake store, Jira and Confluence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rerunHarness, sentLedger, find, SECRET } from './rerunharness.js';

const kept = { at: '2026-12-18T10:00:00.000Z', sealedAt: '2026-11-19T15:00:00.000Z', failed: 0, before: [find('3', SECRET)], after: [find('4', 'Signal retiming memo')] };
const store = () => ({ 'ledger:REC-1': sentLedger(), 'rerun:REC-1': structuredClone(kept) });
const says = x => JSON.stringify(x);

test('rerun: someone who cannot open a page never gets its title, link or path, only that there is one', async () => {
  for (const status of [403, 404]) {
    const h = rerunHarness({ store: store(), pages: { 3: status, 4: { title: 'Signal retiming memo', version: 2 } } });
    const { rerun } = await h.rerun({ op: 'read' }, 'viewer');
    assert.ok(!says(rerun).includes(SECRET), `${status}: the title stays out`);
    assert.ok(!says(rerun).includes('pages/3') && !says(rerun).includes('page/3'), `${status}: so do the link and the page id`);
    assert.equal(rerun.before.length, 0);
    assert.deepEqual(rerun.after.map(c => c.title), ['Signal retiming memo']);
    assert.deepEqual([rerun.denied, rerun.unread], [1, 0]);
  }
});

test('rerun: a page that could not be read just now is unknown, not gone and not named', async () => {
  for (const answer of [500, 429, new Error('network')]) {
    const h = rerunHarness({ store: store(), pages: { 3: answer, 4: { title: 'Signal retiming memo', version: 2 } } });
    const { rerun } = await h.rerun({ op: 'read' }, 'clerk');
    assert.ok(!says(rerun).includes(SECRET));
    assert.deepEqual([rerun.denied, rerun.unread], [0, 1]);
  }
});

test('rerun: a page in the trash is not named', async () => {
  const h = rerunHarness({ store: store(), pages: { 3: { title: SECRET, version: 1, status: 'trashed' }, 4: 404 } });
  const { rerun } = await h.rerun({ op: 'read' }, 'clerk');
  assert.ok(!says(rerun).includes(SECRET));
  assert.equal(rerun.denied, 2);
});

test('rerun: someone who can open the pages sees them under the title each has now, with its path', async () => {
  const h = rerunHarness({ store: store(), pages: { 3: { title: 'Renamed since', version: 5 }, 4: { title: 'Signal retiming memo', version: 2 } } });
  const { rerun } = await h.rerun({}, 'clerk');
  assert.deepEqual([...rerun.before, ...rerun.after].map(c => [c.title, c.version]), [['Renamed since', 5], ['Signal retiming memo', 2]]);
  assert.match(rerun.paths[rerun.before[0].pageAri].join(' '), /Cassi Owens \(assigned\), PWIT-11, linked from, Renamed since/);
  assert.deepEqual(h.store['rerun:REC-1'], kept, 'the stored result is only read');
});

test('rerun: the internal note needs Resolve issues; without it nothing is posted', async () => {
  const pages = { 3: { title: SECRET, version: 1 }, 4: { title: 'Signal retiming memo', version: 2 } };
  const h = rerunHarness({ store: store(), pages });
  const r = await h.rerun({ op: 'note' }, 'viewer');
  assert.match(r.error, /Resolve issues permission/);
  assert.equal(h.posts.length, 0);
  assert.deepEqual(h.store['rerun:REC-1'], kept);
  const ok = await h.rerun({ op: 'note' }, 'clerk');
  assert.equal(ok.error, undefined);
  assert.equal(h.posts.length, 1);
  assert.deepEqual(h.posts[0].body.properties, [{ key: 'sd.public.comment', value: { internal: true } }]);
  assert.ok(h.store['rerun:REC-1'].noted);
});

test('rerun: the internal note names only what the person posting it can open, and says it left some out', async () => {
  const h = rerunHarness({ store: store(), pages: { 3: 404, 4: 500 } });
  await h.rerun({ op: 'note' }, 'clerk');
  const text = says(h.posts[0].body.body);
  assert.ok(!text.includes(SECRET) && !text.includes('Signal retiming memo'));
  assert.match(text, /One page isn't named here, because the person who posted this note can't open it/);
  assert.match(text, /One page couldn't be read just now/);
  assert.ok(!text.includes('reached no records'), 'a hidden find is never reported as nothing found');
});

