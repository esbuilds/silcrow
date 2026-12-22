import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickModel, chatRequest } from '../src/drafts/model.js';

// Dec 10: the same record was withheld under (1)(j) in some runs and released in others, because the chat call sent no
// temperature. The request body must ask for temperature 0.
test('chatRequest asks for temperature 0 and passes the model and messages through', () => {
  const messages = [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }];
  assert.deepEqual(chatRequest('claude-haiku-5-5', messages), { model: 'claude-haiku-5-5', messages, temperature: 0 });
});

const m = (model, status, cls) => ({ model, status, class: cls, pricing: { inputCreditsPerMillionTokens: 1, outputCreditsPerMillionTokens: 5 } });

test('pickModel returns the active model of the requested class', () => {
  const models = [m('s-1', 'active', 'sonnet'), m('h-1', 'active', 'haiku')];
  assert.equal(pickModel(models), 'h-1');
  assert.equal(pickModel(models, 'sonnet'), 's-1');
});

test('pickModel ignores deprecated models', () => {
  assert.equal(pickModel([m('h-old', 'deprecated', 'haiku'), m('h-new', 'active', 'haiku')]), 'h-new');
});

test('pickModel returns null when no active model has the class', () => {
  assert.equal(pickModel([m('h-old', 'deprecated', 'haiku'), m('s-1', 'active', 'sonnet')]), null);
  assert.equal(pickModel([]), null);
});

test('pickModel returns the first of two active models of one class', () => {
  assert.equal(pickModel([m('h-a', 'active', 'haiku'), m('h-b', 'active', 'haiku')]), 'h-a');
});

const priced = (model, status, cls, n) => ({ model, status, class: cls, pricing: { inputCreditsPerMillionTokens: n, outputCreditsPerMillionTokens: n } });

test('pickModel picks the cheapest active model of the class, as in the live list', () => {
  const live = [priced('claude-haiku-4-5-20251001', 'active', 'haiku', 10), priced('claude-sonnet-4-6', 'active', 'sonnet', 30), priced('claude-sonnet-5-5', 'active', 'sonnet', 20), priced('claude-haiku-5-5', 'active', 'haiku', 5)];
  assert.equal(pickModel(live), 'claude-haiku-5-5');
  assert.equal(pickModel(live, 'sonnet'), 'claude-sonnet-5-5');
});

test('pickModel sorts a model without pricing last', () => {
  assert.equal(pickModel([{ model: 'h-nopr', status: 'active', class: 'haiku' }, priced('h-priced', 'active', 'haiku', 9)]), 'h-priced');
});

// Final review #10: on a price tie, the newest model of the class, by the version numbers in its id.
const LIVE = [
  priced('claude-haiku-4-5-20251001', 'active', 'haiku', 10), priced('claude-haiku-5-5', 'active', 'haiku', 5),
  priced('claude-sonnet-4-5-20250929', 'deprecated', 'sonnet', 20), priced('claude-sonnet-4-6', 'active', 'sonnet', 30),
  priced('claude-sonnet-5', 'active', 'sonnet', 20), priced('claude-sonnet-5-5', 'active', 'sonnet', 20),
  priced('claude-opus-4-6', 'active', 'opus', 50), priced('claude-opus-4-7', 'active', 'opus', 50), priced('claude-opus-4-8', 'active', 'opus', 50),
  priced('claude-opus-5', 'active', 'opus', 50), priced('claude-opus-5-5', 'active', 'opus', 40),
];

test('pickModel on the live-shaped list: cheapest first, then the newest on a tie', () => {
  assert.equal(pickModel(LIVE), 'claude-haiku-5-5');
  assert.equal(pickModel(LIVE, 'sonnet'), 'claude-sonnet-5-5', 'claude-sonnet-5 and 5-5 tie at 20; 5-5 is newer');
  assert.equal(pickModel([...LIVE].reverse(), 'sonnet'), 'claude-sonnet-5-5', 'list order no longer decides');
  assert.equal(pickModel(LIVE, 'opus'), 'claude-opus-5-5');
  assert.equal(pickModel(LIVE.filter(m => m.model !== 'claude-opus-5-5'), 'opus'), 'claude-opus-5', 'a five-way tie at 50');
});

test('pickModel reads a date suffix as a snapshot, not a newer version', () => {
  assert.equal(pickModel([priced('claude-sonnet-4-5-20250929', 'active', 'sonnet', 9), priced('claude-sonnet-4-6', 'active', 'sonnet', 9)], 'sonnet'), 'claude-sonnet-4-6');
});
