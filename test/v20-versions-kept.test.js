// pageVersions keeps what is already known (src/index.js). It reads each page as whoever opens the panel, so a person
// with less access, or a read that fails, must not wipe the "edited after receipt" facts a clerk's open stored. The
// resolver runs here as it is written in index.js, which node can't import, against a fake store and a fake Confluence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { versionAtReceipt } from '../src/ledger/versions.js';
import { localDate } from '../src/ledger/copy.js';

const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const from = index.indexOf("resolver.define('pageVersions', ") + "resolver.define('pageVersions', ".length;
const source = index.slice(from, index.indexOf('\n});', from) + 2);
const route = (s, ...v) => String.raw({ raw: s }, ...v);

const ari = id => `ari:cloud:confluence:c:page/${id}`;
const record = id => ({ candidate: { pageAri: ari(id), pageId: id, title: `Page ${id}` } });
const LEDGER = { received: '2026-11-10', records: { [ari('1')]: record('1'), [ari('2')]: record('2') } };
const LISTS = { 1: [{ number: 1, createdAt: '2026-11-01T15:00:00Z' }], 2: [{ number: 1, createdAt: '2026-11-01T15:00:00Z' }, { number: 2, createdAt: '2026-11-12T15:00:00Z' }] };

// open(): one person opening the panel. cannot: page ids Confluence refuses them. during: runs while pages are read.
function site(ledger = LEDGER) {
  const store = new Map([['ledger:REC-1', structuredClone(ledger)]]);
  const open = ({ cannot = [], issueOk = true, lists = LISTS, during = async () => {} } = {}) => {
    const kv = { get: async k => structuredClone(store.get(k)), set: async (k, v) => { store.set(k, structuredClone(v)); } };
    const rest = async (product, method, path) => {
      if (product === 'jira') return issueOk ? { ok: true, json: { fields: { created: '2026-11-10T14:00:00.000Z' } } } : { ok: false, status: 503 };
      await during();
      const id = path.match(/pages\/(\d+)\//)[1];
      return cannot.includes(id) ? { ok: false, status: 404 } : { ok: true, json: { results: lists[id] } };
    };
    return new Function('kv', 'rest', 'route', 'issueKeyOf', 'ledgerKey', 'versionsKey', 'localDate', 'versionAtReceipt', `return (${source})`)(
      kv, rest, route, () => 'REC-1', k => `ledger:${k}`, k => `versions:${k}`, localDate, versionAtReceipt)({ context: {} });
  };
  return { open, store, saved: () => store.get('versions:REC-1')?.byAri };
}

test('someone who cannot open a page does not wipe its stored facts by opening the request', async () => {
  const s = site();
  await s.open();
  const known = s.saved();
  assert.equal(known[ari('2')].status, 'changed');
  const seen = await s.open({ cannot: ['2'] });
  assert.deepEqual(s.saved(), known);
  assert.deepEqual(Object.keys(seen.versions), [ari('1')], 'that person is still told only about the page they can open');
});

test('a page that is read again takes the new facts', async () => {
  const s = site();
  await s.open();
  await s.open({ lists: { ...LISTS, 2: [...LISTS[2], { number: 3, createdAt: '2026-11-13T15:00:00Z' }] } });
  assert.equal(s.saved()[ari('2')].latest.number, 3);
});

test('facts counted from another received date are not kept', async () => {
  const s = site();
  await s.open();
  s.store.set('ledger:REC-1', { ...LEDGER, received: '2026-11-14' });
  await s.open({ cannot: ['2'] });
  assert.deepEqual(Object.keys(s.saved()), [ari('1')]);
});

test('facts another person stored while this one was reading are kept', async () => {
  const s = site();
  let once = false;
  await s.open({ cannot: ['2'], during: async () => { if (!once) { once = true; await s.open(); } } });
  assert.deepEqual(Object.keys(s.saved()).sort(), [ari('1'), ari('2')]);
});

test("when the request's own time can't be read, facts counted from it stay", async () => {
  const sameDay = { 1: [{ number: 1, createdAt: '2026-11-10T13:00:00Z' }, { number: 2, createdAt: '2026-11-10T16:00:00Z' }], 2: LISTS[2] };
  const s = site();
  await s.open({ lists: sameDay });
  assert.equal(s.saved()[ari('1')].status, 'changed', 'edited two hours after the request arrived');
  await s.open({ lists: sameDay, issueOk: false });
  assert.equal(s.saved()[ari('1')].status, 'changed');
});
