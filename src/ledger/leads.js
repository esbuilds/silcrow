// The search lead ledger. Valencia-Lucena v. U.S. Coast Guard, 180 F.3d 321, 325 (D.C. Cir. 1999): the court has
// "required agencies to make more than perfunctory searches and, indeed, to follow through on obvious leads to
// discover requested documents" (lanes/declare/CITATIONS.md). A lead is something the Teamwork Graph surfaced that the
// scope doesn't cover: a person connected to the records the keyword search found, the assignee or reporter of a work
// item listed as a record, or a space holding linked pages the clerk couldn't open. Projects are not leads of their own: the graph search walks a custodian's work items in every
// project, so a project the search missed reaches the panel only through a person who is already a lead. Each one
// needs the clerk's disposition before the response can go out or the request can resolve (leadReasons, joined to
// canRespond at each call site). Pure: no Forge.
//
// Dispositions live on the ledger's top level (leadDispositions, by lead id), like decidedBy, so ledgerHash never reads
// them and HASH-SPEC doesn't change. The search declaration prints every lead and its disposition. No agent action
// sets one: agents may list leads (list-unresolved-leads), never dispose of them.
import { sealedError } from './state.js';

export const DISPOSITIONS = { searched: 'Searched', 'out-of-scope': 'Out of scope', inaccessible: 'Inaccessible', unavailable: 'Unavailable' };
export const DISPOSITION_HELP = {
  searched: 'searched another way (say how)',
  'out-of-scope': 'outside what the request asks for (a reason is required)',
  inaccessible: 'the agency can\'t reach it (restricted, deleted, or held elsewhere)',
  unavailable: 'the person or place is gone (left the agency, archived)',
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// blindSpot: [{ spaceKey, count }] for the ledger's last run, or null (index.js reads it from blindKey and checks runAt).
export function leadsOf(ledger, blindSpot = null) {
  const inScope = new Set((ledger?.scope?.custodians || []).map(c => c.accountId));
  // Two ways the graph names a person: through the keyword hits (ledger.suggestions), and as the assignee or reporter
  // of a work item the search listed as a record (candidate.workItem.people). One lead per person, both reasons kept.
  const byId = new Map();
  const add = (accountId, name, why) => {
    if (!accountId || inScope.has(accountId)) return;
    const l = byId.get(accountId) || { id: `person:${accountId}`, kind: 'person', label: name || 'A person', why: [] };
    l.why.push(why);
    byId.set(accountId, l);
  };
  for (const p of (ledger?.suggestions?.people || []).filter(Boolean)) // a null entry is skipped, so the gate refuses rather than throws
    add(p?.accountId, p?.name, `connected to ${plural(p.hits, 'keyword hit', 'keyword hits')} through ${(p.workItems || []).map(w => w.key).join(', ')}`);
  for (const r of Object.values(ledger?.records || {})) for (const p of (r.candidate?.workItem?.people || []).filter(Boolean))
    add(p?.accountId, p?.name, `${p.role} of ${r.candidate.workItem.key}, a work item among the records`);
  const d = ledger?.leadDispositions || {};
  return [
    ...[...byId.values()].map(({ why, ...l }) => ({ ...l, via: [...new Set(why)].join('; ') })),
    ...(blindSpot || []).filter(s => s?.spaceKey).map(s => ({ id: `space:${s.spaceKey}`, kind: 'space', label: `Space ${s.spaceKey}`,
      via: `${plural(s.count, 'linked page', 'linked pages')} the clerk can't open (restricted or deleted)` })),
  ].map(l => ({ ...l, disposition: d[l.id] || null }));
}

export const openLeads = (ledger, blindSpot = null) => leadsOf(ledger, blindSpot).filter(l => !l.disposition);

// The gate's line, or none. Read with canRespond's reasons by the panel footer, the send and the resolve validator.
export function leadReasons(ledger, blindSpot = null) {
  const open = openLeads(ledger, blindSpot);
  if (!open.length) return [];
  const names = open.slice(0, 3).map(l => l.label).join(', ') + (open.length > 3 ? ` and ${open.length - 3} more` : '');
  return [`${plural(open.length, 'lead', 'leads')} from the graph ${open.length === 1 ? 'has' : 'have'} no disposition (${names}): mark ${open.length === 1 ? 'it' : 'each'} searched, out of scope, inaccessible or unavailable.`];
}

// The clerk's disposition for one lead. note is required for out of scope; optional otherwise. Sealed after a send.
export function setDisposition(ledger, id, kind, note, accountId, at = new Date().toISOString()) {
  const sealed = sealedError(ledger);
  if (sealed) throw new Error(sealed);
  if (!DISPOSITIONS[kind]) throw new Error('Pick searched, out of scope, inaccessible or unavailable.');
  const text = String(note || '').trim();
  if (kind === 'out-of-scope' && !text) throw new Error('Out of scope needs a reason.');
  if (text.length > 500) throw new Error('Keep the note under 500 characters.');
  if (!/^(person|space):\S+$/.test(String(id || ''))) throw new Error('Unknown lead.');
  return { ...ledger, leadDispositions: { ...(ledger.leadDispositions || {}), [id]: { kind, ...(text ? { note: text } : {}), ...(accountId ? { by: String(accountId) } : {}), at } } };
}

export function clearDisposition(ledger, id) {
  const sealed = sealedError(ledger);
  if (sealed) throw new Error(sealed);
  const { [id]: _, ...rest } = ledger.leadDispositions || {};
  return { ...ledger, leadDispositions: rest };
}

// "Mark the N open leads out of scope": one reason for every lead still open, as markRestNotResponsive does for records.
export function markOpenLeadsOutOfScope(ledger, blindSpot, reason, accountId, at = new Date().toISOString()) {
  const open = openLeads(ledger, blindSpot);
  if (!open.length) throw new Error('Every lead already has a disposition.');
  return open.reduce((l, lead) => setDisposition(l, lead.id, 'out-of-scope', reason, accountId, at), ledger);
}

// For get-request (src/rovo.js): every person who is a lead, recorded or not, with what the clerk recorded. Names and notes
// only, no account ids. list-unresolved-leads pages the open ones, spaces included.
export const personLeads = ledger => leadsOf(ledger).filter(l => l.kind === 'person')
  .map(l => ({ label: l.label, via: l.via, recorded: l.disposition ? dispositionLine(l.disposition) : null }));

export const dispositionLine = d => `${DISPOSITIONS[d.kind]}${d.note ? `: ${d.note}` : ''}`;
