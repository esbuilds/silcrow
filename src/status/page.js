// What the status link answers. Pure. The web trigger is static (manifest.yml, responsive-status): its pages
// are fixed in the manifest, and the function only picks one by outputKey. Nothing from the ledger can reach
// the requester's browser except which of these five keys was picked.
import { requesterView } from '../ledger/requester.js';
import { tokenShapeOk } from './token.js';

export const OUTPUT_KEYS = ['in-progress', 'delay-notice', 'answered', 'overdue', 'not-valid'];

// view: what requesterView returns. Received with no search logged yet still reads as in progress.
export function outputKeyFor(view) {
  const s = view?.status?.state;
  if (s === 'answered' || s === 'overdue') return s;
  if (s === 'in-progress') return view.notice ? 'delay-notice' : 'in-progress';
  if (s === 'not-started') return 'in-progress';
  return 'not-valid';
}

// The whole answer for one request of the status page. The lookups are passed in so the rules can be tested
// without Forge. Every output is a 200 (manifest), so the status code can't be used to probe tokens, and an
// unknown token gets the same page as a malformed one. A malformed token never reaches the lookup.
export async function serveStatus(token, { issueFor, ledgerFor, now }) {
  const issueKey = tokenShapeOk(token) ? await issueFor(token) : null;
  const ledger = issueKey ? await ledgerFor(issueKey) : null;
  const view = ledger ? requesterView({ ok: true, json: { issueKey } }, ledger, true, now) : {};
  return { outputKey: outputKeyFor(view) };
}
