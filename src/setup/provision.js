// Zero-touch setup: creates (or takes the admin's pick of) the three containers and attaches the
// resolve rule. One step per resolver call: the service project create took 19.6 s in the spike,
// close to the 25 s limit. Every create records its key first and looks the key up before any
// retry, so a create that timed out but succeeded is found, never made twice.
import { route } from '@forge/api';
import { kv, rest } from '../forge.js';
import { presentRule, ensureContainer, createWithTemplates, attachRule, ruleAttached, RULE_MODULE, pickRequestType, requestTypeRow, resolutionRow, ruleIssueTypes, ruleRow, CONTAINER } from './plan.js';
import { seedState } from '../seed/seeder.js';
import { validSpaceKey } from './gate.js';

const KEY = 'setup:state';
export const LOG_SPACE = 'settings:logSpaceKey';
export const setupState = async () => (await kv.get(KEY)) || { keys: {}, created: {}, rows: {} };
// The state as the setup page reads it: the rule row's sentence is written at read time (presentRule in plan.js).
export const presentSetup = st => ({ ...st, rows: Object.fromEntries(Object.entries(st.rows || {}).map(([k, r]) => [k, k === 'rule' ? presentRule(r) : r])) });

const ok = text => ({ state: 'ok', text });
const fail = text => ({ state: 'fail', text });
const warn = text => ({ state: 'warn', text });


const PROJECTS = {
  // Team-managed: the company-managed Kanban template has no Reporter on its create screen, and the
  // seeder sets reporters (the development site, 2026-11-14: "Field 'reporter' cannot be set"). the second demo site's hand-made
  // team-managed project took them. No workflow rule is needed on this project.
  jira: { base: 'PWIT', name: 'Public Works IT (fictional)', projectTypeKey: 'software', templates: ['com.pyxis.greenhopper.jira:gh-simplified-agility-kanban'] },
  // Company-managed template: Forge workflow rules only work in company-managed projects.
  // All four are company-managed. A fresh developer site (2026-11-26) refuses the first ("The project
  // template specified does not exist") and takes the rest; the development site and the second demo site take the first.
  jsm: { base: 'REC', name: 'Records requests (fictional)', projectTypeKey: 'service_desk', templates: [
    'com.atlassian.servicedesk:simplified-it-service-management',
    'com.atlassian.servicedesk:simplified-it-service-management-basic',
    'com.atlassian.servicedesk:simplified-legal-service-desk',
    'com.atlassian.servicedesk:simplified-external-service-desk',
  ] },
};

const findProject = async key => key && (await rest('jira', 'GET', route`/rest/api/3/project/${key}`)).ok;
const findSpace = async key => key && (await rest('confluence', 'GET', route`/wiki/api/v2/spaces?keys=${key}`)).json?.results?.[0];

const ensure = (st, slot, base, exists, create, taken) => ensureContainer(st, slot, base, exists, create, taken, () => kv.set(KEY, st));

const STEPS = {
  async products() {
    const [jsm, wiki] = await Promise.all([
      rest('jira', 'GET', route`/rest/servicedeskapi/info`),
      // A throw (Confluence unticked at install) reads as not answering, so the reinstall row shows.
      rest('confluence', 'GET', route`/wiki/api/v2/spaces?limit=1`).catch(() => ({ ok: false })),
    ]);
    const missing = [!jsm.ok && 'Jira Service Management', !wiki.ok && 'Confluence'].filter(Boolean);
    return missing.length ? fail(`Not answering: ${missing.join(' and ')}. Silcrow needs Jira, Jira Service Management and Confluence on this site. If Confluence was unticked at install, reinstall from the link with it ticked.`)
      : ok('Jira, Jira Service Management and Confluence answer.');
  },

  async jira(st, ctx) { return project(st, ctx, 'jira'); },
  async jsm(st, ctx) { return project(st, ctx, 'jsm'); },

  async space(st) {
    const all = await rest('confluence', 'GET', route`/wiki/api/v2/spaces?limit=250`);
    const taken = (all.json?.results || []).map(s => s.key);
    const row = await ensure(st, 'space', 'PWIT', findSpace, async key => {
      const name = 'Public Works IT (fictional)';
      const v2 = await rest('confluence', 'POST', route`/wiki/api/v2/spaces`, { name, key });
      // v1 fallback for sites where v2 space create is refused (it needs role-based access control).
      return v2.ok ? v2 : rest('confluence', 'POST', route`/wiki/rest/api/space`, { key, name });
    }, taken);
    if (row.state === 'ok') await kv.set(LOG_SPACE, st.keys.space);
    return row;
  },

  // Optional: a "Public records request" type, so the sample does not read "Fix an account problem".
  // Create request type is experimental (hence the opt-in header) and documented as needing
  // read:requesttype:jira-service-management and write:requesttype:jira-service-management, which
  // the manifest does not ask for (Nov 2026 build notes). Until it does, expect this row to come back amber.
  async reqtype(st) {
    const desks = await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk`);
    const desk = (desks.json?.values || []).find(d => d.projectKey === st.keys.jsm);
    if (!desk) return warn('No service project yet.');
    return requestTypeRow({
      types: async () => (await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk/${desk.id}/requesttype?limit=100`)).json?.values || [],
      create: body => rest('jira', 'POST', route`/rest/servicedeskapi/servicedesk/${desk.id}/requesttype`, body, { 'X-ExperimentalApi': 'opt-in' }),
    }, !!st.created.jsm);
  },

  // Optional: a "Done" resolution on a site with none, so Jira's own Resolve can be pressed. POST
  // /rest/api/3/resolution needs manage:jira-configuration and Administer Jira (api-group-issue-resolutions).
  async resolution() {
    return resolutionRow({
      list: async () => {
        const r = await rest('jira', 'GET', route`/rest/api/3/resolution/search?maxResults=50`);
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json?.values || [];
      },
      create: body => rest('jira', 'POST', route`/rest/api/3/resolution`, body),
    });
  },

  // Every workflow a sample request can land on (ruleIssueTypes in plan.js), each attached once. A workflow that
  // already has the rule (by this step or by hand) is left alone.
  async rule(st) {
    const desks = await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk`);
    const desk = (desks.json?.values || []).find(d => d.projectKey === st.keys.jsm);
    if (!desk) return warn(`No service project yet.`);
    const types = (await rest('jira', 'GET', route`/rest/servicedeskapi/servicedesk/${desk.id}/requesttype?limit=100`)).json?.values || [];
    const picked = pickRequestType(types);
    if (!picked) return warn(`The service project has no request type.`);
    const samples = (await sampleIssueTypes()).filter(t => String(t.projectId) === String(desk.projectId));
    const reads = await Promise.all(ruleIssueTypes(types, samples).map(async issueTypeId => ({ issueTypeId, read: await workflowFor(desk.projectId, issueTypeId) })));
    const byName = new Map();
    for (const { issueTypeId, read } of reads) {
      const name = read.json?.workflows?.[0]?.name;
      if (name && !byName.has(name)) byName.set(name, { name, read: read.json, issueTypeId });
    }
    const workflows = [...byName.values()];
    // Only a project this setup created: never edit a workflow the admin already had.
    if (st.created.jsm) {
      const cfg = await ruleConfig();
      // One at a time: each is a read-validate-write on the workflow. A timeout leaves the rest for the next press.
      for (const w of workflows.filter(w => !ruleAttached(cfg, w.name))) w.error = await attachTo(desk.projectId, w);
    }
    const cfg = await ruleConfig();
    return ruleRow(workflows.map(w => ({ ...w, attached: ruleAttached(cfg, w.name) })), { created: !!st.created.jsm, typeName: picked.name, samples: samples.length });
  },
};

const workflowFor = (projectId, issueTypeId) => rest('jira', 'POST', route`/rest/api/3/workflows`, { projectAndIssueTypes: [{ projectId, issueTypeId }] });
const ruleConfig = async () => (await rest('jira', 'GET', route`/rest/api/3/workflow/rule/config?types=validator&maxResults=50`)).json;
const issueType = async key => {
  const r = await rest('jira', 'GET', route`/rest/api/3/issue/${key}?fields=issuetype,project`);
  return r.ok ? { key, issueTypeId: r.json.fields.issuetype.id, projectId: r.json.fields.project.id } : null;
};
// The seeder's sample requests (the first and every "Seed another"), with the issue type each was filed on.
const sampleIssueTypes = async () => {
  const s = await seedState();
  const keys = [s?.sampleRequestKey, ...(s?.moreSamples || [])].filter(Boolean);
  return (await Promise.all(keys.map(issueType))).filter(Boolean);
};

// Adds the rule to one workflow. Returns why not, or null.
async function attachTo(projectId, w) {
  const caps = await rest('jira', 'GET', route`/rest/api/3/workflows/capabilities?projectId=${projectId}&issueTypeId=${w.issueTypeId}`);
  const forgeRule = (caps.json?.forgeRules || []).find(r => r.id?.endsWith(`/static/${RULE_MODULE}`));
  if (!forgeRule) return `Jira does not offer the rule for this workflow (${caps.status}).`;
  const plan = attachRule(w.read, forgeRule, crypto.randomUUID());
  if (plan.error) return plan.error;
  const val = await rest('jira', 'POST', route`/rest/api/3/workflows/update/validation`, { payload: plan.payload, validationOptions: { levels: ['ERROR'] } });
  if (!val.ok || val.json?.errors?.length) return `Jira refused the change (${val.status} ${JSON.stringify(val.json?.errors || val.json).slice(0, 200)}).`;
  const upd = await rest('jira', 'POST', route`/rest/api/3/workflows/update`, plan.payload);
  return upd.ok ? null : `The workflow update failed (${upd.status}).`;
}

// Read-only, for the setup page's tracker: does Jira's Resolve on this request run the rule? Null when unreadable.
export async function ruleCovers(key) {
  const t = await issueType(key);
  const name = t && (await workflowFor(t.projectId, t.issueTypeId)).json?.workflows?.[0]?.name;
  return name ? { workflow: name, covered: ruleAttached(await ruleConfig(), name) } : null;
}

async function project(st, ctx, slot) {
  const p = PROJECTS[slot];
  const all = await rest('jira', 'GET', route`/rest/api/3/project`);
  const taken = (Array.isArray(all.json) ? all.json : []).map(x => x.key);
  return ensure(st, slot, p.base, findProject, key => createWithTemplates(p.templates, projectTemplateKey => rest('jira', 'POST', route`/rest/api/3/project`, {
    key, name: `${p.name} ${key}`, projectTypeKey: p.projectTypeKey, projectTemplateKey, leadAccountId: ctx.accountId,
  })), taken);
}

export async function provisionStep(step, ctx) {
  const st = await setupState();
  let row;
  try { row = await STEPS[step](st, ctx); } catch (e) { row = fail(e.message); }
  st.rows[step] = row;
  await kv.set(KEY, st);
  return { row, keys: st.keys };
}

// The admin picks an existing container instead (the fallback when a create fails).
export async function pickContainer(slot, key) {
  const st = await setupState();
  // LOG_SPACE is written straight into the production log's settings, so a key that is not a space key is refused here.
  if (slot === 'space' && !validSpaceKey(key)) return { ...st, error: 'A Confluence space key is letters and digits, starting with a letter. Pick a space from the list.' };
  st.keys[slot] = key; st.created[slot] = false;
  st.rows[slot] = ok(`Using ${CONTAINER[slot]} ${key}.`);
  if (slot === 'space') await kv.set(LOG_SPACE, key);
  await kv.set(KEY, st);
  return st;
}
