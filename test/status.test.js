import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newStatusToken, tokenShapeOk, statusKey, statusOfKey } from '../src/status/token.js';
import { outputKeyFor, serveStatus, OUTPUT_KEYS } from '../src/status/page.js';
import { renderLetter } from '../src/ledger/letter.js';

const ledger = (extra = {}) => ({ requestKey: 'REC-7', received: '2026-11-27', records: {}, ...extra });
const NOW = '2026-11-30T15:00:00.000Z';
const GOOD = newStatusToken();
const lookups = (map, calls = []) => ({
  issueFor: async t => { calls.push(t); return map.issue?.[t] ?? null; },
  ledgerFor: async k => map.ledger?.[k] ?? null,
  now: NOW,
});
const serve = (l, token = GOOD) => serveStatus(token, lookups({ issue: { [GOOD]: 'REC-7' }, ledger: { 'REC-7': l } }));

test('tokens are 32 random bytes in base64url, and differ each time', () => {
  assert.equal(GOOD.length, 43);
  assert.ok(tokenShapeOk(GOOD));
  assert.notEqual(newStatusToken(), newStatusToken());
  assert.equal(statusKey('abc'), 'status:abc');
  assert.equal(statusOfKey('REC-7'), 'status-of:REC-7');
});

test('outputKeyFor: one key per requester state', () => {
  assert.equal(outputKeyFor({ status: { state: 'not-started' } }), 'in-progress');
  assert.equal(outputKeyFor({ status: { state: 'in-progress' }, notice: null }), 'in-progress');
  assert.equal(outputKeyFor({ status: { state: 'in-progress' }, notice: { on: '2026-12-01', promised: '2026-12-15' } }), 'delay-notice');
  assert.equal(outputKeyFor({ status: { state: 'overdue', by: '2026-12-15' }, notice: { on: '2026-12-01', promised: '2026-12-15' } }), 'overdue');
  assert.equal(outputKeyFor({ status: { state: 'overdue', by: '2026-12-07' }, notice: null }), 'overdue');
  assert.equal(outputKeyFor({ status: { state: 'answered', on: '2026-12-02' } }), 'answered');
  for (const v of [{}, null, undefined, { status: { state: 'something-new' } }]) assert.equal(outputKeyFor(v), 'not-valid');
});

test('serveStatus returns only an outputKey, picked from the stored ledger', async () => {
  assert.deepEqual(await serve(ledger()), { outputKey: 'in-progress' });
  assert.deepEqual(await serve(ledger({ delayNotice: { at: '2026-11-28T15:00:00.000Z' }, delay: { availableOn: '2026-12-15' } })), { outputKey: 'delay-notice' });
  assert.deepEqual(await serve(ledger({ received: '2026-11-02' })), { outputKey: 'overdue' });
  assert.deepEqual(await serve(ledger({ responded: { at: '2026-11-30T14:00:00.000Z', ledgerHash: 'abcdef0123456789abcd' } })), { outputKey: 'answered' });
});

test('a malformed token is refused before any lookup', async () => {
  for (const bad of [undefined, '', 'short', `${GOOD}x`, `${GOOD.slice(0, 42)}/`, ['a', 'b']]) {
    const calls = [];
    const res = await serveStatus(bad, lookups({ issue: { [GOOD]: 'REC-7' }, ledger: { 'REC-7': ledger() } }, calls));
    assert.equal(calls.length, 0);
    assert.deepEqual(res, { outputKey: 'not-valid' });
  }
});

test('an unknown token and a token with no ledger get the same answer as a malformed one', async () => {
  assert.deepEqual(await serveStatus(newStatusToken(), lookups({ issue: {}, ledger: {} })), { outputKey: 'not-valid' });
  assert.deepEqual(await serveStatus(GOOD, lookups({ issue: { [GOOD]: 'REC-7' }, ledger: {} })), { outputKey: 'not-valid' });
});

// The manifest holds the pages. Every key the function can pick must exist there as a 200 text/html output,
// with no output the function never picks, and no page may carry a script, an asset or a link.
test('manifest: responsive-status is static, with exactly the output keys the function picks', () => {
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  const block = m.slice(m.indexOf('- key: responsive-status'), m.indexOf('jira:workflowValidator:'));
  assert.match(block, /type: static/);
  assert.doesNotMatch(block, /type: dynamic/);
  const outputs = block.split(/\n {10}- key: /).slice(1);
  assert.deepEqual(outputs.map(o => o.split('\n')[0]).sort(), [...OUTPUT_KEYS].sort());
  for (const o of outputs) {
    assert.match(o, /statusCode: 200\n/);
    assert.match(o, /contentType: text\/html; charset=utf-8\n/);
    assert.doesNotMatch(o, /<script|<img|<link|<style|src=|href=|—|!<\/p>/);
  }
});

test('the letter carries the status line only when a URL is given', () => {
  const l = { requestKey: 'REC-7', received: '2026-11-27', records: {}, scope: { custodians: [], from: '2026-09-01', to: '2026-11-27', keywordPhrase: 'x' }, delay: null };
  const without = renderLetter(l, { agency: 'A', today: '2026-12-02' });
  const withUrl = renderLetter(l, { agency: 'A', today: '2026-12-02', statusUrl: 'https://x.webtrigger.atlassian.app/public/1?token=abc' });
  assert.doesNotMatch(without, /Track this request/);
  assert.match(withUrl, /Track this request without signing in: https:\/\/x\.webtrigger\.atlassian\.app\/public\/1\?token=abc/);
});

test('toAdf makes a trailing https URL a link and leaves other lines as plain text', async () => {
  const { toAdf } = await import('../src/ledger/letter.js');
  const doc = toAdf('Search record abc\nTrack this request without signing in: https://example.com/x?token=t');
  assert.deepEqual(doc.content[0].content, [{ type: 'text', text: 'Search record abc' }]);
  assert.deepEqual(doc.content[1].content[1], { type: 'text', text: 'https://example.com/x?token=t', marks: [{ type: 'link', attrs: { href: 'https://example.com/x?token=t' } }] });
});
