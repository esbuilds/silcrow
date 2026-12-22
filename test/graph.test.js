import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate, rowsOf, curatedQuery, CUSTOM_QUERY } from '../src/graph/client.js';

// Fake graph: serves `sizes` pages of nodes for one connection field, recording the cursors it was asked for.
function fakeTg(field, sizes) {
  const calls = [];
  const fn = async (opName, query, variables) => {
    calls.push(variables.after ?? null);
    const i = calls.length - 1;
    const n = sizes[i] ?? 0;
    const edges = Array.from({ length: n }, (_, k) => ({ node: { id: `p${i}-${k}` } }));
    return { data: { [field]: { edges, pageInfo: { hasNextPage: i < sizes.length - 1, endCursor: `c${i}` } } }, ms: 1 };
  };
  return { fn, calls };
}

test('paginate follows endCursor past 25', async () => {
  const { fn, calls } = fakeTg('customQuery', [25, 25, 3]);
  const r = await paginate(fn, 'custom:x', CUSTOM_QUERY, { queryKey: 'k' }, 'customQuery');
  assert.equal(r.rows.length, 53);
  assert.equal(r.pages.length, 3);
  assert.deepEqual(calls, [null, 'c0', 'c1']);
  assert.deepEqual(r.errors, []);
});

test('paginate stops at maxPages and reports it', async () => {
  const { fn } = fakeTg('customQuery', [25, 25, 25, 25]);
  const r = await paginate(fn, 'custom:x', CUSTOM_QUERY, {}, 'customQuery', 2);
  assert.equal(r.rows.length, 50);
  assert.deepEqual(r.errors, ['maxPages reached']);
});

test('paginate retries "temporarily unavailable" after 1 s and 3 s, then gives up (test/incomplete-search.test.js has the waits)', async () => {
  let n = 0;
  const flaky = async () => (++n === 1
    ? { data: { customQuery: null }, errors: [{ message: 'Permission checks are temporarily unavailable' }], ms: 1 }
    : { data: { customQuery: { edges: [{ node: { id: 'a' } }], pageInfo: { hasNextPage: false } } }, ms: 1 });
  const noWait = async () => {};
  const r = await paginate(flaky, 'custom:x', CUSTOM_QUERY, {}, 'customQuery', 40, noWait);
  assert.equal(n, 2);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.errors, []);
  n = 0;
  const down = async () => (++n, { data: { customQuery: null }, errors: [{ message: 'Permission checks are temporarily unavailable' }], ms: 1 });
  const d = await paginate(down, 'custom:x', CUSTOM_QUERY, {}, 'customQuery', 40, noWait);
  assert.equal(n, 3);
  assert.equal(d.errors.length, 1);
});

test('paginate surfaces graph errors without throwing', async () => {
  const fn = async () => ({ data: { customQuery: null }, errors: [{ message: 'nope', extensions: { code: 'QUERY_NOT_FOUND' } }], ms: 1 });
  const r = await paginate(fn, 'custom:x', CUSTOM_QUERY, {}, 'customQuery');
  assert.deepEqual(r.errors, ['QUERY_NOT_FOUND']);
  assert.equal(r.rows.length, 0);
});

test('rowsOf keeps the node when data is null (unreadable page)', () => {
  const value = { __typename: 'CypherQueryResultNode', id: 'ari:cloud:confluence:e9863180-41a3-4032-9c6d-f1cfd64173af:page/4456449', data: null };
  assert.deepEqual(rowsOf([{ columns: [{ key: 'p', value }] }]), [{ p: value }]);
});

test('rowsOf unwraps data when present', () => {
  const data = { __typename: 'ConfluencePage', pageId: '4390913' };
  assert.deepEqual(rowsOf([{ columns: [{ key: 'p', value: { id: 'x', data } }] }]), [{ p: data }]);
});

test('curated query uses the responsive_ operation prefix and first: 25', () => {
  const q = curatedQuery('atlassianUserAssignedJiraWorkItems');
  assert.match(q, /query responsive_atlassianUserAssignedJiraWorkItems\(/);
  assert.match(q, /first: 25/);
});

test('"not permitted to query this organization" is retried once; other errors and a second failure are not', async () => {
  const denied = { errors: [{ message: 'User is not permitted to query this organization' }] };
  const ok = { data: { customQuery: { edges: [], pageInfo: { hasNextPage: false } } } };
  let n = 0;
  let r = await paginate(async () => (++n === 1 ? denied : ok), 'custom:x', CUSTOM_QUERY, {}, 'customQuery');
  assert.deepEqual([n, r.errors], [2, []], 'retried and recovered');
  n = 0;
  r = await paginate(async () => { n++; return denied; }, 'custom:x', CUSTOM_QUERY, {}, 'customQuery');
  assert.deepEqual([n, r.errors], [2, ['User is not permitted to query this organization']], 'one retry, then listed as not searched');
  n = 0;
  await paginate(async () => { n++; return { errors: [{ message: 'boom' }] }; }, 'custom:x', CUSTOM_QUERY, {}, 'customQuery');
  assert.equal(n, 1, 'other errors are not retried');
});

test('paginate keeps rows that came with errors, and reports the errors as partial, not as not searched', async () => {
  const fn = async () => ({ data: { customQuery: { edges: [{ node: { id: 'a' } }], pageInfo: { hasNextPage: false } } }, errors: [{ message: 'Field x failed', extensions: { code: 'FIELD_ERROR' } }], ms: 1 });
  const r = await paginate(fn, 'custom:x', CUSTOM_QUERY, {}, 'customQuery');
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.partial, ['FIELD_ERROR']);
});
