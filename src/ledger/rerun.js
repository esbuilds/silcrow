// "Rerun the search" on a request whose response was sent: the same graph search again, with the scope and the
// persisted query keys sealed at send time, and what it reaches now that the response didn't include. Pure.
// Facts only: the app never says whether the original search was adequate. The clerk decides.
import { recordPathLines, rerunCountLine, rerunIntro, rerunFailedLine, rerunNoteDeniedLine, rerunUnreadLine, RERUN_NONE } from './copy.js';

const day = t => String(t || '').slice(0, 10);

// What respond stores beside the ledger at send time (top-level `sealedSearch`, outside ledgerHash): the scope,
// the custodian tasks the search left out, and the persisted query key behind each query the last search ran.
// A ledger sent before sealing existed gets the same thing derived from its last run and today's keys.
export function sealOf(ledger, keys, exclude = []) {
  const last = ledger.runs?.at(-1);
  const names = [...new Set((last?.queries || []).map(q => q.opName).filter(n => keys[n]))];
  return { at: last?.at || null, scope: ledger.scope, exclude, queryKeys: Object.fromEntries(names.map(n => [n, keys[n]])) };
}

// Queries whose persisted key is not the one sealed at send time: a rerun with them would not be the same search.
export const changedQueries = (sealed, keys) => Object.keys(sealed.queryKeys || {}).filter(n => keys[n] !== sealed.queryKeys[n]);

// Records the rerun reached that aren't in the sent ledger. Every record in a sent ledger has a decision on file
// (canRespond), so dropping the ledger's records also drops anything the clerk withheld on purpose. Split by the
// day the page last changed against the day the request was received.
export function rerunFindings(ledger, candidates) {
  const before = [], after = [];
  for (const c of candidates || []) {
    if (ledger.records?.[c.pageAri]) continue;
    const kept = { pageAri: c.pageAri, title: c.title, webUrl: c.webUrl, lastUpdatedAt: c.lastUpdatedAt, paths: c.paths };
    (day(c.lastUpdatedAt) < ledger.received ? before : after).push(kept);
  }
  const byTitle = (a, b) => a.title.localeCompare(b.title);
  return { before: before.sort(byTitle), after: after.sort(byTitle) };
}

// The internal note: what the panel shows, as plain lines for toAdf. Never public. r: from visibleRerun
// (./rerunaccess.js), so it names only pages the person posting it can open, and counts the others.
export function rerunNote(r) {
  const lines = [rerunIntro(r.at, r.sealedAt), ...(r.failed > 0 ? [rerunFailedLine(r.failed)] : [])];
  if (!r.before.length && !r.after.length && !r.denied && !r.unread) return [...lines, RERUN_NONE].join('\n');
  for (const [group, when] of [[r.before, 'before'], [r.after, 'after']]) {
    if (!group.length) continue;
    lines.push(rerunCountLine(group.length, when));
    for (const c of group) lines.push(`- ${c.title} (${c.webUrl}). ${recordPathLines(c).join(' ')}`);
  }
  if (r.denied) lines.push(rerunNoteDeniedLine(r.denied));
  if (r.unread) lines.push(rerunUnreadLine(r.unread));
  return [...lines, 'Nothing was sent to the requester.'].join('\n');
}
