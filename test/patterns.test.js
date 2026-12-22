// Phone numbers, email addresses and Social Security numbers found by code beside the model's list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patternSuggestions } from '../src/suggest/patterns.js';
import { suggestFor } from '../src/suggest/run.js';
import { suggestLine, patternLine, mustAsk, agreeStep, SUGGEST_UNAVAILABLE, SUGGEST_QUOTA } from '../src/suggest/copy.js';
import { countMatches } from '../src/ledger/redact.js';

const find = (text, title = 'T', known) => patternSuggestions({ title, text }, known).map(s => s.phrase);

test('the shapes that match, and the near misses that do not', () => {
  assert.deepEqual(find('Call 502-555-0142, (502) 555-0143, 502.555.0144 or +1 502 555 0145.'), ['502-555-0142', '(502) 555-0143', '502.555.0144', '+1 502 555 0145']);
  assert.deepEqual(find('SSN 123-45-6789'), ['123-45-6789']);
  assert.deepEqual(find('Write a.b+c@mail.example, or <d@x.co.example>.'), ['a.b+c@mail.example', 'd@x.co.example']);
  // Parcel, invoice, card, date, version, work item and never-issued SSN shapes, a bare seven digits, and longer numbers.
  assert.deepEqual(find('Parcel 14-0932, PWIT-4471, 2026-10-02, 555-0142, 10.44.0, 000-12-3456, 900-12-3456, 123-00-4567, 4111-1111-1111-1111, 1502555014299, a@b, 502-555-0142-7'), []);
});

test('a long run of letters, digits or @ signs does not stall the patterns', () => {
  const t0 = Date.now();
  for (const s of ['a', '1', 'a@', 'a.', '1-', 'a@a.']) find(s.repeat(300000));
  assert.ok(Date.now() - t0 < 5000, `${Date.now() - t0} ms`);
});

test('no repeat of what the model found, nothing from the title, each phrase once with its count, and a cap', () => {
  const text = 'Tess, 502-555-0142 or 502-555-0142, t@mail.example';
  assert.deepEqual(patternSuggestions({ title: 'T', text }), [
    { phrase: '502-555-0142', kind: 'a phone number', count: 2, pattern: true }, { phrase: 't@mail.example', kind: 'an email address', count: 1, pattern: true }]);
  assert.deepEqual(find(text, 'T', [{ phrase: 'Tel 502-555-0142' }]), ['t@mail.example']);
  assert.deepEqual(find(text, 'Call 502-555-0142'), ['t@mail.example']);
  assert.equal(find(Array.from({ length: 50 }, (_, i) => `p${i}@mail.example`).join(' ')).length, 20);
  for (const p of find(text)) assert.ok(countMatches(text, [p])[0] > 0, 'the redaction itself finds it');
});

test('the panel lists them apart, and only a model find, a phone number or a Social Security number stops an unredacted release', () => {
  const mail = { phrase: 'a@x.example', kind: 'an email address', count: 1, pattern: true }, phone = { phrase: '502-555-0142', kind: 'a phone number', count: 1, pattern: true }, ssn = { ...phone, kind: 'a Social Security number' }, model = { phrase: 'x1', kind: 'a home address', count: 1 };
  assert.match(suggestLine([phone]), /^No phrases suggested/);
  assert.match(suggestLine([model, phone]), /^1 phrase suggested/);
  assert.match(suggestLine([phone], SUGGEST_QUOTA), /hourly|hour's Forge LLMs allowance.*This is not a complete list; read the record\.$/);
  assert.match(patternLine(2), /^2 found by pattern, without the model\. Code can't tell/);
  assert.deepEqual(mustAsk([mail, phone, ssn, model]), [phone, ssn, model]);
  const step = suggestions => agreeStep({ wanted: true, sug: { suggestions } });
  assert.deepEqual([step([mail]), step([phone]), step([ssn]), step([model])], ['agree', 'confirm', 'confirm', 'confirm']);
});

test('they stand alone when Forge LLMs gives nothing, read past the model\'s limit, and are never kept', async () => {
  const text = `<p>${'word '.repeat(4000)}502-555-0142</p>`, store = new Map([['ledger:REC-1', { records: { a: { candidate: { pageId: '1', title: 'T', paths: [] } } } }]]);
  const deps = { kv: { get: async k => store.get(k), set: async (k, v) => { store.set(k, v); } }, fetchPageBody: async () => ({ bodyHtml: text, version: 1 }), listModels: async () => ({ models: [] }), callModel: async () => assert.fail('no model') };
  const r = await suggestFor({ issueKey: 'REC-1', pageAri: 'a' }, deps);
  assert.deepEqual([r.suggestions.map(s => s.phrase), r.note], [['502-555-0142'], SUGGEST_UNAVAILABLE]);
  assert.equal(store.has('suggest:REC-1'), false);
  const none = await suggestFor({ issueKey: 'REC-1', pageAri: 'a' }, { ...deps, fetchPageBody: async () => ({ bodyHtml: '<p>nothing</p>', version: 1 }) });
  assert.deepEqual(none, { error: SUGGEST_UNAVAILABLE });
});
