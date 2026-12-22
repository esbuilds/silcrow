// Rovo agent actions. The agent can read a request, store a proposed scope for the clerk to confirm in
// the panel, draft decisions for the clerk to review, and explain stored records. It cannot set the scope, run a search, decide relevance or
// disclosure, accept a draft, send, or touch the clock. Everything runs as the user who asked.
import { route } from '@forge/api';
import { kv, rest } from './forge.js';
import { buildProposal, proposalBasis, explainRecord, adfText, requestBrief, isPerson, requestKeyOf, writeKeyOf, notAKey } from './ledger/agent.js';
import { personLeads } from './ledger/leads.js';
import { localDate } from './ledger/copy.js';
import { draftStep } from './drafts/run.js';
import { draftsKey } from './drafts/store.js';
import { isQuota, QUOTA_USED } from './drafts/loop.js';


// Every person on the site, a page at a time, so a site past 200 users still lists all of them (the agent's proposal
// matches names against this list). fetchPage(startAt) returns the users on that page; the walk stops at a short page.
export const PEOPLE_PAGE = 100, PEOPLE_CAP = 1000;
export async function allPeople(fetchPage) {
  const users = [];
  for (let startAt = 0; startAt < PEOPLE_CAP; startAt += PEOPLE_PAGE) {
    const page = await fetchPage(startAt);
    users.push(...page);
    if (page.length < PEOPLE_PAGE) break;
  }
  return users.filter(isPerson).map(u => ({ name: u.displayName, accountId: u.accountId }));
}

const people = () => allPeople(async startAt => {
  const r = await rest('jira', 'GET', route`/rest/api/3/users/search?startAt=${startAt}&maxResults=${PEOPLE_PAGE}`);
  return Array.isArray(r.json) ? r.json : [];
});

async function readIssue(key) {
  const r = await rest('jira', 'GET', route`/rest/api/3/issue/${key}?fields=summary,description,created`);
  return r.ok ? r.json.fields : null;
}

export async function getRequest(payload) {
  const { key, asked } = requestKeyOf(payload);
  if (!key) return asked ? notAKey(asked) : 'Open a request, or give its key (for example REC-2).';
  const f = await readIssue(key);
  if (!f) return `Could not read ${key}. It may not exist, or you may not have access.`;
  const ledger = await kv.get(`ledger:${key}`);
  return requestBrief({ key, summary: f.summary || '', description: adfText(f.description), received: localDate(f.created) },
    await people(), await kv.get(`proposal:${key}`), ledger, await kv.get(draftsKey(key)), personLeads(ledger));
}

export async function proposeScope(payload) {
  const { key, asked, elsewhere } = writeKeyOf(payload);
  if (!key) return `Proposal not saved: ${asked ? notAKey(asked) : 'give the request key.'}`;
  if (elsewhere) return elsewhere;
  if (!(await readIssue(key))) return `Proposal not saved: could not read ${key}.`;
  try {
    const ledger = await kv.get(`ledger:${key}`);
    const p = buildProposal(payload, await people(), ledger?.suggestions?.people || []);
    await kv.set(`proposal:${key}`, { ...p, at: new Date().toISOString() });
    const unknown = p.unknown.length ? ` Not found on this site, so left out: ${p.unknown.join(', ')}.` : '';
    const basis = proposalBasis(p);
    return `Proposal saved on ${key}. The clerk reviews it in the Silcrow panel; nothing has been searched or changed.${basis ? ` ${basis}` : ''}${unknown}`;
  } catch (e) { return `Proposal not saved: ${e.message}`; }
}

export async function explainRecordAction(payload) {
  const { key, asked } = requestKeyOf(payload);
  if (!key) return asked ? notAKey(asked) : 'Open a request you can see, or give its key.';
  if (!(await readIssue(key))) return `Could not read ${key}. It may not exist, or you may not have access.`;
  const ledger = await kv.get(`ledger:${key}`);
  if (!ledger) return 'No search has run on this request yet.';
  return explainRecord(ledger, payload.title);
}

// Drafts decisions for the records still undecided, the same step the panel's draft loop runs, until it is done or
// 20 s have passed. Drafts are stored apart from the ledger; the clerk agrees to each one in the panel.
export const DRAFT_BUDGET_MS = 20000;
const RESERVE_MS = 8000; // draftStep's default: no new record starts once budget - reserve has passed
// Forge passes the invocation context as a second argument, so the test hook is its own function.
export const draftDecisions = payload => draftWith(payload, { draftStep, now: Date.now });
export async function draftWith(payload, deps) {
  const { key, asked, elsewhere } = writeKeyOf(payload);
  if (!key) return asked ? notAKey(asked) : 'Open a request you can see, or give its key.';
  if (elsewhere) return elsewhere;
  if (!(await readIssue(key))) return `Could not read ${key}. It may not exist, or you may not have access.`;
  if (!(await kv.get(`ledger:${key}`))) return 'No search has run on this request yet. The clerk starts it in the Silcrow panel.';
  const t0 = deps.now();
  let r = { done: false, progress: { drafted: 0, total: 0 } };
  try {
    for (let last = -1; !r.done && !r.error && !isQuota(r.modelError);) {
      const left = DRAFT_BUDGET_MS - (deps.now() - t0);
      if (left <= RESERVE_MS || r.progress.drafted === last) break; // out of time, or a call that drafted nothing new
      last = r.progress.drafted;
      r = await deps.draftStep({ issueKey: key, budgetMs: left });
    }
  } catch (e) { r = { ...r, error: `Drafting stopped: ${e.message}` }; }
  const { drafted = 0, total = 0 } = r.progress || {};
  const drafts = await kv.get(draftsKey(key));
  const unavailable = drafts?.unavailable || r.unavailable;
  const note = unavailable ? ` ${unavailable}` : r.error ? ` ${r.error}` : r.done ? '' : isQuota(r.modelError) ? ` ${QUOTA_USED}` : ' Run this again to draft the rest.';
  return `Drafted ${drafted} of ${total} records. The clerk reviews them in the Silcrow panel; nothing is decided until the clerk agrees.${note}`;
}
