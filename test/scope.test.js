import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanScope, scopeInputError, isSampleScope, PHRASE_MAX } from '../src/ledger/scope.js';

const ryan = { name: 'Ryan Lee', accountId: 'acc-ryan' };
const cassi = { name: 'Cassi Owens', accountId: 'acc-cassi' };
const base = { custodians: [ryan], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'snow plow' };

test('cleanScope trims the phrase and names and keeps one entry per account', () => {
  const s = cleanScope({ ...base, keywordPhrase: '  snow plow  ', custodians: [{ name: ' Ryan Lee ', accountId: 'acc-ryan' }, ryan, { name: 'No account' }, null] });
  assert.deepEqual(s.custodians, [{ name: 'Ryan Lee', accountId: 'acc-ryan' }]);
  assert.equal(s.keywordPhrase, 'snow plow');
  assert.equal(s.from, '2026-09-01');
});

test('cleanScope copes with a missing scope', () => {
  assert.deepEqual(cleanScope(undefined), { custodians: [], from: undefined, to: undefined, keywordPhrase: '' });
});

test('scopeInputError accepts a custodian alone, a phrase alone, or both', () => {
  assert.equal(scopeInputError('2026-11-27', base), null);
  assert.equal(scopeInputError('2026-11-27', { ...base, custodians: [] }), null);
  assert.equal(scopeInputError('2026-11-27', { ...base, keywordPhrase: '  ' }), null);
});

test('scopeInputError refuses an empty custodian and phrase, a bad date and an empty range', () => {
  assert.match(scopeInputError('2026-11-27', { ...base, custodians: [], keywordPhrase: ' ' }), /Pick at least one custodian/);
  assert.equal(scopeInputError('27/11/2026', base), 'Received date must be a date.');
  assert.equal(scopeInputError('2026-11-27', { ...base, from: '2027-01-01', to: '2026-01-01' }), 'The date range is empty.');
});

test('scopeInputError refuses a phrase longer than the limit, counted after trimming', () => {
  const long = 'x'.repeat(PHRASE_MAX + 1);
  assert.match(scopeInputError('2026-11-27', { ...base, keywordPhrase: long }), /longer than 120 characters/);
  assert.equal(scopeInputError('2026-11-27', { ...base, keywordPhrase: ` ${'x'.repeat(PHRASE_MAX)} ` }), null);
});

test('isSampleScope: the sample phrase and dates, with the sample custodian or none', () => {
  const sample = { custodian: 'Cassi Owens', from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
  const cassiScope = { custodians: [cassi], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'main street signal timing' };
  assert.equal(isSampleScope(cassiScope, sample), true);
  assert.equal(isSampleScope({ ...cassiScope, custodians: [] }, sample), true);
  assert.equal(isSampleScope({ ...cassiScope, custodians: [ryan] }, sample), false);
  assert.equal(isSampleScope({ ...cassiScope, keywordPhrase: 'snow plow' }, sample), false);
  assert.equal(isSampleScope({ ...cassiScope, to: '2027-03-01' }, sample), false);
});

test('isSampleScope accepts the name a site shows for the sample custodian', () => {
  const sample = { custodian: 'Cassi Owens', from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
  const mapped = { custodians: [{ name: 'Pat Mapped', accountId: 'acc-pat' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
  assert.equal(isSampleScope(mapped, sample), false);
  assert.equal(isSampleScope(mapped, sample, ['Cassi Owens', 'Pat Mapped']), true);
});

test('the phrases on the judge page: one the corpus answers, one it does not', () => {
  const pages = JSON.parse(readFileSync(new URL('../src/seed/corpus.json', import.meta.url), 'utf8')).pages;
  const hits = phrase => pages.filter(p => new RegExp(`\\b${phrase}\\b`, 'i').test(`${p.title} ${p.body}`)).map(p => p.title);
  assert.deepEqual(hits('snow plow'), ['Snow plow GPS rollout plan']);
  assert.deepEqual(hits('dog license'), []);
});

import { sampleNames } from '../src/ledger/scope.js';
test('an extra sample on a one-person site: the stand-in for the sample custodian keeps the answer key (a fresh test site, Dec 10)', () => {
  const S = { custodian: 'Cassi Owens', from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' };
  const seed = { users: { 'Cassi Owens': 'acc-1', 'Mitch Davis': 'acc-1' }, names: { 'acc-1': 'Jordan Avery' } };
  const noCustodian = { custodians: [], from: S.from, to: S.to, keywordPhrase: S.keywordPhrase }; // "Seed another sample request"
  const names = sampleNames(S, seed, noCustodian);
  assert.deepEqual(names, ['Cassi Owens', 'Jordan Avery']);
  const scope = { custodians: [{ name: 'Jordan Avery', accountId: 'acc-1' }], from: S.from, to: S.to, keywordPhrase: S.keywordPhrase };
  assert.equal(isSampleScope(scope, S, names), true);
  assert.equal(isSampleScope(scope, S, sampleNames(S, null, noCustodian)), false); // no seed state: as before
  assert.equal(isSampleScope({ ...scope, custodians: [{ name: 'Mitch Davis', accountId: 'acc-2' }] }, S, names), false);
  assert.deepEqual(sampleNames(S, { users: { 'Cassi Owens': 'c' }, names: { c: 'Cassi Owens' } }, { custodians: [{ name: 'Cassi Owens' }] }), ['Cassi Owens']);
});
