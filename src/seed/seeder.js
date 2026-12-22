// Seeds the fictional agency corpus into a Jira project, a Confluence space and a JSM project the
// judge picked. Resumable: each call runs tasks for up to budgetMs and saves progress in KVS.
// The containers come from the setup page (created by src/setup/provision.js or picked by the admin).
import { route } from '@forge/api';
import { kv, rest, log, tg } from '../forge.js';
import { mapPeople, sampleSlice, fileSample, fileAnother, pickRequestType } from '../setup/plan.js';
import { paginate, curatedQuery, refused } from '../graph/client.js';
import { localDate } from '../ledger/copy.js';
import { KY_HOLIDAYS } from '../clock/ky-holidays.js';
import CORPUS from './corpus.json';
import { SAMPLE } from './sample.js';
import { planWeek, ledgerFor, ledgerKeyFor, dueProperty, indexWeek } from './week.js';
import { commentTasks, commentText, needsComments, COMMENTS_PLANNED } from './comments.js';


const KEY = 'seed:state';
const DUE_INDEXED = 'seed:dueIndexed'; // set once every docket request carries the responsive property
const H = new Set(KY_HOLIDAYS.dates);
const putDue = (key, prop) => rest('jira', 'PUT', route`/rest/api/3/issue/${key}/properties/responsive`, prop);
const adf = text => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The Jira calls behind fileSample (src/setup/plan.js), which picks the "Public records request"
// type when the service project has it and otherwise the first type, as before.
const SAMPLE_IO = {
  desks: async () => (await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk`)).json?.values || [],
  types: async deskId => (await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk/${deskId}/requesttype?limit=100`)).json?.values || [],
  fields: async (deskId, typeId) => (await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk/${deskId}/requesttype/${typeId}/field`)).json?.requestTypeFields || [],
  create: body => rest('jira', 'POST', route`/rest/servicedeskapi/request`, body),
  describe: (key, text) => rest('jira', 'PUT', route`/rest/api/3/issue/${key}`, { fields: { description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } } }),
  suggest: (key, prefill) => kv.set(`suggest:${key}`, prefill),
};

function tasks() {
  return [
    { op: 'base' }, { op: 'users' }, { op: 'space' }, { op: 'items' },
    ...commentTasks(null), // card T1: fictional comments on the sample's work items
    ...CORPUS.pages.map(p => ({ op: 'page', ref: p.ref })),
    ...CORPUS.pages.flatMap(p => p.remoteLinkFrom.map(w => ({ op: 'remote', ref: p.ref, from: w }))),
    { op: 'request' },
    ...weekTasks(),
  ];
}

// The sample week (src/seed/week.js): fictional requests only, one step each, so a timeout resumes here.
const weekTasks = () => planWeek(localDate(new Date().toISOString()), H).map(spec => ({ op: 'week', spec }));

// For a site seeded before the week existed: queue the week behind the finished seed, then the setup page
// runs seedStep until it's done. Nothing else is filed, and nothing is sent.
export async function queueWeek() {
  const st = await kv.get(KEY);
  if (!st?.sampleRequestKey) return { error: 'Build the demo agency first.' };
  if (st.weekKeys?.length || st.todo.some(t => t.op === 'week')) return { error: 'The sample week is already filed.' };
  st.todo.push(...weekTasks());
  await kv.set(KEY, st);
  return { queued: st.todo.length };
}

// For a site seeded before the sample comments existed (card T1): queue them behind the finished seed, then the setup
// page runs seedStep until it's done. Adds comments to the seeded work items that have none from the seeder yet.
// Nothing else is created, and nothing is sent.
export async function queueComments() {
  const st = await kv.get(KEY);
  if (!st?.sampleRequestKey) return { error: 'Build the demo agency first.' };
  if (!needsComments(st)) return { error: 'The sample comments are already there.' };
  if (st.todo.some(t => t.op === 'comment')) return { queued: st.todo.length }; // a run that stopped part way goes on
  const tasks = commentTasks(Object.keys(st.map.items));
  if (!tasks.length) return { error: 'This site has none of the work items the sample comments belong to.' };
  st.todo.push(...tasks);
  await kv.set(KEY, st);
  return { queued: st.todo.length };
}

// One fictional request in the service project, filed the way fileSample files one (desk and type found once,
// kept in st.week). The form without a description field gets its text as a description afterwards.
async function fileWeekRequest(st, spec) {
  if (!st.week) {
    const desk = (await SAMPLE_IO.desks()).find(d => d.projectKey === st.target.jsmProjectKey);
    if (!desk) throw new Error(`${st.target.jsmProjectKey} is not a service project.`);
    const type = pickRequestType(await SAMPLE_IO.types(desk.id));
    if (!type) throw new Error(`${st.target.jsmProjectKey} has no request type.`);
    const fields = await SAMPLE_IO.fields(desk.id, type.id).catch(() => []);
    st.week = { deskId: desk.id, typeId: type.id, late: !fields.some(f => f.fieldId === 'description') };
  }
  const { deskId, typeId, late } = st.week;
  const r = await SAMPLE_IO.create({ serviceDeskId: deskId, requestTypeId: typeId, requestFieldValues: late ? { summary: spec.summary } : { summary: spec.summary, description: spec.text } });
  if (!r.ok) throw new Error(`Sample request "${spec.summary}" was not created (${r.status}).`);
  if (late) await SAMPLE_IO.describe(r.json.issueKey, spec.text);
  return r.json.issueKey;
}

async function run(task, st) {
  const { projectKey, spaceKey, jsmProjectKey } = st.target;
  if (task.op === 'base') {
    st.baseUrl = (await rest('jira', 'GET', route`/rest/api/3/serverInfo`)).json.baseUrl;
  }
  if (task.op === 'users') {
    // Demo users are matched by exact name. On any other site the custodians are mapped onto the
    // people who can be assigned work in the target project, the installing admin first.
    const names = [...new Set([...CORPUS.custodians, ...CORPUS.workItems.flatMap(w => [w.assignee, w.reporter])])];
    const found = {};
    for (const name of names) {
      const r = await rest('jira', 'GET', route`/rest/api/3/user/search?query=${name}&maxResults=50`);
      const hits = (r.json || []).filter(u => u.accountType === 'atlassian' && u.displayName === name);
      if (hits.length === 1) { found[name] = hits[0].accountId; st.names[hits[0].accountId] = name; }
    }
    const me = (await rest('jira', 'GET', route`/rest/api/3/myself`)).json;
    const assignable = await rest('jira', 'GET', route`/rest/api/3/user/assignable/search?project=${projectKey}&maxResults=100`);
    const people = (assignable.json || []).filter(u => u.accountType === 'atlassian' && u.active !== false);
    people.forEach(u => { st.names[u.accountId] = u.displayName; });
    const pool = [me.accountId, ...people.map(u => u.accountId).filter(id => id !== me.accountId)];
    st.names[me.accountId] = me.displayName;
    const m = mapPeople({ names, found, pool, first: SAMPLE.custodian });
    st.users = m.users; st.remapped = m.remapped; st.people = new Set(Object.values(m.users)).size;
    st.slice = sampleSlice(CORPUS, SAMPLE.custodian, st.users);
    if (st.slice) {
      const I = new Set(st.slice.items), P = new Set(st.slice.pages);
      st.todo = st.todo.filter(t => (t.op !== 'page' && t.op !== 'remote') || (P.has(t.ref) && (t.op !== 'remote' || I.has(t.from))));
    }
  }
  if (task.op === 'space') {
    const r = await rest('confluence', 'GET', route`/wiki/api/v2/spaces?keys=${spaceKey}`);
    st.spaceId = r.json?.results?.[0]?.id;
    if (!st.spaceId) throw new Error(`Confluence space ${spaceKey} not found.`);
  }
  if (task.op === 'items') {
    const types = await rest('jira', 'GET', route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
    const list = types.json.issueTypes || types.json.values || [];
    const type = list.find(t => t.name === 'Task') || list.find(t => !t.subtask);
    const seeded = st.slice ? CORPUS.workItems.filter(w => st.slice.items.includes(w.ref)) : CORPUS.workItems;
    const issueUpdates = seeded.map(w => ({ fields: {
      project: { key: projectKey }, issuetype: { id: type.id }, summary: w.summary,
      description: adf(`${CORPUS.agency}. Seeded record ${w.ref}.`),
      assignee: { id: st.users[w.assignee] }, reporter: { id: st.users[w.reporter] },
    } }));
    const r = await rest('jira', 'POST', route`/rest/api/3/issue/bulk`, { issueUpdates });
    (r.json.issues || []).forEach((iss, k) => { st.map.items[seeded[k].ref] = { key: iss.key, id: iss.id }; });
    if (r.json.errors?.length) throw new Error(`Work item creation failed: ${JSON.stringify(r.json.errors[0].elementErrors)}`);
  }
  if (task.op === 'comment') {
    // A work item outside this site's slice has no comment to carry; the task is skipped, not failed.
    const item = st.map.items[task.ref], text = commentText(task);
    if (item && text) {
      const r = await rest('jira', 'POST', route`/rest/api/3/issue/${item.key}/comment`, { body: adf(text) });
      if (!r.ok) throw new Error(`Sample comment on ${item.key} was not added (${r.status}).`);
      st.comments = (st.comments || 0) + 1;
    }
  }
  if (task.op === 'page') {
    const p = CORPUS.pages.find(x => x.ref === task.ref);
    const links = p.linksFrom.filter(w => st.map.items[w]).map(w => `${st.baseUrl}/browse/${st.map.items[w].key}`)
      .map(u => `<p>Related: <a href="${u}" data-card-appearance="inline">${u}</a></p>`).join('');
    const r = await rest('confluence', 'POST', route`/wiki/api/v2/pages`, {
      spaceId: st.spaceId, status: 'current', title: p.title, body: { representation: 'storage', value: `<p>${esc(p.body)}</p>${links}` },
    });
    // A call killed at 25 s can leave a page made but unrecorded; on Continue, take that page instead of failing.
    const made = r.ok ? r.json : (await rest('confluence', 'GET', route`/wiki/api/v2/spaces/${st.spaceId}/pages?title=${p.title}&limit=1`)).json?.results?.[0];
    if (!made?.id) throw new Error(`Page "${p.title}" was not created (${r.status}). If it already exists, pick an empty space.`);
    st.map.pages[p.ref] = { id: made.id, url: `${st.baseUrl}/wiki${made._links.webui}` };
  }
  if (task.op === 'remote') {
    const p = CORPUS.pages.find(x => x.ref === task.ref);
    const r = await rest('jira', 'POST', route`/rest/api/3/issue/${st.map.items[task.from].key}/remotelink`, { object: { url: st.map.pages[p.ref].url, title: p.title } });
    if (!r.ok) throw new Error(`Remote link for "${p.title}" failed (${r.status}).`);
  }
  if (task.op === 'request') {
    st.sampleRequestKey = (await fileSample(SAMPLE_IO, { jsmProjectKey, users: st.users, names: st.names }, SAMPLE)).key;
  }
  if (task.op === 'week') {
    const key = await fileWeekRequest(st, task.spec);
    st.weekKeys = [...(st.weekKeys || []), key];
    if (task.spec.ledger) {
      const ledger = ledgerFor(key, task.spec);
      await kv.set(ledgerKeyFor(key), ledger);
      // Not thrown: the request is filed, and a retry would file it twice. indexDue on the setup page catches it.
      const prop = dueProperty(ledger, H);
      if (prop) { const r = await putDue(key, prop); if (!r.ok) log('seed-error', { task: { op: 'due', key }, error: `status ${r.status}` }); }
    }
  }
}

export async function seedStep(target, budgetMs = 15000) {
  const t0 = Date.now();
  let st = await kv.get(KEY);
  if (!st || target) st = { target, todo: tasks(), done: 0, users: {}, names: {}, map: { items: {}, pages: {} }, ...COMMENTS_PLANNED };
  const total = st.done + st.todo.length;
  while (st.todo.length && Date.now() - t0 < budgetMs) {
    const task = st.todo[0];
    try { await run(task, st); }
    catch (e) { log('seed-error', { task, error: e.message }); await kv.set(KEY, st); return { done: false, error: e.message, step: st.done, total }; }
    st.todo.shift(); st.done++;
    // Save every 5 tasks, so a call killed at 25 s loses at most 4 (the page step above adopts those).
    if (st.done % 5 === 0) await kv.set(KEY, st);
  }
  await kv.set(KEY, st);
  return { done: !st.todo.length, step: st.done, total, sampleRequestKey: st.sampleRequestKey };
}

export const seedState = () => kv.get(KEY);

// For a site built before the seeder wrote the responsive property (judge run Dec 7): puts it on every docket request
// with a stored ledger. The setup page calls this on load once the seed is complete. Safe to run twice (a PUT of the
// same value), and after one full pass it only reads the flag. A request the clerk has answered since is skipped.
export async function indexDue() {
  if (await kv.get(DUE_INDEXED)) return { indexed: 0 };
  const st = await kv.get(KEY);
  if (!st?.weekKeys?.length || st.todo.length) return { indexed: 0 };
  const r = await indexWeek(st.weekKeys, key => kv.get(ledgerKeyFor(key)), putDue, H);
  if (!r.failed) await kv.set(DUE_INDEXED, true); // a failure tries again on the next load
  return r;
}

// One more sample request, so the flow can be run twice (fileAnother in src/setup/plan.js). Same request text, but
// the scope is filed with the phrase and dates only, no custodian: the clerk runs the keyword search and adds the
// person it suggests ("Who worked on this?"). followUp: the second question instead (FOLLOW_UP, card S2). Either
// touches nothing else: no work items, no pages, and the first sample's key (which the graph row and the benchmark
// buttons read) stays as it is.
export async function seedSample(followUp = false) {
  const st = await kv.get(KEY);
  if (!st?.sampleRequestKey) return { error: 'Build the demo agency first.' };
  try {
    const r = await fileAnother(SAMPLE_IO, st, followUp);
    await kv.set(KEY, r.st);
    return { key: r.key, requestType: r.requestType };
  } catch (e) { log('seed-error', { task: { op: followUp ? 'follow-up' : 'sample' }, error: e.message }); return { error: e.message }; }
}

// How many seeded work items the graph returns for their assignees yet. Items reach the graph a
// few minutes after seeding (spike: under about 3 minutes), so the setup page polls this.
export async function graphVisible() {
  const st = await kv.get(KEY);
  if (!st?.sampleRequestKey) return { visible: 0, expected: 0 };
  const keys = new Set(Object.values(st.map.items).map(i => i.key));
  const byUser = {};
  for (const w of CORPUS.workItems) if (st.map.items[w.ref]) (byUser[st.users[w.assignee]] ||= []).push(w.ref);
  const field = 'atlassianUserAssignedJiraWorkItems';
  const users = Object.keys(byUser).map(id => `ari:cloud:identity::user/${id}`);
  const runs = await Promise.all(users.map(userId => paginate(tg, `curated:${field}`, curatedQuery(field), { userId }, field)));
  // Refused on the server: the setup page counts the same work items from the browser (src/frontend/setup.jsx).
  if (refused(runs.map(r => r.errors))) return { graphRefused: true, field, users, keys: [...keys], expected: keys.size };
  return { visible: runs.reduce((n, r) => n + r.rows.filter(i => keys.has(i.key)).length, 0), expected: keys.size };
}
