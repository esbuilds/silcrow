// Loading a scope an agent proposed (src/ledger/proposalcheck.js): the people and the work items it rests on are read again
// as the clerk first. A refusal is one plain line with no name, key or account in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildProposal } from '../src/ledger/agent.js';
import { checkProposal } from '../src/ledger/proposalcheck.js';

const PEOPLE = [{ name: 'Cassi Owens', accountId: 'a1' }, { name: 'Mitch Davis', accountId: 'a2' }];
const GRAPH = [{ accountId: 'a1', workItems: [{ key: 'PWIT-11' }, { key: 'PWIT-12' }] }];
const proposal = (custodians = 'Cassi Owens, Mitch Davis') => ({ ...buildProposal({ custodians, from: '2026-09-01', to: '2026-11-30', keywordPhrase: 'signal timing', rationale: 'Cassi Owens is on PWIT-11.' }, PEOPLE, GRAPH), at: '2026-12-17T15:00:00.000Z' });

const user = (accountId, displayName, over = {}) => ({ ok: true, status: 200, json: { accountId, displayName, accountType: 'atlassian', active: true, ...over } });
const item = (assignee, reporter = null) => ({ ok: true, status: 200, json: { fields: { assignee: assignee && { accountId: assignee }, reporter: reporter && { accountId: reporter } } } });
const SITE = { a1: user('a1', 'Cassi Owens'), a2: user('a2', 'Mitch Davis'), 'PWIT-11': item('a1'), 'PWIT-12': item('zz', 'a1') };
// Jira as the clerk: answers by account id or work item key, and throws for an Error.
const jira = (over = {}, calls = []) => async (product, method, path) => {
  const url = path.value ?? String(path);
  calls.push(`${product} ${method} ${url}`);
  const answer = { ...SITE, ...over }[decodeURIComponent(url.match(/accountId=([^&]+)|\/issue\/([^?]+)/).slice(1).find(Boolean))];
  if (answer instanceof Error) throw answer;
  return answer;
};
const refused = async (over, p = proposal()) => {
  const r = await checkProposal(p, jira(over));
  assert.deepEqual(Object.keys(r), ['error'], 'nothing but the line comes back');
  assert.ok(!/Cassi|Mitch|Owens|Davis|PWIT|a1|a2|signal/.test(r.error), r.error);
  assert.match(r.error, /scope form by hand\.$/);
  return r.error;
};
const no = status => ({ ok: false, status, json: {} });

test('a proposal that still holds loads, with each person under the name they have now', async () => {
  const calls = [], p = proposal();
  const r = await checkProposal(p, jira({ a2: user('a2', 'Mitchell Davis') }, calls));
  assert.deepEqual(r, { proposal: { ...p, scope: { ...p.scope, custodians: [{ name: 'Cassi Owens', accountId: 'a1' }, { name: 'Mitchell Davis', accountId: 'a2' }] }, textOnly: ['Mitchell Davis'] } });
  assert.equal(calls.length, 4);
  assert.ok(calls.every(c => c.startsWith('jira GET ')), 'it only reads');
});

test('a person who left, or whose account the clerk cannot see, refuses the proposal', async () => {
  const line = await refused({ a2: user('a2', 'Mitch Davis', { active: false }) });
  assert.match(line, /^This proposal wasn't loaded, because someone it names no longer has an active account here, or you can't see that account\./);
  assert.equal(await refused({ a2: no(404) }), line);
  assert.equal(await refused({ a2: no(403) }), line);
  assert.equal(await refused({ a2: user('a2', 'Build bot', { accountType: 'app' }) }), line);
});

test('a connecting work item the clerk cannot open, or that was deleted, refuses the proposal', async () => {
  const line = await refused({ 'PWIT-12': no(404) });
  assert.match(line, /^This proposal wasn't loaded, because a work item it rests on was deleted or isn't open to you\. Run the keyword search again, then ask for a new proposal/);
  assert.equal(await refused({ 'PWIT-12': no(403) }), line);
});

test('a connecting work item that no longer names the person refuses the proposal', async () => {
  assert.match(await refused({ 'PWIT-11': item('a2', 'zz') }), /^This proposal wasn't loaded, because a work item it rests on is no longer assigned to or reported by the person it was meant to connect\. Run the keyword search again/);
});

test('when Jira does not answer, nothing loads and the line says to try again, unless something is known to be wrong', async () => {
  const line = await refused({ 'PWIT-11': no(503) });
  assert.match(line, /^This proposal couldn't be checked just now, so it wasn't loaded\. Try again/);
  assert.equal(await refused({ a1: new Error('reset') }), line);
  assert.equal(await refused({ a1: { ok: true, status: 200, json: 'a gateway page' } }), line);
  assert.equal(await refused({ 'PWIT-11': { ok: true, status: 200, json: {} } }), line);
  assert.match(await refused({ a1: no(503), a2: no(404) }), /active account/);
});

test('a proposal from the request text alone checks only its people, and one naming nobody loads', async () => {
  const calls = [];
  assert.ok((await checkProposal(proposal('Mitch Davis'), jira({ 'PWIT-11': no(404) }, calls))).proposal);
  assert.equal(calls.length, 1);
  assert.ok((await checkProposal(proposal('Nobody Here'), jira())).proposal);
});

test('no proposal says so plainly', async () => {
  assert.match((await checkProposal(null, jira())).error, /no proposal/i);
});

test('the view no longer carries the proposal, the checked resolver does, and a scope typed by hand never asks it', () => {
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.ok(index.includes('extra = { proposal: proposal ? { at: proposal.at } : null, ...extra };'));
  assert.ok(index.includes("resolver.define('loadProposal', async ({ context }) => checkProposal(await kv.get(`proposal:${issueKeyOf(context)}`), rest));"));
  const save = index.slice(index.indexOf("resolver.define('saveScope'"), index.indexOf('async function jiraKeys'));
  assert.ok(save.length > 200 && !/checkProposal|loadProposal/.test(save));
});
