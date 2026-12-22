// Pure helpers for the zero-touch setup page. No Forge imports.
import { SAMPLE, FOLLOW_UP } from '../seed/sample.js';

export const RULE_MODULE = 'responsive-validator';

// The Demo records row. slice is { items, pages } counts on a site where only the sample's part was seeded.
// Kept simple: 42 and 66 are the corpus sizes (src/seed/corpus.json), frozen with it; test/setup.test.js checks them.
// week: how many other fictional requests the Build filed for the Records docket (src/seed/week.js), 0 or left out
// on a site seeded before the week existed.
export const seedRowText = (slice, key, week = 0) => {
  const made = `Seeded ${slice ? slice.items : 42} work items, ${slice ? slice.pages : 66} pages`;
  return week ? `${made}, the sample request ${key} and ${week} other fictional request${week === 1 ? '' : 's'} for the Records docket.` : `${made} and the sample request ${key}.`;
};

// The setup page's progress, read from its rows ({ title, state, optional } in page order) and never
// from a counter, so Continue on a half-built site shows the right fraction. Amber counts as finished:
// a step that passed with a note (people mapped, graph still filling). Optional rows never hold back ready.
export function setupProgress(rows) {
  const finished = r => r.state === 'ok' || r.state === 'warn';
  return {
    value: rows.filter(finished).length / rows.length,
    running: rows.find(r => r.state === 'working')?.title || null,
    ready: rows.every(r => r.optional || finished(r)),
  };
}

// Maps demo custodian names onto people on this site. Names found exactly once keep their person.
// The rest take unused people from pool (assignable users, the installing admin first), the sample
// custodian first, so the sample request's custodian gets a person nobody else shares when possible.
export function mapPeople({ names, found, pool, first }) {
  if (!pool.length && names.some(n => !found[n])) throw new Error('No one can be assigned work items in the new Jira project.');
  const users = { ...found };
  const used = new Set(Object.values(found));
  const free = pool.filter(id => !used.has(id));
  const missing = names.filter(n => !found[n]).sort((a, b) => (b === first) - (a === first));
  let turn = 0;
  for (const name of missing) {
    if (free.length) { users[name] = free.shift(); continue; }
    const share = pool.filter(id => id !== users[first]);
    const from = share.length ? share : pool;
    users[name] = from[turn++ % from.length];
  }
  return { users: Object.fromEntries(names.map(n => [n, users[n]])), remapped: missing };
}

// When the sample custodian shares an account with anyone else (a site with one person, say), every
// work item would land on that account and the sample would show most of the corpus. Then seed only
// the sample's slice: the custodian's work items, the pages they link, and the pages no work item
// links (keyword search still has its graph-only misses to show). Returns null on a demo site.
export function sampleSlice(corpus, custodian, users) {
  const id = users[custodian];
  if (!Object.entries(users).some(([n, a]) => n !== custodian && a === id)) return null;
  const items = corpus.workItems.filter(w => w.assignee === custodian || w.reporter === custodian).map(w => w.ref);
  const has = new Set(items);
  const pages = corpus.pages.filter(p => {
    const from = [...p.linksFrom, ...p.remoteLinkFrom];
    return !from.length || from.some(w => has.has(w));
  }).map(p => p.ref);
  return { items, pages };
}

// "Created Jira project PWIT." and "Created Confluence space PWIT.", so two rows with the same key read apart.
export const CONTAINER = { jira: 'Jira project', jsm: 'service project', space: 'Confluence space' };

export function freeKey(base, taken) {
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
}

// Builds the POST /rest/api/3/workflows/update body that adds our validator to the resolve
// transition. Spike findings (Nov 2026 build notes): no rule id (Jira assigns it), a fresh parameters.id
// (without it the rule saves but never runs), and never the Close or Cancel transitions.
// Shared by projects and the space: reuse the recorded key if it exists, else pick a free key,
// record it (save), create, and on a refused create look once more (an earlier timed-out create may
// have landed) before trying the next key. Pure apart from the injected calls, so it is tested directly.
export async function ensureContainer(st, slot, base, exists, create, taken, save) {
  if (st.keys[slot] && await exists(st.keys[slot])) return { state: 'ok', text: `${st.created[slot] ? 'Created' : 'Using'} ${CONTAINER[slot]} ${st.keys[slot]}.` };
  const tried = new Set(taken);
  let last = '';
  for (let i = 0; i < 4; i++) {
    const key = st.keys[slot] && !tried.has(st.keys[slot]) ? st.keys[slot] : freeKey(base, tried);
    st.keys[slot] = key; st.created[slot] = true;
    await save();
    const r = await create(key);
    if (r.ok || await exists(key)) return { state: 'ok', text: `Created ${CONTAINER[slot]} ${key}.` };
    // Jira puts the reason in errorMessages and sends errors as {} (fresh site, 2026-11-26: "400 {}").
    last = `${r.status} ${JSON.stringify(r.json?.errorMessages?.length ? r.json.errorMessages : Object.keys(r.json?.errors || {}).length ? r.json.errors : r.json?.message || r.json).slice(0, 200)}`;
    tried.add(key);
    if (r.noTemplate) break; // no template on this site: another key won't help, and each try costs seconds of the 25
  }
  st.keys[slot] = null;
  return { state: 'fail', text: `Could not create it (${last}). Pick an existing one below instead.` };
}

// Try each project template in turn, moving on only when Jira says the template doesn't exist (in
// errorMessages or in errors{}). Fresh developer sites (Service Collection, 2026-11-26) lack the ITSM template
// the development site and the second demo site have. When every template was refused that way, the answer carries noTemplate.
const templateError = r => /template/i.test(JSON.stringify([r.json?.errorMessages || '', r.json?.errors || '']));
export async function createWithTemplates(templates, post) {
  let r;
  for (const t of templates) {
    r = await post(t);
    if (r.ok || !templateError(r)) return r;
  }
  return r && { ...r, noTemplate: true };
}

export function attachRule(read, forgeRule, uuid) {
  const wf = read.workflows?.[0];
  if (!wf) return { error: 'No workflow found for the service project.' };
  const nameOf = Object.fromEntries((read.statuses || []).map(s => [s.statusReference, s.name]));
  const done = new Set((read.statuses || []).filter(s => s.statusCategory === 'DONE').map(s => s.statusReference));
  const label = t => `${t.name} ${nameOf[t.toStatusReference] || ''}`;
  const pick = new Set(wf.transitions.filter(t => done.has(t.toStatusReference) && /resolv/i.test(label(t)) && !/cancel/i.test(label(t))).map(t => t.id));
  if (!pick.size) return { error: 'No transition named like Resolve leads to a done status in this workflow.' };
  const ours = v => v.parameters?.key === forgeRule.id;
  const rule = { ruleKey: forgeRule.ruleKey, parameters: { key: forgeRule.id, config: '', id: uuid } };
  const transitions = wf.transitions.map(t => (pick.has(t.id) ? { ...t, validators: [...(t.validators || []).filter(v => !ours(v)), rule] } : t));
  return {
    workflowName: wf.name,
    transitions: wf.transitions.filter(t => pick.has(t.id)).map(t => t.name),
    payload: {
      statuses: read.statuses.map(({ id, name, statusCategory, statusReference, description }) => ({ id, name, statusCategory, statusReference, description })),
      workflows: [{ id: wf.id, version: wf.version, description: wf.description, statuses: wf.statuses, transitions, startPointLayout: wf.startPointLayout, loopedTransitionContainerLayout: wf.loopedTransitionContainerLayout }],
    },
  };
}

// True when GET /rest/api/3/workflow/rule/config lists our validator, enabled, on that workflow.
// It also sees a rule a judge added by hand in the workflow editor.
export const ruleAttached = (cfg, workflowName) => (cfg?.values || []).some(v => v.workflowId?.name === workflowName
  && (v.validators || []).some(x => x.key === RULE_MODULE && !x.configuration?.disabled));

// The issue types whose workflows get the resolve rule: the ones a sample request can land on. A service project
// maps issue types to workflows, so a request type added later (by hand, say) can sit on a workflow the first
// attach never saw (the development site, Dec 4: REC-36, a "Public records request", resolved with no check while the rule sat on
// "Fix an account problem"'s workflow). So: pickRequestType's type, its fallback types[0], and the issue type each
// sample was actually filed on. samples: [{ issueTypeId }]. Other workflows of the project are never touched.
export const ruleIssueTypes = (types, samples = []) =>
  [...new Set([pickRequestType(types), (types || [])[0], ...samples].filter(Boolean).map(t => String(t.issueTypeId)))];

// The resolve rule row. workflows: [{ name, attached, error }], one per workflow from ruleIssueTypes.
// Green only when every one has the rule.
export function ruleRow(workflows, { created, typeName, samples = 0 }) {
  if (!workflows.length) return { state: 'warn', text: 'Could not read the workflow the sample requests use.' };
  const missing = workflows.filter(w => !w.attached);
  if (!missing.length) return { state: 'ok', text: ruleOkText({ typeName, samples: !!samples }) };
  if (!created) return { state: 'warn', text: 'Not attached: Silcrow only edits a service project it created.' };
  return { state: 'warn', text: missing.map(w => `Not attached to the workflow "${w.name}": ${w.error || 'it does not read back yet. Check again in a minute.'}`).join(' ') };
}

const ruleOkText = ({ typeName, samples }) => `Jira's own Resolve on "${typeName}" requests${samples ? ', and on every sample request,' : ''} now runs the Silcrow decision check.`;

// Build stores the row as text, so a site built before the rename keeps "Responsive decision check" there. The
// setup page reads rows through this: the green sentence is written again from its facts, with today's name.
// Other states and other rows come back as they are.
export function presentRule(row) {
  if (row?.state !== 'ok') return row;
  const m = /^Jira's own Resolve on "(.+)" requests(, and on every sample request,)? now runs the \S+ decision check\.$/.exec(row.text || '');
  return m ? { ...row, text: ruleOkText({ typeName: m[1], samples: !!m[2] }) } : row;
}

// ---------- Resolution ----------
// A fresh developer site has no resolutions at all (GET /rest/api/3/resolution/search returns none, 2026-11-26),
// and the service project's "Resolve this issue" screen requires one, so Jira's own Resolve can never be
// pressed. io.list() returns the site's resolutions; io.create(body) posts one. Creates "Done" only when the
// site has none, and never renames or deletes one. Amber, never a throw, so the build goes on.
export async function resolutionRow(io) {
  const warn = text => ({ state: 'warn', text });
  try {
    const list = await io.list();
    if (list.length) return { state: 'ok', text: `This site has ${list.length === 1 ? '1 resolution' : `${list.length} resolutions`}, so Jira's Resolve can set one.` };
    const r = await io.create({ name: 'Done', description: 'Work on this request is complete.' });
    if (r.ok) return { state: 'ok', text: 'This site had no resolutions, so Jira\'s Resolve could not be pressed. Added one named "Done".' };
    return warn(`This site has no resolutions, and Jira did not add "Done" (${r.status}). Jira's own Resolve asks for one.`);
  } catch (e) {
    return warn(`Could not read or add resolutions (${e.message}). Jira's own Resolve asks for one.`);
  }
}

// The bodies Send tries on the resolving transition, in order. With a "Done" resolution on the site, set it,
// then once without (a transition screen with no Resolution field refuses it). Without one, only the bare move.
export function transitionBodies(transitionId, resolutions) {
  const done = (resolutions || []).find(r => /^done$/i.test(r.name || ''));
  const bare = { transition: { id: transitionId } };
  return done ? [{ ...bare, fields: { resolution: { id: done.id } } }, bare] : [bare];
}

// ---------- Request type and sample requests ----------
export const REQUEST_TYPE = 'Public records request';

// The request type sample requests are filed under, and the one whose workflow gets the resolve
// rule: ours when the service project has it, else the template's first type (the old behavior).
export const pickRequestType = types => (types || []).find(t => t.name === REQUEST_TYPE) || (types || [])[0];

// The priority to file a sample with, from GET .../requesttype/{id}/field. Null when Priority is
// not on the request type's create screen or offers no normal value, and Jira's default stays.
export function pickPriority(fields) {
  const f = (fields || []).find(x => x.fieldId === 'priority');
  const v = (f?.validValues || []).find(x => /^(normal|medium)$/i.test(x.label || ''));
  return v ? { id: v.value } : null;
}

// The clicks for doing an optional step by hand. The setup page lists them under the row whenever it is
// amber, so they show whatever the row's reason says (polish-08: a Check row with no clicks under it).
export const HAND_CLICKS = {
  reqtype: [
    'Open the service project, then Project settings, then Request types.',
    `Create a request type named "${REQUEST_TYPE}".`,
    'Add it to a portal group (Common Requests is fine), so it shows under Raise a request on the portal.',
    'Open it and add the Description field to its form, so a requester can describe the records in more than one line.',
    'Press Check again here.',
  ],
  resolution: [
    'Open Settings (the gear), then Work items, then Resolutions.',
    'Add a resolution named "Done".',
    'Press Check again here.',
  ],
  rule: [
    'Open the service project, then Project settings, then Workflows, and edit the workflow.',
    'Select the "Resolve this issue" transition, then Add rule, then Marketplace rules.',
    'Pick Silcrow decision check, then Update.',
    'Optional: Send in the request panel already refuses until every record is decided.',
  ],
};
const PORTAL = 'Jira\'s API can\'t put a request type in a portal group, so it is not under Raise a request on the portal yet. To show it there: service project settings, Request types, add it to a portal group, and add the Description field to its form so a requester can describe the records in more than one line. Sample requests and the panel work either way.';

// The setup row for our request type. io.types() lists the service project's request types and
// io.create(body) posts a new one. It is made on the first type's issue type, so the workflow that
// carries the resolve rule is the same one. Never fails and never throws: without the type, sample
// requests use the first type as before, so the row is amber and the build goes on.
export async function requestTypeRow(io, created) {
  const warn = text => ({ state: 'warn', text });
  let first;
  try {
    const types = await io.types();
    const ours = types.find(t => t.name === REQUEST_TYPE);
    if (ours) return { state: 'ok', text: `Sample requests are filed as "${REQUEST_TYPE}".${ours.groupIds?.length ? '' : ` ${PORTAL}`}` };
    first = types[0];
    if (!first) return warn('The service project has no request type yet.');
    const instead = `Sample requests use "${first.name}" instead.`;
    // Only a project this setup created: never edit a service project the admin already had.
    if (!created) return warn(`Not added: Silcrow only edits a service project it created. ${instead}`);
    const r = await io.create({
      name: REQUEST_TYPE, issueTypeId: first.issueTypeId,
      description: 'Ask this agency for public records.', // neutral: the site may be under any state's law
      helpText: 'Describe the records you want: the subject, the dates, and the office or person who holds them.',
    });
    if (r.ok) return { state: 'ok', text: `Created the "${REQUEST_TYPE}" request type.${r.json?.groupIds?.length ? '' : ` ${PORTAL}`}` };
    return warn(`Jira did not add the "${REQUEST_TYPE}" request type (${r.status}). ${instead}`);
  } catch (e) {
    return warn(`Could not add the "${REQUEST_TYPE}" request type (${e.message}).${first ? ` Sample requests use "${first.name}" instead.` : ''}`);
  }
}

// Files one sample request and stores its scope prefill, and does nothing else. io wraps the calls:
// desks(), types(deskId), fields(deskId, typeId), create(body), describe(issueKey, text), suggest(issueKey, prefill).
export async function fileSample(io, { jsmProjectKey, users, names }, sample) {
  const desk = (await io.desks()).find(d => d.projectKey === jsmProjectKey);
  if (!desk) throw new Error(`${jsmProjectKey} is not a service project.`);
  const types = await io.types(desk.id);
  const picked = pickRequestType(types);
  if (!picked) throw new Error(`${jsmProjectKey} has no request type.`);
  // If Jira refuses "Public records request", try the template's first type once, so the sample still exists.
  let type, r;
  for (type of new Set([picked, types[0]])) {
    const fields = await io.fields(desk.id, type.id).catch(() => null);
    // A type setup created on the basic ITSM template has only Summary on its form, and Jira refuses
    // a description there (fresh site, 2026-11-26); the description goes on the work item afterwards.
    const has = id => !!fields?.some(f => f.fieldId === id);
    const late = has('summary') && !has('description');
    const values = late ? { summary: sample.summary } : { summary: sample.summary, description: sample.text };
    const body = { serviceDeskId: desk.id, requestTypeId: type.id, requestFieldValues: values };
    const priority = pickPriority(fields);
    r = priority && await io.create({ ...body, requestFieldValues: { ...body.requestFieldValues, priority } });
    if (!r?.ok) r = await io.create(body);
    if (r.ok) { if (late) await io.describe(r.json.issueKey, sample.text); break; }
  }
  if (!r.ok) throw new Error(`Sample request was not created (${r.status}).`);
  const key = r.json.issueKey;
  // The request panel's scope form starts blank; "Use the sample scope" fills it from this (card G1).
  // custodian null: the phrase and dates only, so the clerk starts from the requester's words.
  const id = sample.custodian && users[sample.custodian];
  const custodians = sample.custodian ? [{ name: names[id] || sample.custodian, accountId: id }] : [];
  const prefill = { custodians, from: sample.from, to: sample.to, keywordPhrase: sample.keywordPhrase };
  await io.suggest(key, prefill);
  return { key, requestType: type.name, prefill };
}

// One more seeded request, for the setup page's two buttons. st: the seed state; returns the new state and the key.
// "Seed another sample request" (followUp false) files the sample again, word for word, with no custodian, so the
// flow can be run twice and eval/timing/PROTOCOL.md can seed copies of the same 12 records. "Seed a follow-up
// question" (followUp true) files FOLLOW_UP (card S2) and lists the key in followUps, which have no answer key.
// Both go in moreSamples. Nothing else is seeded.
export async function fileAnother(io, st, followUp = false) {
  const r = await fileSample(io, { jsmProjectKey: st.target.jsmProjectKey, users: st.users, names: st.names }, followUp ? FOLLOW_UP : { ...SAMPLE, custodian: null });
  const next = { ...st, moreSamples: [...(st.moreSamples || []), r.key], ...(followUp ? { followUps: [...(st.followUps || []), r.key] } : {}) };
  return { st: next, key: r.key, requestType: r.requestType };
}
