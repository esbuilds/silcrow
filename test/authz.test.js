import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guardWrite, writeRefusal, REFUSED_LINE, WRITE_PERMISSION, WRITE_RESOLVERS } from '../src/authz.js';

// A fake Jira: the permissions each account has on each request, answered for the account making the call.
const jira = (grants, as) => async issueKey => {
  const have = !!grants[as]?.includes(issueKey);
  return { ok: true, status: 200, json: { permissions: { [WRITE_PERMISSION]: { key: WRITE_PERMISSION, havePermission: have } } } };
};
const ctx = (accountId, key = 'REC-1') => ({ accountId, extension: { issue: { key } } });

test('a write is refused on the server without Resolve issues on the request, and runs with it (review F1)', async () => {
  const grants = { clerk: ['REC-1'], viewer: [] };
  let wrote = 0;
  const handler = async () => { wrote++; return { issueKey: 'REC-1' }; };
  for (const [who, ok] of [['clerk', true], ['viewer', false]]) {
    const decide = guardWrite(jira(grants, who))(handler);
    const r = await decide({ payload: { pageAri: 'p', relevance: { responsive: true, reason: 'x' } }, context: ctx(who) });
    assert.deepEqual(r, ok ? { issueKey: 'REC-1' } : { error: REFUSED_LINE }, who);
  }
  assert.equal(wrote, 1, 'the refused call never reached the handler');
  const other = await guardWrite(jira(grants, 'clerk'))(handler)({ payload: { issueKey: 'REC-1' }, context: ctx('clerk', 'REC-2') });
  assert.equal(other.error, REFUSED_LINE, 'the request comes from the context, never the payload');
  assert.equal(wrote, 1);
});

test('the permission check fails closed', async () => {
  assert.equal(await writeRefusal(undefined, async () => { throw new Error('unused'); }), REFUSED_LINE);
  assert.match(await writeRefusal('REC-1', async () => { throw new Error('network'); }), /couldn't check your Jira permissions \(no answer\)/);
  assert.match(await writeRefusal('REC-1', async () => ({ ok: false, status: 403, json: {} })), /\(403\)/);
  assert.equal(await writeRefusal('REC-1', async () => ({ ok: true, status: 200, json: { permissions: {} } })), REFUSED_LINE);
  assert.equal(await writeRefusal('REC-1', async () => ({ ok: true, status: 200, json: { permissions: { [WRITE_PERMISSION]: { havePermission: 'yes' } } } })), REFUSED_LINE);
  assert.equal(await writeRefusal('REC-1', async () => ({ ok: true, status: 200, json: { permissions: { [WRITE_PERMISSION]: { havePermission: true } } } })), null);
});

test('every write resolver in src/index.js gets the check, and every resolver that writes the ledger is on the list', () => {
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(src, /^resolver\.define = \(name, fn\) => defineAny\(name, WRITE_RESOLVERS\.includes\(name\) \? guardWrite\(mine\)\(fn\) : fn\);$/m);
  assert.match(src, /const mine = issueKey => rest\('jira', 'GET', route`\/rest\/api\/3\/mypermissions\?issueKey=\$\{issueKey\}&permissions=RESOLVE_ISSUES`\);/);
  const override = src.indexOf('resolver.define = ');
  const defined = [...src.matchAll(/^resolver\.define\('([^']+)'/gm)];
  assert.ok(defined.every(m => m.index > override), 'the check is in place before the first resolver is defined');
  const names = defined.map(m => m[1]);
  for (const name of WRITE_RESOLVERS) assert.ok(names.includes(name), `${name} is defined`);
  for (const m of src.matchAll(/^resolver\.define\('([^']+)', (withLedger|withLedgerAsync|withLeadLedger)\(/gm)) assert.ok(WRITE_RESOLVERS.includes(m[1]), `${m[1]} writes through ${m[2]} and is on the list`);
});
