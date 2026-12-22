import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { presentRule, mapPeople, sampleSlice, freeKey, attachRule, ruleAttached, RULE_MODULE, REQUEST_TYPE, pickRequestType, pickPriority, requestTypeRow, fileSample, seedRowText, setupProgress, ensureContainer, createWithTemplates, resolutionRow, transitionBodies, HAND_CLICKS, ruleIssueTypes, ruleRow } from '../src/setup/plan.js';
import { SAMPLE } from '../src/seed/sample.js';

const NAMES = ['Alana Grant', 'Mitch Davis', 'Kevin Campbell'];

test('demo users found by name are used as they are', () => {
  const r = mapPeople({ names: NAMES, found: { 'Alana Grant': 'a', 'Mitch Davis': 'm', 'Kevin Campbell': 'k' }, pool: ['judge', 'x'], first: 'Kevin Campbell' });
  assert.deepEqual(r.users, { 'Alana Grant': 'a', 'Mitch Davis': 'm', 'Kevin Campbell': 'k' });
  assert.deepEqual(r.remapped, []);
});

test('missing users take distinct site users, the sample custodian first', () => {
  const r = mapPeople({ names: NAMES, found: {}, pool: ['judge', 'b', 'c'], first: 'Kevin Campbell' });
  assert.deepEqual(r.users, { 'Kevin Campbell': 'judge', 'Alana Grant': 'b', 'Mitch Davis': 'c' });
  assert.deepEqual(r.remapped, ['Kevin Campbell', 'Alana Grant', 'Mitch Davis']);
});

test('found users are not reused for missing ones', () => {
  const r = mapPeople({ names: NAMES, found: { 'Alana Grant': 'judge' }, pool: ['judge', 'b'], first: 'Kevin Campbell' });
  assert.equal(r.users['Kevin Campbell'], 'b');
  assert.notEqual(r.users['Mitch Davis'], 'b'); // never shares the sample custodian's user while another exists
});

test('with too few users the rest share, avoiding the sample custodian', () => {
  const r = mapPeople({ names: [...NAMES, 'Ryan Lee'], found: {}, pool: ['judge', 'b'], first: 'Kevin Campbell' });
  assert.equal(r.users['Kevin Campbell'], 'judge');
  assert.equal(r.users['Alana Grant'], 'b');
  assert.equal(r.users['Mitch Davis'], 'b');
  assert.equal(r.users['Ryan Lee'], 'b');
});

test('a site with only the judge maps everyone to the judge', () => {
  const r = mapPeople({ names: NAMES, found: {}, pool: ['judge'], first: 'Kevin Campbell' });
  assert.deepEqual(Object.values(r.users), ['judge', 'judge', 'judge']);
});

test('no assignable user at all is an error', () => {
  assert.throws(() => mapPeople({ names: NAMES, found: {}, pool: [], first: 'Kevin Campbell' }), /No one can be assigned/);
});

test('freeKey skips taken keys', () => {
  assert.equal(freeKey('RSPW', new Set()), 'RSPW');
  assert.equal(freeKey('RSPW', new Set(['RSPW', 'RSPW2'])), 'RSPW3');
});

// Shape of POST /rest/api/3/workflows as read on the development site (spike run 3, trimmed).
const READ = {
  statuses: [
    { id: '1', statusReference: '1', name: 'Waiting for support', statusCategory: 'IN_PROGRESS', scope: { type: 'GLOBAL' } },
    { id: '5', statusReference: '5', name: 'Resolved', statusCategory: 'DONE' },
    { id: '6', statusReference: '6', name: 'Closed', statusCategory: 'DONE' },
    { id: '7', statusReference: '7', name: 'Canceled', statusCategory: 'DONE' },
  ],
  workflows: [{
    id: 'wf1', name: 'RR: Service Request Fulfilment', version: { id: 'v', versionNumber: 3 }, description: '',
    statuses: [{ statusReference: '1' }, { statusReference: '5' }, { statusReference: '6' }, { statusReference: '7' }],
    transitions: [
      { id: '11', name: 'Resolve this issue', toStatusReference: '5', validators: [{ ruleKey: 'system:x', parameters: {} }] },
      { id: '21', name: 'Close', toStatusReference: '6', validators: [] },
      { id: '31', name: 'Cancel request', toStatusReference: '7', validators: [] },
      { id: '41', name: 'Respond to customer', toStatusReference: '1', validators: [] },
    ],
    startPointLayout: { x: 0, y: 0 },
  }],
};
const ARI = 'ari:cloud:ecosystem::extension/app/env/static/responsive-validator';
const FORGE_RULE = { ruleKey: 'forge:expression-validator', ruleType: 'Validator', id: ARI };

test('attachRule adds the rule to the resolve transition only, with a fresh id and no rule id', () => {
  const r = attachRule(READ, FORGE_RULE, 'uuid-1');
  assert.deepEqual(r.transitions, ['Resolve this issue']);
  const t = r.payload.workflows[0].transitions;
  assert.deepEqual(t[0].validators, [{ ruleKey: 'system:x', parameters: {} }, { ruleKey: 'forge:expression-validator', parameters: { key: ARI, config: '', id: 'uuid-1' } }]);
  assert.deepEqual(t[1].validators, []); // Close lands on a done status too and stays open
  assert.equal(r.payload.workflows[0].version.versionNumber, 3);
  assert.deepEqual(r.payload.statuses[0], { id: '1', name: 'Waiting for support', statusCategory: 'IN_PROGRESS', statusReference: '1', description: undefined });
});

test('attachRule replaces an earlier copy of our rule instead of adding a second', () => {
  const read = structuredClone(READ);
  read.workflows[0].transitions[0].validators.push({ id: 'old', ruleKey: 'forge:expression-validator', parameters: { key: ARI, config: '', id: 'old-p' } });
  const v = attachRule(read, FORGE_RULE, 'uuid-2').payload.workflows[0].transitions[0].validators;
  assert.equal(v.filter(x => x.parameters.key === ARI).length, 1);
  assert.equal(v.at(-1).parameters.id, 'uuid-2');
});

test('attachRule refuses a workflow with no resolve transition', () => {
  const read = structuredClone(READ);
  read.workflows[0].transitions = read.workflows[0].transitions.filter(t => t.id !== '11');
  assert.match(attachRule(read, FORGE_RULE, 'u').error, /No transition named like Resolve/);
  assert.match(attachRule({ workflows: [] }, FORGE_RULE, 'u').error, /No workflow/);
});

test('ruleAttached reads GET /rest/api/3/workflow/rule/config', () => {
  const cfg = { values: [
    { workflowId: { name: 'Other' }, validators: [{ key: RULE_MODULE }] },
    { workflowId: { name: 'RR: Service Request Fulfilment' }, validators: [] },
  ] };
  assert.equal(ruleAttached(cfg, 'RR: Service Request Fulfilment'), false);
  cfg.values[1].validators.push({ id: 'p', key: RULE_MODULE, configuration: { disabled: false } });
  assert.equal(ruleAttached(cfg, 'RR: Service Request Fulfilment'), true);
  cfg.values[1].validators[0].configuration.disabled = true;
  assert.equal(ruleAttached(cfg, 'RR: Service Request Fulfilment'), false);
});

// sampleSlice: what a judge's site without the demo users gets seeded.
const corpus = JSON.parse(readFileSync(new URL('../src/seed/corpus.json', import.meta.url)));
const allNames = [...new Set([...corpus.custodians, ...corpus.workItems.flatMap(w => [w.assignee, w.reporter])])];
const people = pool => mapPeople({ names: allNames, found: {}, pool, first: SAMPLE.custodian }).users;
// Pages the graph returns for the custodian's account: linked from a seeded item that account holds.
const graphPages = (items, users) => {
  const mine = new Set(corpus.workItems.filter(w => items.has(w.ref) && [w.assignee, w.reporter].some(n => users[n] === users[SAMPLE.custodian])).map(w => w.ref));
  return corpus.pages.filter(p => [...p.linksFrom, ...p.remoteLinkFrom].some(w => mine.has(w))).map(p => p.ref).sort();
};

test('sampleSlice: a demo site, and a site with enough people, seed the whole corpus', () => {
  const demo = Object.fromEntries(allNames.map(n => [n, n]));
  assert.equal(sampleSlice(corpus, SAMPLE.custodian, demo), null);
  assert.equal(sampleSlice(corpus, SAMPLE.custodian, people(['judge', 'b'])), null);
});

test('sampleSlice: with one person, the sample shows the same records as on a demo site', () => {
  const all = new Set(corpus.workItems.map(w => w.ref));
  const demo = Object.fromEntries(allNames.map(n => [n, n]));
  const one = people(['judge']);
  assert.equal(graphPages(all, one).length, 48, 'without the slice, one person gets 48 graph records');
  const s = sampleSlice(corpus, SAMPLE.custodian, one);
  assert.ok(s);
  const seeded = new Set(s.items);
  assert.deepEqual(graphPages(seeded, one), graphPages(all, demo));
  for (const p of graphPages(seeded, one)) assert.ok(s.pages.includes(p), `${p} is seeded`);
  for (const p of SAMPLE.keywordMisses) assert.ok(graphPages(seeded, one).includes(p), `${p} still found by the graph`);
  assert.ok(s.pages.includes('P405'), 'the keyword-only study is seeded, so the graph still misses it');
});

// Request type and a second sample (contract C7). Shapes follow the JSM REST docs:
// GET and POST /rest/servicedeskapi/servicedesk/{id}/requesttype, GET .../requesttype/{id}/field.
const TYPES = [{ id: '10', name: 'Fix an account problem', issueTypeId: '100' }, { id: '11', name: 'Get a guest wifi account', issueTypeId: '101' }];
const OURS = { id: '77', name: REQUEST_TYPE, issueTypeId: '100' };

test('picks the Public records request type when it exists, else the first type', () => {
  assert.equal(REQUEST_TYPE, 'Public records request');
  assert.equal(pickRequestType([...TYPES, OURS]).id, '77');
  assert.equal(pickRequestType(TYPES).id, '10');
  assert.equal(pickRequestType([]), undefined);
  assert.equal(pickRequestType(undefined), undefined);
});

test('request type row: creates the type on the first type\'s issue type, once', async () => {
  const calls = [];
  const io = { types: async () => TYPES, create: async body => { calls.push(body); return { ok: true, status: 200, json: { ...OURS } }; } };
  const row = await requestTypeRow(io, true);
  assert.equal(row.state, 'ok');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'Public records request');
  assert.equal(calls[0].issueTypeId, '100', 'same issue type, so the resolve rule\'s workflow still applies');
  assert.doesNotMatch(calls[0].description, /Kentucky|Open Records Act/, 'neutral: the site may be under any state\'s law');
  // A second run (Continue, or a create that timed out but landed) finds it by name and makes nothing.
  const again = await requestTypeRow({ types: async () => [...TYPES, OURS], create: async () => { throw new Error('must not create twice'); } }, true);
  assert.equal(again.state, 'ok');
});

test('request type creation failure leaves setup green on every other row', async () => {
  const refused = { types: async () => TYPES, create: async () => ({ ok: false, status: 403, json: { errorMessage: 'scope does not match' } }) };
  const thrown = { types: async () => TYPES, create: async () => { throw new Error('timeout'); } };
  const noList = { types: async () => { throw new Error('boom'); }, create: async () => ({ ok: true }) };
  const empty = { types: async () => [], create: async () => ({ ok: true }) };
  for (const io of [refused, thrown, noList, empty]) {
    const row = await requestTypeRow(io, true);
    assert.equal(row.state, 'warn', 'amber, never a failed row and never a throw, so the build goes on');
    assert.ok(row.text.length > 0);
  }
  assert.match((await requestTypeRow(refused, true)).text, /403/);
  assert.match((await requestTypeRow(refused, true)).text, /Fix an account problem/, 'says which type the sample falls back to');
  // A service project the admin picked is never edited.
  let created = 0;
  const picked = await requestTypeRow({ types: async () => TYPES, create: async () => { created++; return { ok: true }; } }, false);
  assert.equal(picked.state, 'warn');
  assert.equal(created, 0);
  // The page only stops the build on a required row that is not green.
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /\['reqtype', [^\]]*, true\]/, 'the request type step is marked optional on the setup page');
  // And the sample still gets filed, on the first type.
  const io = sampleIo(TYPES);
  const r = await fileSample(io, SEEDED, SAMPLE);
  assert.equal(io.bodies[0].requestTypeId, '10');
  assert.equal(r.key, 'REC-1');
});

// A fake service desk that hands out REC-1, REC-2, ... and records what was asked of it.
const SEEDED = { jsmProjectKey: 'REC', users: { 'Cassi Owens': 'acc-cassi' }, names: { 'acc-cassi': 'Cassi Owens' } };
function sampleIo(types, fields = [], refuse = () => false) {
  const io = { bodies: [], saved: {}, n: 0 };
  io.desks = async () => [{ id: '3', projectKey: 'OTHER' }, { id: '4', projectKey: 'REC' }];
  io.types = async deskId => { assert.equal(deskId, '4'); return types; };
  io.fields = async () => fields;
  io.create = async body => {
    io.bodies.push(body);
    if (refuse(body)) return { ok: false, status: 400, json: {} };
    return { ok: true, status: 201, json: { issueKey: `REC-${++io.n}` } };
  };
  io.suggest = async (key, value) => { io.saved[key] = value; };
  return io;
}

test('a second sample gets the same scope prefill and a new key', async () => {
  const io = sampleIo([...TYPES, OURS]);
  const first = await fileSample(io, SEEDED, SAMPLE);
  const second = await fileSample(io, SEEDED, SAMPLE);
  assert.equal(first.key, 'REC-1');
  assert.equal(second.key, 'REC-2');
  assert.deepEqual(io.saved['REC-2'], io.saved['REC-1']);
  assert.deepEqual(io.saved['REC-2'], { custodians: [{ name: 'Cassi Owens', accountId: 'acc-cassi' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' });
  assert.equal(io.bodies.length, 2, 'one request each and nothing else');
  assert.deepEqual(io.bodies[1], { serviceDeskId: '4', requestTypeId: '77', requestFieldValues: { summary: SAMPLE.summary, description: SAMPLE.text } });
});

test('a refused Public records request type falls back to the first type, so the sample still exists', async () => {
  const io = sampleIo([...TYPES, OURS], [], body => body.requestTypeId === '77');
  const r = await fileSample(io, SEEDED, SAMPLE);
  assert.equal(r.key, 'REC-1');
  assert.equal(r.requestType, 'Fix an account problem');
  assert.equal(io.bodies.at(-1).requestTypeId, '10');
  assert.deepEqual(Object.keys(io.saved), ['REC-1'], 'prefill stored once, on the request that exists');
  // Both refused: the error carries Jira's status, as before.
  await assert.rejects(fileSample(sampleIo([...TYPES, OURS], [], () => true), SEEDED, SAMPLE), /not created \(400\)/);
});

test('a sample filed with no custodian prefills the phrase and dates only, so the clerk starts from the requester\'s words', async () => {
  const io = sampleIo(TYPES);
  const r = await fileSample(io, SEEDED, { ...SAMPLE, custodian: null });
  assert.deepEqual(io.saved[r.key], { custodians: [], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' });
  assert.deepEqual(io.bodies[0].requestFieldValues, { summary: SAMPLE.summary, description: SAMPLE.text }, 'same request text');
});

test('the sample prefill names the person the custodian was mapped onto', async () => {
  const io = sampleIo(TYPES);
  await fileSample(io, { jsmProjectKey: 'REC', users: { 'Cassi Owens': 'judge' }, names: { judge: 'Jo Judge' } }, SAMPLE);
  assert.deepEqual(io.saved['REC-1'].custodians, [{ name: 'Jo Judge', accountId: 'judge' }]);
  await assert.rejects(fileSample(io, { ...SEEDED, jsmProjectKey: 'NOPE' }, SAMPLE), /not a service project/);
  await assert.rejects(fileSample(sampleIo([]), SEEDED, SAMPLE), /no request type/);
});

test('priority is set only when the field is on the create screen', async () => {
  const PRIORITY = { fieldId: 'priority', validValues: [{ value: '1', label: 'Critical' }, { value: '3', label: 'Medium' }] };
  assert.equal(pickPriority([{ fieldId: 'summary' }]), null);
  assert.equal(pickPriority(undefined), null);
  assert.deepEqual(pickPriority([PRIORITY]), { id: '3' });
  assert.deepEqual(pickPriority([{ fieldId: 'priority', validValues: [{ value: '9', label: 'Normal' }] }]), { id: '9' });
  assert.equal(pickPriority([{ fieldId: 'priority', validValues: [{ value: '1', label: 'Critical' }] }]), null, 'no normal value: leave Jira\'s default');

  const on = sampleIo(TYPES, [PRIORITY]);
  await fileSample(on, SEEDED, SAMPLE);
  assert.deepEqual(on.bodies[0].requestFieldValues.priority, { id: '3' });

  // If Jira refuses the priority, the sample is filed without it instead of failing the seed.
  const refused = sampleIo(TYPES, [PRIORITY], body => 'priority' in body.requestFieldValues);
  const r = await fileSample(refused, SEEDED, SAMPLE);
  assert.equal(r.key, 'REC-1');
  assert.equal(refused.bodies.length, 2);
  assert.equal('priority' in refused.bodies[1].requestFieldValues, false);

  // A fields lookup that throws is skipped silently.
  const broken = sampleIo(TYPES);
  broken.fields = async () => { throw new Error('nope'); };
  assert.equal((await fileSample(broken, SEEDED, SAMPLE)).key, 'REC-1');
});

test('the Demo records row states what was seeded: the whole corpus, or the one-person slice', () => {
  assert.equal(seedRowText(null, 'REC-1'), `Seeded ${corpus.workItems.length} work items, ${corpus.pages.length} pages and the sample request REC-1.`);
  assert.equal(seedRowText({ items: 8, pages: 29 }, 'REC-1'), 'Seeded 8 work items, 29 pages and the sample request REC-1.');
  // A Build that filed the sample week names it, so the docket's other requests aren't a surprise (a fresh test site, 2026-12-05).
  assert.equal(seedRowText({ items: 8, pages: 29 }, 'REC-1', 18), 'Seeded 8 work items, 29 pages, the sample request REC-1 and 18 other fictional requests for the Records docket.');
  assert.equal(seedRowText(null, 'REC-1', 0), seedRowText(null, 'REC-1'));
});

test('setup progress comes from the rows, and only the required rows gate the success box', () => {
  const row = (title, state, optional) => ({ title, state, optional });
  // Continue on a half-built site: two rows already green before anything runs.
  const half = [row('Products', 'ok'), row('Jira', 'ok'), row('Service', 'working'), row('Space'), row('Type', undefined, true)];
  assert.deepEqual(setupProgress(half), { value: 2 / 5, running: 'Service', ready: false });
  // Optional rows amber or never run, People amber (not a demo site), Graph amber (waited out): ready.
  const done = [row('Products', 'ok'), row('Type', 'warn', true), row('Rule', undefined, true), row('People', 'warn'), row('Graph', 'warn')];
  assert.equal(setupProgress(done).ready, true);
  assert.equal(setupProgress(done).running, null);
  // A required row that is still working, failed or missing holds it back.
  for (const state of ['working', 'fail', undefined])
    assert.equal(setupProgress([...done.slice(0, 4), row('Graph', state)]).ready, false, `Graph ${state}`);
});

test('no dead ends: the sample link shows once the sample exists, and a failed call frees the buttons', () => {
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  const link = setup.split('\n').find(l => l.includes('Open the sample request {sample}'));
  assert.doesNotMatch(link, /ready|waited/, 'the link does not wait for the graph');
  assert.doesNotMatch(setup, /Seeded 42/, 'counts come from seedRowText');
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  const search = panel.slice(panel.indexOf('const search = async'), panel.indexOf('const keyword = async'));
  assert.match(search, /finally \{ setBusy\(''\); \}/, 'Search the graph always clears busy');
  assert.match(panel, /if \(!v\) return error \?/, 'a failed first load shows the error, not Loading... forever');
  const send = panel.slice(panel.indexOf('title={gateTitle(v.snapshot?.next'), panel.indexOf('>Send response and resolve<'));
  assert.match(send, /\{busy && /, 'progress shows beside Send');
});

// A fake site for ensureContainer: `landed` holds keys that exist, `refuse` makes a create fail.
function site({ landed = [], refuse = () => false, landsAnyway = () => false } = {}) {
  const s = { have: new Set(landed), creates: [], saves: 0 };
  s.exists = async k => s.have.has(k);
  s.create = async k => { s.creates.push(k); if (refuse(k)) { if (landsAnyway(k)) s.have.add(k); return { ok: false, status: 504, json: {} }; } s.have.add(k); return { ok: true }; };
  s.save = async () => { s.saves++; };
  return s;
}
const fresh = () => ({ keys: {}, created: {}, rows: {} });

test('ensureContainer: a create that timed out but landed is found on the next press, never made twice', async () => {
  const s = site({ refuse: () => true, landsAnyway: () => true }), st = fresh();
  assert.deepEqual(await ensureContainer(st, 'jsm', 'REC', s.exists, s.create, [], s.save), { state: 'ok', text: 'Created service project REC.' });
  assert.deepEqual(s.creates, ['REC'], 'the refused create had landed, so it was found and not retried under a new key');
  assert.deepEqual(await ensureContainer(st, 'jsm', 'REC', s.exists, s.create, [], s.save), { state: 'ok', text: 'Created service project REC.' });
  assert.equal(s.creates.length, 1, 'the next press reuses the recorded key');
  assert.ok(s.saves >= 1, 'the key is recorded before the create');
});

test('ensureContainer: a taken key moves to the next free key, and four refusals give a fail row and clear the key', async () => {
  const taken = site({ landed: ['REC'] }), st = fresh();
  assert.equal((await ensureContainer(st, 'jsm', 'REC', taken.exists, taken.create, ['REC'], taken.save)).text, 'Created service project REC2.');
  const s = site({ refuse: () => true }), st2 = fresh();
  const row = await ensureContainer(st2, 'jsm', 'REC', s.exists, s.create, [], s.save);
  assert.equal(row.state, 'fail');
  assert.match(row.text, /504/);
  assert.deepEqual(s.creates, ['REC', 'REC2', 'REC3', 'REC4']);
  assert.equal(st2.keys.jsm, null);
});

test('createWithTemplates: a missing template moves to the next one; any other refusal stops', async () => {
  const gone = { ok: false, status: 400, json: { errorMessages: ['The project template specified does not exist. Make sure the project template is available in your Jira instance.'], errors: {} } };
  const tried = [];
  const r = await createWithTemplates(['itsm', 'basic', 'legal'], async t => { tried.push(t); return t === 'itsm' ? gone : { ok: true }; });
  assert.ok(r.ok);
  assert.deepEqual(tried, ['itsm', 'basic'], 'stops at the first template the site has');
  const tried2 = [];
  const denied = { ok: false, status: 403, json: { errorMessages: ['You must have global administrator rights.'] } };
  assert.equal(await createWithTemplates(['a', 'b'], async t => { tried2.push(t); return denied; }), denied);
  assert.deepEqual(tried2, ['a'], 'a permission error is not retried with another template');
});

test('ensureContainer: the fail row shows Jira\'s errorMessages when errors is empty (fresh site printed "400 {}")', async () => {
  const st = fresh(), s = { exists: async () => false, save: async () => {}, create: async () => ({ ok: false, status: 400, json: { errorMessages: ['The project template specified does not exist.'], errors: {} } }) };
  const row = await ensureContainer(st, 'jsm', 'REC', s.exists, s.create, [], s.save);
  assert.match(row.text, /400 \["The project template specified does not exist\."\]/);
});

test('a request type whose form has only Summary gets the sample without a description, then the description on the work item', async () => {
  const io = sampleIo([...TYPES, OURS], [{ fieldId: 'summary', required: true }], body => 'description' in body.requestFieldValues);
  io.described = {};
  io.describe = async (key, text) => { io.described[key] = text; };
  const r = await fileSample(io, SEEDED, SAMPLE);
  assert.equal(r.requestType, REQUEST_TYPE, 'stays on Public records request instead of falling back (fresh site, 2026-11-26)');
  assert.deepEqual(io.bodies[0].requestFieldValues, { summary: SAMPLE.summary });
  assert.equal(io.described[r.key], SAMPLE.text);
});

test('ensureContainer names what it made, so a Jira project and a space with the same key read apart', async () => {
  const a = site(), b = site();
  assert.equal((await ensureContainer(fresh(), 'jira', 'PWIT', a.exists, a.create, [], a.save)).text, 'Created Jira project PWIT.');
  assert.equal((await ensureContainer(fresh(), 'space', 'PWIT', b.exists, b.create, [], b.save)).text, 'Created Confluence space PWIT.');
  const st = { keys: { space: 'PWIT' }, created: { space: false }, rows: {} };
  assert.equal((await ensureContainer(st, 'space', 'PWIT', b.exists, b.create, [], b.save)).text, 'Using Confluence space PWIT.');
});

test('resolution row: adds "Done" only on a site with no resolutions, never touches existing ones, never throws', async () => {
  const made = [];
  const none = { list: async () => [], create: async body => { made.push(body); return { ok: true, status: 201, json: { id: '10000' } }; } };
  const row = await resolutionRow(none);
  assert.equal(row.state, 'ok');
  assert.match(row.text, /Added one named "Done"/);
  assert.deepEqual(made.map(b => b.name), ['Done']);
  const some = { list: async () => [{ id: '1', name: 'Fixed' }], create: async () => { throw new Error('must not create'); } };
  assert.deepEqual(await resolutionRow(some), { state: 'ok', text: 'This site has 1 resolution, so Jira\'s Resolve can set one.' });
  for (const io of [{ list: async () => [], create: async () => ({ ok: false, status: 403 }) }, { list: async () => { throw new Error('401'); }, create: async () => ({ ok: true }) }]) {
    const r = await resolutionRow(io);
    assert.equal(r.state, 'warn', 'amber, so the build goes on');
  }
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /\['resolution', [^\]]*, true\]/, 'the resolution step is optional on the setup page');
  assert.ok(setup.indexOf("['resolution'") < setup.indexOf("['rule'"), 'before the resolve rule');
});

test('Send sets "Done" when the site has it and falls back to the bare move; with none it only moves', () => {
  assert.deepEqual(transitionBodies('31', [{ id: '5', name: 'Fixed' }, { id: '7', name: 'Done' }]),
    [{ transition: { id: '31' }, fields: { resolution: { id: '7' } } }, { transition: { id: '31' } }]);
  assert.deepEqual(transitionBodies('31', []), [{ transition: { id: '31' } }]);
  assert.deepEqual(transitionBodies('31', undefined), [{ transition: { id: '31' } }]);
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /transitionBodies\(done\.id/, 'resolveIssue uses it');
});

test('request type row says when the type is not on the portal yet, since no API call adds it to a group', async () => {
  const created = await requestTypeRow({ types: async () => TYPES, create: async () => ({ ok: true, status: 200, json: { ...OURS, groupIds: [] } }) }, true);
  assert.equal(created.state, 'ok');
  assert.match(created.text, /not under Raise a request on the portal yet/);
  const grouped = await requestTypeRow({ types: async () => [...TYPES, { ...OURS, groupIds: ['12'] }], create: async () => ({ ok: true }) }, true);
  assert.equal(grouped.text, `Sample requests are filed as "${REQUEST_TYPE}".`);
});

test('every optional step lists its clicks, and the page shows them under an amber row', () => {
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  for (const k of ['reqtype', 'resolution', 'rule']) {
    assert.ok(HAND_CLICKS[k].length >= 2, k);
    assert.match(setup, new RegExp(`\\['${k}', [^\\]]*, true\\]`), `${k} is optional`);
  }
  assert.ok(HAND_CLICKS.rule.some(c => c.includes('Silcrow decision check')));
  assert.match(setup, /HAND_CLICKS\[k\]/);
  assert.ok(!/\u2014/.test(JSON.stringify(HAND_CLICKS)));
});

test('createWithTemplates reads a template error from errors{} too, and with no template left ensureContainer fails at once', async () => {
  const inErrors = { ok: false, status: 400, json: { errorMessages: [], errors: { projectTemplateKey: 'The project template is not valid.' } } };
  const tried = [];
  const r = await createWithTemplates(['itsm', 'basic'], async t => { tried.push(t); return t === 'itsm' ? inErrors : { ok: true }; });
  assert.ok(r.ok);
  assert.deepEqual(tried, ['itsm', 'basic'], 'a template error in errors{} moves on like one in errorMessages');
  const gone = { ok: false, status: 400, json: { errorMessages: ['The project template specified does not exist.'], errors: {} } };
  const posts = [], st = fresh();
  const create = key => createWithTemplates(['a', 'b', 'c', 'd'], async t => { posts.push(`${key}:${t}`); return gone; });
  const row = await ensureContainer(st, 'jsm', 'REC', async () => false, create, [], async () => {});
  assert.equal(row.state, 'fail');
  assert.match(row.text, /does not exist/);
  assert.deepEqual(posts, ['REC:a', 'REC:b', 'REC:c', 'REC:d'], 'one key, each template once: another key cannot bring a template back');
  assert.equal(st.keys.jsm, null);
});

// the development site, Dec 4: the rule went on "Fix an account problem"'s workflow; "Public records request" was added later on
// another issue type, and REC-36 (filed on it) resolved with no check.
test('the rule covers every issue type a sample can land on: our type, the first type, and each filed sample', () => {
  const types = [{ name: 'Fix an account problem', issueTypeId: 10007 }, { name: 'Get IT help', issueTypeId: 10008 }, { name: REQUEST_TYPE, issueTypeId: 10010 }];
  assert.deepEqual(ruleIssueTypes(types), ['10010', '10007']);
  assert.deepEqual(ruleIssueTypes(types, [{ issueTypeId: '10007' }, { issueTypeId: '10012' }]), ['10010', '10007', '10012']);
  assert.deepEqual(ruleIssueTypes(types.slice(0, 2)), ['10007']); // no type of ours: only the first, the one samples use
  assert.deepEqual(ruleIssueTypes([]), []);
});

test('the rule row is green only when every such workflow has the rule, and names the one that lacks it', () => {
  const opts = { created: true, typeName: REQUEST_TYPE, samples: 2 };
  assert.deepEqual(ruleRow([{ name: 'A', attached: true }, { name: 'B', attached: true }], opts),
    { state: 'ok', text: 'Jira\'s own Resolve on "Public records request" requests, and on every sample request, now runs the Silcrow decision check.' });
  assert.equal(ruleRow([{ name: 'A', attached: true }], { ...opts, samples: 0 }).text, 'Jira\'s own Resolve on "Public records request" requests now runs the Silcrow decision check.');
  assert.deepEqual(ruleRow([{ name: 'A', attached: true }, { name: 'B', attached: false, error: 'No transition named like Resolve leads to a done status in this workflow.' }], opts),
    { state: 'warn', text: 'Not attached to the workflow "B": No transition named like Resolve leads to a done status in this workflow.' });
  assert.match(ruleRow([{ name: 'B', attached: false }], opts).text, /it does not read back yet/);
  // A service project the admin already had is never edited, so its missing rule is reported, not fixed.
  assert.equal(ruleRow([{ name: 'B', attached: false }], { ...opts, created: false }).text, 'Not attached: Silcrow only edits a service project it created.');
  assert.equal(ruleRow([], opts).state, 'warn');
});

test('a rule row stored at Build reads with the current product name when the setup page loads', () => {
  // Sites built before 10.12.0 stored "Responsive decision check" in the row text; presentRule writes the sentence again.
  const stored = { state: 'ok', text: 'Jira\'s own Resolve on "Public records request" requests, and on every sample request, now runs the Responsive decision check.' };
  assert.deepEqual(presentRule(stored), { state: 'ok', text: 'Jira\'s own Resolve on "Public records request" requests, and on every sample request, now runs the Silcrow decision check.' });
  const alone = presentRule({ state: 'ok', text: 'Jira\'s own Resolve on "Public records request" requests now runs the Responsive decision check.' });
  assert.equal(alone.text, 'Jira\'s own Resolve on "Public records request" requests now runs the Silcrow decision check.');
  // Other states and other rows pass through unchanged.
  assert.deepEqual(presentRule({ state: 'warn', text: 'Not attached: Silcrow only edits a service project it created.' }), { state: 'warn', text: 'Not attached: Silcrow only edits a service project it created.' });
  assert.equal(presentRule(undefined), undefined);
  // The sentence a fresh Build stores is the same one the read path writes.
  const fresh = ruleRow([{ name: 'A', attached: true }], { created: true, typeName: REQUEST_TYPE, samples: 0 });
  assert.deepEqual(presentRule(fresh), fresh);
});

test('Build retries a step whose call timed out, and a reload keeps the row the server has not saved', () => {
  // a fresh test site, 2026-12-05: a service project create ran past the 25 s limit on a fresh site, the build stopped,
  // and the reload wiped the row, so the page showed "Not started" with no reason.
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /const PROVISION_TRIES = [2-9];/);
  assert.match(setup, /tries >= PROVISION_TRIES/);
  assert.match(setup, /setRows\(x => \(\{ \.\.\.x, \.\.\.o\.setup\.rows \}\)\)/);
  assert.doesNotMatch(setup, /setRows\(o\.setup\.rows\)/);
});

test('a seed left part way is not treated as done: the row says so and Continue resumes it', () => {
  // a fresh test site, 2026-12-05: the page closed during Build after the sample, so only 5 of the 18 docket requests were
  // filed, and Continue skipped the seed because the sample key existed.
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /if \(same && o\.seed\.sampleRequestKey && o\.seed\.done >= o\.seed\.total\) return true;/);
  assert.match(setup, /o\.seed\.done < o\.seed\.total\s*\n?\s*\? \{ state: 'working'/);
  assert.match(setup, /Press Continue to finish; nothing is made twice\./);
});

test('the setup page shows only a loading line until the stored state and the first graph check are read', () => {
  // Judge run Dec 7: "Build the demo agency", then "Continue" with the Graph row "Not started", for about 1.6 s.
  const setup = readFileSync(new URL('../src/frontend/setup.jsx', import.meta.url), 'utf8');
  assert.match(setup, /const \[loaded, setLoaded\] = useState\(false\);/);
  assert.match(setup, /load\(\)\.then\(o => o\.seed\?\.sampleRequestKey && checkGraph\(\)\)\.catch\(\(\) => \{\}\)\.finally\(\(\) => setLoaded\(true\)\)/);
  const gate = setup.indexOf("if (!loaded) return <Inline space=\"space.100\" alignBlock=\"center\"><Spinner size=\"small\" /><Text>Reading this site's setup...</Text></Inline>;");
  assert.ok(gate > 0 && gate < setup.indexOf("{started ? 'Continue' : 'Build the demo agency'}") && gate < setup.indexOf('<Row title="Graph"'), 'no button or row before the state is read');
  assert.ok(!/use(State|Effect)\(/.test(setup.slice(gate)), 'no hook after the early return');
});
