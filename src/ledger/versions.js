// "Edited after receipt": which version of a Confluence page was current when the request was received,
// and whether the page changed after that. Facts only. Edits after receipt are often routine, so nothing
// here warns or judges; the clerk picks the version to release.
import { localDate } from './copy.js';

// versions: [{ number, createdAt }] as Confluence lists them (GET /wiki/api/v2/pages/{id}/versions), any order.
// received: the ledger's received date (YYYY-MM-DD). receivedAt: the request's own timestamp (the Jira created
// time) when it falls on that date; otherwise null, and the whole received day counts as before receipt.
// The after-hours flag only moves the KRS 61.880(1) clock (src/clock/kentucky.js). An edit made after an
// after-hours request arrived was still made after the agency had it, so it doesn't move this cutoff.
// Returns null when the list can't answer (empty, or truncated before receipt).
export function versionAtReceipt(versions, { received, receivedAt = null }) {
  const list = (versions || []).filter(v => Number.isInteger(v?.number) && v.createdAt).sort((a, b) => a.number - b.number);
  if (!list.length) return null;
  const at = receivedAt ? Date.parse(receivedAt) : null;
  const before = v => (at != null ? Date.parse(v.createdAt) <= at : localDate(v.createdAt) <= received);
  const pick = v => ({ number: v.number, createdAt: v.createdAt });
  const latest = pick(list.at(-1));
  const kept = list.filter(before);
  // Kept simple: the app reads the newest 250 versions. With none before receipt and no version 1 in view, the
  // list was cut short and can't say what was current then. Page through the Link header if that ever shows up.
  if (!kept.length) return list[0].number === 1 ? { status: 'new', atReceipt: null, latest, created: list[0].createdAt } : null;
  const atReceipt = pick(kept.at(-1));
  return { status: atReceipt.number === latest.number ? 'unchanged' : 'changed', atReceipt, latest };
}

// The clerk's choice for one changed page: { which: 'receipt', version } or { which: 'latest' }. A new top-level
// ledger field (versionChoice), outside ledgerHash, so ledgers already sent keep their hash. Frozen once Send starts.
export function setVersionChoice(ledger, facts, pageAri, which) {
  if (ledger.responded || ledger.sending) throw new Error('A response was already sent.');
  const rec = ledger.records?.[pageAri];
  if (!rec || rec.candidate.file) throw new Error(`Unknown page ${pageAri}`);
  const f = facts?.[pageAri];
  if (f?.status !== 'changed') throw new Error('This page has not changed since the request was received.');
  if (which !== 'receipt' && which !== 'latest') throw new Error('Pick the version current at receipt or the latest.');
  const choice = which === 'receipt' ? { which, version: f.atReceipt.number } : { which };
  return { ...ledger, versionChoice: { ...(ledger.versionChoice || {}), [pageAri]: choice } };
}

// Send delivers a record as it is at that moment, so it first checks that this is still what the clerk decided on.
// decidedAt: ledger.decidedAt for the record. seenAt: when the panel had last loaded as it was decided (noteSeen), which
// catches text that landed after the panel loaded and before the decision. changedAt: when the page version, or the work
// item's text, was written. Fails closed: a time that can't be read stops the send too. Null when it may go.
export function changedError(title, { decidedAt, seenAt, changedAt }) {
  const read = Math.min(Date.parse(decidedAt ?? ''), Date.parse(seenAt ?? decidedAt ?? '')), changed = Date.parse(changedAt ?? '');
  if (Number.isNaN(read) || Number.isNaN(changed)) return `Silcrow couldn't tell whether ${title} changed after it was decided, so nothing was sent. Reload the request, read the record and decide it again, then send.`;
  return changed >= read
    ? `${title} is no longer the version you decided on. Reload the request, read the record and decide it again, then send. Nothing was sent.` : null;
}

// Notes, for each decision made since the last save, when the panel had last loaded (pageVersions stores that time). A
// reload later doesn't move it; deciding again does. Top level (seen), outside ledgerHash, like decidedAt.
export function noteSeen(ledger, loadedAt) {
  const made = Object.entries(ledger.decidedAt || {}).filter(([ari, of]) => ledger.seen?.[ari]?.of !== of);
  return made.length ? { ...ledger, seen: { ...ledger.seen, ...Object.fromEntries(made.map(([ari, of]) => [ari, { of, at: loadedAt || null }])) } } : ledger;
}

// The version number to upload for a page, or null for whatever is current at send (the default).
export const chosenVersion = (ledger, pageAri) => {
  const c = ledger.versionChoice?.[pageAri];
  return c?.which === 'receipt' ? c.version : null;
};
