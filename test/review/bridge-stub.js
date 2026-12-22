// Stands in for @forge/bridge in the harness build only (test/review/run.mjs). Query string: n, decided, theme.
// window.__stub.mode = 'refuse' makes every write answer like guardWrite does for an account without Resolve issues.
import { makeView, withSnapshot } from './fixture.js';
import { REFUSED_LINE } from '../../src/authz.js';

const q = new URLSearchParams(location.search);
let current = makeView(Number(q.get('n') || 14), { decided: Number(q.get('decided') || 0) });
const stub = (window.__stub = { mode: 'ok', calls: [], emitted: [] });
// Another clerk saves a decision on record n (1-based) behind this panel's back.
stub.otherClerk = n => {
  const v = JSON.parse(JSON.stringify(current));
  v.ledger.records[v.order[n - 1]].relevance = { responsive: false, reason: 'Decided in another tab.' };
  current = withSnapshot(v, current.snapshot.rev + 1);
};
// state: one of the ten screens the axe matrix covers (test/review/axe.mjs).
const state = q.get('state');
const line = l => { current = { ...current, snapshot: { ...current.snapshot, next: { ...current.snapshot.next, line: l } } }; };
if (state === 'new-scope') current = { issueKey: 'FX-100', ledger: null };
if (state === 'graph-failure') line('Review failed searches');
if (['proposed-draft', 'manual-withholding', 'redaction'].includes(state)) {
  const first = current.order[0];
  current.ledger.records[first].relevance = { responsive: true, reason: 'The request names this study.' };
}
if (['open-lead', 'attestation', 'sent'].includes(state)) current = makeView(Number(q.get('n') || 14), { decided: 99 });
if (state === 'open-lead') line('1 lead still needs an outcome');
if (state === 'attestation') line('Confirm the search declaration');
if (state === 'sent') { current.ledger.responded = { at: '2026-10-10T16:00:00Z' }; line('Sent'); }

export async function invoke(name, payload = {}) {
  stub.calls.push([name, payload]);
  if (name === 'getLedger') return state === 'searching' ? new Promise(() => {}) : JSON.parse(JSON.stringify(current));
  if (name !== 'decide') return { error: 'Not in the harness: ' + name };
  if (stub.mode === 'refuse') return { error: REFUSED_LINE };
  if (payload.rev !== undefined && payload.rev !== current.snapshot.rev) return { ...current, error: 'This request changed since you opened it. Reload it, then decide again.' };
  const v = JSON.parse(JSON.stringify(current));
  const rec = v.ledger.records[payload.pageAri];
  // The server's own rules in miniature (src/ledger/state.js): the harness must refuse what the server refuses.
  if (payload.relevance) {
    if (!payload.relevance.reason?.trim()) return { ...current, error: 'A relevance decision needs a reason.' };
    rec.relevance = { responsive: !!payload.relevance.responsive, reason: payload.relevance.reason.trim() };
    if (!rec.relevance.responsive) rec.disclosure = null;
  } else if (payload.disclosure === null) rec.disclosure = null;
  else {
    const d = payload.disclosure;
    if (!rec.relevance?.responsive) return { ...current, error: 'Only a record marked responsive can be released or withheld.' };
    if ((!d.release || d.redactions?.length) && (!d.exemptionId || !d.explanation?.trim())) return { ...current, error: 'Withholding needs an exemption and a brief explanation.' };
    rec.disclosure = d.release && !d.redactions?.length ? { release: true } : { ...d, explanation: d.explanation.trim() };
  }
  current = withSnapshot(v, current.snapshot.rev + 1);
  return JSON.parse(JSON.stringify(current));
}

export const view = {
  theme: { enable: async () => { document.documentElement.dataset.colorMode = q.get('theme') || 'light'; } },
  getContext: async () => ({ extension: { issue: { key: 'FX-100' } } }),
};
export const events = {
  emit: async (name, p) => { stub.emitted.push([name, p]); if (parent !== window) parent.postMessage({ silcrow: name, p }, '*'); },
  on: async () => ({ unsubscribe() {} }),
};
