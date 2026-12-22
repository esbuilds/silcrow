// The panel's drafting loop rules. Pure, and free of node:crypto, so the frontend bundle can import it
// (src/drafts/store.js can't be).

// Calls in a row that drafted nothing before the loop stops. Each call that times out or meets a model error is still
// billed, and the search buttons wait while the loop runs, so it can't go on forever.
export const STALL_CALLS = 3;
export const STALLED = "Drafting stopped: the model didn't answer. Decide these records by hand, or press Draft again later.";
export const REFUSED = 'Drafting stopped: Forge LLMs refused the request, which can happen when a usage limit is reached. Decide these records by hand, or press Draft again later.';
// Atlassian's hourly quota (changelog CHANGE-3724, Dec 16): an app that isn't a paid Marketplace app gets $1.00 of usage
// an hour over all its environments and installations, then this code with a 429 until the next hour starts (UTC).
export const QUOTA_USED = "Drafting stopped: Silcrow has used up this hour's Forge LLMs allowance, which every site using the app shares. Any drafts already made are kept. Decide the rest by hand, or press Draft again at the top of the next hour.";
export const isQuota = msg => /FORGE_LLMS_USAGE_QUOTA_EXCEEDED/.test(String(msg || ''));
export const MODEL_FAILED = 'Drafting stopped: the model call failed. Decide these records by hand, or press Draft again later.';
export const DRAFT_AGAIN = 'Draft again';
// A model error that is Forge LLMs saying no (a usage limit, a rate limit, no entitlement), not a slow
// or broken answer. Seen on a fresh test site Dec 7: "Forbidden", fast, every call.
export const isRefusal = msg => /forbidden|\b40[13]\b|\b429\b|too many requests|quota|limit|refus|not allowed|not permitted|unauthori[sz]ed/i.test(String(msg || ''));
// The stopped line for the last model error the loop saw (null when the calls only timed out). The error's own text
// stays out of the line: it could repeat what the model was sent.
export const stalledLine = modelError => (!modelError ? STALLED : isQuota(modelError) ? QUOTA_USED : isRefusal(modelError) ? REFUSED : MODEL_FAILED);
// still: calls in a row whose drafted count didn't move. It starts from the drafted count the panel already shows, so
// STALL_CALLS answers with no progress stop the loop. With no count yet, the first answer counts as progress. The hourly
// quota stops it at once: every call is refused until the next hour.
export const stallStart = progress => ({ still: 0, last: progress?.drafted ?? -1 });
export function trackStall({ still, last }, progress, modelError) {
  const d = progress?.drafted ?? last;
  if (isQuota(modelError)) return { still: STALL_CALLS, last: d };
  return d === last ? { still: still + 1, last } : { still: 0, last: d };
}

// When the panel opens on a request with records the drafting loop hasn't reached (the panel was closed while it ran,
// or the search ran before drafts existed), drafting picks up again. Not once the response is sent or sending, and not
// on a site where drafts are unavailable.
export function resumeOnOpen(v) {
  const l = v?.ledger;
  if (!l || !Object.keys(l.records || {}).length || l.responded || l.sending || v.drafts?.unavailable) return false;
  const p = v.draftProgress;
  return !!p && p.drafted < p.total;
}
