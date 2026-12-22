// Teamwork Graph connector spike: object shape, batching, lifecycle, and the manifest entries it needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLOSED_REQUESTS, CUSTODIAN_RECORDS, FIXTURE_SOURCE } from '../src/connector/fixtures.js';
import { toDocumentObject, buildSetObjectsRequests, buildMailRequests, setObjectsCounts, LIMITS } from '../src/connector/objects.js';
import { handleConnectionChange, nextConnections } from '../src/connector/handler.js';
import { MAIL_THREADS } from '../src/connector/fixtures.js';

const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');

const fakeGraph = () => {
  const calls = [];
  return { calls, setObjects: async req => { calls.push(req); return { ok: true }; } };
};

test('fixtures are three fictional closed requests', () => {
  assert.equal(CLOSED_REQUESTS.length, 3);
  for (const r of CLOSED_REQUESTS) {
    assert.match(r.title, /^Fictional request:/);
    assert.match(r.text, /^Fictional closed request\./);
  }
});

test('a record maps to an atlassian:document object with the documented fields', () => {
  const doc = toDocumentObject(CLOSED_REQUESTS[0], 0);
  assert.equal(doc.schemaVersion, '1.0');
  assert.equal(doc.id, `${FIXTURE_SOURCE}:ARC-0001`);
  assert.equal(doc.displayName, CLOSED_REQUESTS[0].title);
  assert.equal(doc.createdAt, CLOSED_REQUESTS[0].received);
  assert.equal(doc.lastUpdatedAt, CLOSED_REQUESTS[0].closed);
  assert.match(doc.url, /^https:\/\//);
  assert.deepEqual(doc['atlassian:document'].type, { category: 'DOCUMENT', mimeType: 'text/plain' });
  assert.equal(doc['atlassian:document'].content.mimeType, 'text/plain');
});

test('the object carries no fields beyond the record, so nothing else leaks into the graph', () => {
  const doc = toDocumentObject(CLOSED_REQUESTS[1], 1);
  const allowed = new Set(['schemaVersion', 'id', 'updateSequenceNumber', 'displayName', 'url', 'createdAt', 'lastUpdatedAt', 'permissions', 'atlassian:document']);
  for (const key of Object.keys(doc)) assert.ok(allowed.has(key), `unexpected key ${key}`);
});

test('batches are capped at 100 objects and tagged with at most 5 properties', () => {
  const many = Array.from({ length: 250 }, (_, i) => ({ ...CLOSED_REQUESTS[0], id: `ARC-${i}` }));
  const reqs = buildSetObjectsRequests(many, 'conn-1');
  assert.equal(reqs.length, 3);
  assert.deepEqual(reqs.map(r => r.objects.length), [100, 100, 50]);
  for (const r of reqs) {
    assert.equal(r.connectionId, 'conn-1');
    assert.ok(Object.keys(r.properties).length <= LIMITS.MAX_PROPERTIES);
  }
  assert.equal(new Set(reqs.flatMap(r => r.objects.map(o => o.id))).size, 250);
});

test('CREATED ingests the three closed requests and the two custodian records in one setObjects call', async () => {
  const graph = fakeGraph();
  const out = await handleConnectionChange({ action: 'CREATED', connectionId: 'conn-1' }, graph);
  assert.deepEqual(out, { action: 'CREATED', ingested: 5, calls: 1, linked: 0, mapped: 0, mailed: 0, retired: 0, results: [{ batch: '1', sent: 5, success: true, accepted: 0, rejected: 0 }] });
  assert.equal(graph.calls.length, 1);
  assert.equal(graph.calls[0].connectionId, 'conn-1');
});

test('UPDATED re-ingests; DELETED makes no calls because Atlassian removes the data', async () => {
  const upd = fakeGraph();
  await handleConnectionChange({ action: 'UPDATED', connectionId: 'conn-1' }, upd);
  assert.equal(upd.calls.length, 1);
  const del = fakeGraph();
  const out = await handleConnectionChange({ action: 'DELETED', connectionId: 'conn-1' }, del);
  assert.equal(del.calls.length, 0);
  assert.equal(out.ingested, 0);
});

test('manifest declares the connector module, its scopes, and the lifecycle function', () => {
  assert.match(manifest, /^  graph:connector:$/m);
  assert.match(manifest, /objectTypes:\n\s+- atlassian:document/);
  for (const scope of ['write:object:jira', 'read:object:jira', 'delete:object:jira']) {
    assert.match(manifest, new RegExp(`- ${scope}\\b`), `scope ${scope}`);
  }
  assert.match(manifest, /onConnectionChange:\n\s+function: connector-change/);
  assert.match(manifest, /- key: connector-change\n\s+handler: connector\/entry\.onConnectionChange/);
});

test('custodian records get createdBy from the seed mapping, so the graph links them to that person; closed requests never do', async () => {
  const graph = fakeGraph();
  const maps = [];
  graph.mapUsers = async req => { maps.push(req); return { success: true }; };
  const out = await handleConnectionChange({ action: 'CREATED', connectionId: 'conn-1' }, graph, undefined, { 'Cassi Owens': 'acc-cassi' });
  assert.equal(out.linked, 2);
  assert.equal(out.mapped, 1);
  assert.deepEqual(maps[0].directMappings.map(m => [m.externalId, m.accountId]), [['ashford:Cassi Owens', 'acc-cassi']]);
  assert.equal(maps[0].connectionId, 'conn-1');
  const objs = graph.calls[0].objects;
  for (const o of objs.filter(o => o.id.includes('SIG-'))) { assert.deepEqual(o.createdBy, { accountId: 'acc-cassi', externalId: 'ashford:Cassi Owens' }); assert.deepEqual(o.owners, [o.createdBy]); }
  assert.ok(objs.filter(o => o.id.includes('ARC-')).every(o => !o.createdBy));
  assert.ok(CUSTODIAN_RECORDS.every(r => /^Fictional record:/.test(r.title) && r.custodian === 'Cassi Owens'));
  assert.ok(objs.every(o => o.updateSequenceNumber > 3000), 'sequence numbers rise so the graph takes the createdBy update');
});

// Card S1: mail through the connector.
const KEYS = { W11: 'PWIT2-11', W12: 'PWIT2-12', W13: 'PWIT2-13' };

test('S1: each thread goes in as one conversation and its messages, tied to its work item key and the custodian', () => {
  const [conv, msgs] = buildMailRequests('conn-1', { 'Cassi Owens': 'acc-cassi' }, KEYS);
  assert.equal(conv.objects.length, MAIL_THREADS.length);
  assert.equal(msgs.objects.length, MAIL_THREADS.reduce((n, t) => n + t.messages.length, 0));
  const keyOf = o => o.associations.set[0].values[0];
  assert.deepEqual(conv.objects.map(keyOf), ['PWIT2-11', 'PWIT2-12', 'PWIT2-13']);
  for (const o of [...conv.objects, ...msgs.objects]) {
    assert.deepEqual(o.associations.set.map(a => a.associationType), ['issueIdOrKeys']);
    assert.deepEqual(o.createdBy, { accountId: 'acc-cassi', externalId: 'ashford:Cassi Owens' });
    assert.ok(o.updateSequenceNumber > 5006, 'above the kill test (3003) and the first S1 load (5006), so the graph takes the update');
  }
  for (const m of msgs.objects) {
    assert.ok(conv.objects.some(c => c.id === m.containerKey.value.entityId));
    assert.equal(keyOf(m), keyOf(conv.objects.find(c => c.id === m.containerKey.value.entityId)));
    assert.ok(m.description && !('displayName' in m)); // a message takes description, never displayName
    assert.match(m.description, /^(RE: )?[^\n]+\nFictional email\. /);
  }
  // The kill test's ids are reused, so its March copies on the development site are overwritten.
  assert.equal(msgs.objects[0].id, 'legacy-archive-spike:MAIL-2026-0303-1');
  // Sample range: Sep 1 2026 to Feb 28 2027.
  assert.ok(msgs.objects.every(m => m.createdAt >= '2026-09-01' && m.createdAt < '2027-03-01'));
});

test('S1: without a seeded work item key a thread stays out; without a custodian account nothing names a person', () => {
  assert.deepEqual(buildMailRequests('conn-1', { 'Cassi Owens': 'a' }, {}), []);
  const [conv, msgs] = buildMailRequests('conn-1', {}, { W12: 'REC2-12' });
  assert.equal(conv.objects.length, 1);
  assert.equal(msgs.objects.length, 1);
  assert.equal(conv.objects[0].createdBy, undefined);
  assert.deepEqual(conv.objects[0]['atlassian:conversation'].members, []);
});

test('S1: the handler writes mail after the documents and logs accepted and rejected counts per call', async () => {
  const calls = [];
  const g = { setObjects: async req => { calls.push(req.properties.batch); return { success: true, results: {
    accepted: req.objects.slice(1).map(o => ({ entityType: 'x', entityId: { id: o.id } })),
    rejected: req.objects.slice(0, 1).map(o => ({ key: { entityType: 'x', entityId: { id: o.id } }, errors: [{ key: 'BAD_FIELD', message: 'm' }] })) } }; } };
  const out = await handleConnectionChange({ action: 'UPDATED', connectionId: 'c' }, g, CLOSED_REQUESTS, {}, KEYS);
  assert.deepEqual(calls, ['1', 'mail-conversations', 'mail-messages']);
  assert.equal(out.mailed, 6);
  assert.equal(out.calls, 3);
  assert.deepEqual(out.results.map(r => [r.batch, r.sent, r.accepted, r.rejected]), [['1', 3, 2, 1], ['mail-conversations', 3, 2, 1], ['mail-messages', 3, 2, 1]]);
  assert.deepEqual(out.results[2].rejectedIds, [{ id: 'legacy-archive-spike:MAIL-2026-0303-1', errors: ['BAD_FIELD'] }]);
  assert.ok(JSON.stringify(out).length < 2000);
  assert.deepEqual(setObjectsCounts(undefined), { success: true, accepted: 0, rejected: 0 });
});

test('S1: messages earlier builds loaded are deleted by id on every connection change', async () => {
  const { RETIRED_MESSAGES } = await import('../src/connector/fixtures.js');
  const deletes = [];
  const g = { setObjects: async () => ({ success: true }), deleteObjectsByExternalId: async r => { deletes.push(r); return { success: true }; } };
  const out = await handleConnectionChange({ action: 'UPDATED', connectionId: 'c' }, g, CLOSED_REQUESTS, {}, KEYS);
  assert.equal(out.retired, 3);
  assert.deepEqual(deletes, [{ objectType: 'atlassian:message', externalIds: RETIRED_MESSAGES.map(id => `legacy-archive-spike:${id}`), connectionId: 'c' }]);
  const kept = buildMailRequests('c', {}, KEYS)[1].objects.map(o => o.id);
  assert.ok(RETIRED_MESSAGES.every(id => !kept.includes(`legacy-archive-spike:${id}`)));
  const failed = await handleConnectionChange({ action: 'UPDATED', connectionId: 'c' }, { ...g, deleteObjectsByExternalId: async () => ({ success: false }) }, CLOSED_REQUESTS, {}, KEYS);
  assert.equal(failed.retired, -1);
});

test('S1: a refused mail call throws with the counts so far; the documents already went in', async () => {
  const g = { setObjects: async req => (req.properties.batch === 'mail-messages' ? { success: false, error: 'nope' } : { success: true }) };
  await assert.rejects(handleConnectionChange({ action: 'CREATED', connectionId: 'c' }, g, CLOSED_REQUESTS, {}, KEYS), /setObjects \(mail\) failed: .*nope.*mail-conversations/);
});

test('S1: connections are tracked per id, so a search can tell whether email was searched', () => {
  assert.deepEqual(nextConnections(undefined, { action: 'CREATED', connectionId: 'a' }), ['a']);
  assert.deepEqual(nextConnections(['a'], { action: 'UPDATED', connectionId: 'a' }), ['a']);
  assert.deepEqual(nextConnections(['a', 'b'], { action: 'DELETED', connectionId: 'a' }), ['b']);
  assert.deepEqual(nextConnections(['a'], { action: 'UPDATED' }), ['a']);
});

test('S1: the manifest declares both object types and both read scopes', () => {
  for (const s of ['atlassian:conversation', 'atlassian:message', 'read:graph:message:external', 'read:graph:conversation:external']) assert.ok(manifest.includes(s), s);
});
