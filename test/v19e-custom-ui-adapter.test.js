import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPS, READS, makeAdapter } from '../static/review/src/adapter.js';

const fake = answers => {
  const calls = [];
  const invoke = async (name, payload) => { calls.push([name, payload]); const a = answers.shift(); if (a instanceof Error) throw a; return a; };
  return { calls, invoke };
};

test('every operation maps to a resolver the issue panel module defines', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  for (const name of Object.values(OPS)) assert.match(src, new RegExp(`resolver\\.define\\('${name}'`), name);
});

test('a view for another request is refused, not shown', async () => {
  const { invoke } = fake([{ issueKey: 'REC-9', ledger: null }]);
  await assert.rejects(makeAdapter(invoke, { issueKey: 'REC-1' })('loadReview'), /REC-9/);
});

test('reads retry, writes never do', async () => {
  const boom = new Error('network');
  const r = fake([boom, boom, { issueKey: 'REC-1' }]);
  assert.equal((await makeAdapter(r.invoke, { issueKey: 'REC-1' })('loadReview')).issueKey, 'REC-1');
  assert.equal(r.calls.length, 3);
  const w = fake([boom, { issueKey: 'REC-1' }]);
  await assert.rejects(makeAdapter(w.invoke, { issueKey: 'REC-1' })('decide', { pageAri: 'a' }), /network/);
  assert.equal(w.calls.length, 1);
  assert.ok(!READS.has('decide') && !READS.has('send'));
});

test('a repeat while a write is in flight makes no second call', async () => {
  let release;
  const calls = [];
  const invoke = (name, p) => { calls.push(name); return new Promise(r => { release = () => r({ issueKey: 'REC-1' }); }); };
  const call = makeAdapter(invoke, { issueKey: 'REC-1' });
  const a = call('send', { attest: {} }), b = call('send', { attest: {} });
  release();
  assert.equal(await a, await b);
  assert.deepEqual(calls, ['respond']);
});

test('writes carry the last rev the server reported; reads do not', async () => {
  const r = fake([{ issueKey: 'REC-1', snapshot: { rev: 27 } }, { issueKey: 'REC-1', snapshot: { rev: 28 } }, { issueKey: 'REC-1' }]);
  const call = makeAdapter(r.invoke, { issueKey: 'REC-1' });
  await call('loadReview');
  await call('decide', { pageAri: 'a' });
  await call('loadReview');
  assert.deepEqual(r.calls.map(c => c[1]), [{}, { pageAri: 'a', rev: 27 }, {}]);
});

test('no request key in the context: no adapter', () => {
  assert.throws(() => makeAdapter(async () => ({}), {}), /request key/);
});

test('the built resource loads nothing from outside itself', () => {
  const dir = new URL('../static/review/dist/', import.meta.url);
  const html = readFileSync(new URL('index.html', dir), 'utf8');
  assert.match(html, /src="\.\/main\.js"/);
  assert.match(html, /href="\.\/review\.css"/);
  assert.doesNotMatch(html + readFileSync(new URL('review.css', dir), 'utf8'), /https?:\/\//);
});
