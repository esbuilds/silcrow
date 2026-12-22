// The two helpers every Atlassian call goes through: one retry on 429, and a graph body that is not JSON.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retry429, graphJson } from '../src/forge.js';
import { paginate } from '../src/graph/client.js';

const res = (status, retryAfter) => ({ status, headers: { get: h => (h === 'Retry-After' ? retryAfter : null) } });

test('a 429 is retried once, after Retry-After capped at 3 s; other statuses are not retried', async () => {
  const waits = [];
  let n = 0;
  const r = await retry429(async () => (++n === 1 ? res(429, '10') : res(201)), async ms => waits.push(ms));
  assert.equal(r.status, 201);
  assert.deepEqual(waits, [3000]);
  n = 0;
  assert.equal((await retry429(async () => { n++; return res(429); }, async () => {})).status, 429, 'gives up after one retry');
  assert.equal(n, 2);
  n = 0;
  await retry429(async () => { n++; return res(500); }, async () => {});
  assert.equal(n, 1);
});

test('a graph body that is not JSON becomes a failed query, and the search lists it as not searched', async () => {
  const json = await graphJson({ status: 502, json: async () => { throw new SyntaxError('Unexpected token <'); } });
  assert.match(json.errors[0].message, /502/);
  const r = await paginate(async () => json, 'curated:x', 'query', {}, 'x');
  assert.equal(r.rows.length, 0);
  assert.match(r.errors[0], /502/);
});
