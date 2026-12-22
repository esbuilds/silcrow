// Review F18 (keyboard finding 1, eval/results/2026-12-15-keyboard.md): after a decision or other action, focus
// goes to the next thing to decide instead of the page body. UI Kit has no focus call, so the panel gives that one
// control a fresh key and autoFocus: a new key is a new host element, and autoFocus fires when it mounts.
// rows: [ari, record] in the order the panel shows them. from: the record just acted on; the search starts there
// (it may still need its Release or Withhold) and wraps. Then open leads, then the role field above Send. search: with
// no records yet (just after Start search record), the first search button that's on.
export function nextFocus(rows, { from = null, leads = [], attest = false, search = false } = {}) {
  if (!rows.length && search) return { at: 'search' };
  const start = Math.max(0, rows.findIndex(([ari]) => ari === from));
  for (const [ari, rec] of [...rows.slice(start), ...rows.slice(0, start)]) {
    if (!rec.relevance) return { ari, at: 'reason' };
    if (rec.relevance.responsive && !rec.disclosure) return { ari, at: 'disclosure' };
  }
  const lead = leads.find(l => !l.disposition);
  if (lead) return { lead: lead.id };
  return attest ? { at: 'attest' } : null;
}
