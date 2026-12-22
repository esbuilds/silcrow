// The split review's only way to the server: each operation is one existing resolver of the issue panel's module
// (src/index.js). No business logic lives here. The server still decides authority (src/authz.js on every write),
// stale writes (panel.json staleWrites) and every count.

/** @typedef {'loadReview'|'saveScope'|'runSearch'|'keywordSearch'|'decide'|'recordLead'|'clearLead'|'send'|'clearSending'|'verify'|'letterPreview'|'redactionPreview'} Op */

/** Operation -> existing resolver name. attest has no resolver: the tick rides on send as { attest }. */
export const OPS = Object.freeze({
  loadReview: 'getLedger',
  saveScope: 'saveScope',
  runSearch: 'search',
  keywordSearch: 'keywordSearch',
  decide: 'decide',
  recordLead: 'disposeLead',
  clearLead: 'clearLead',
  send: 'respond',
  clearSending: 'clearSending',
  verify: 'verifyRecord',
  letterPreview: 'letterPreview',
  redactionPreview: 'redactionPreview',
});

/** Reads may retry. Writes never auto-retry (panel.json staleWrites.retry). */
export const READS = new Set(['loadReview', 'verify', 'letterPreview', 'redactionPreview']);

/** Answers that are a panel view (getLedger's shape, or a write's). Others (verify, previews) return their own shapes. */
const VIEWS = new Set(['loadReview', 'saveScope', 'runSearch', 'keywordSearch', 'decide', 'recordLead', 'clearLead', 'send', 'clearSending']);

export class RequestMismatch extends Error {}

/**
 * @param {(name: string, payload?: object) => Promise<any>} invoke  @forge/bridge invoke, or a fake in tests
 * @param {{ issueKey: string, retries?: number }} opts  issueKey from view.getContext(), never from the server
 */
export function makeAdapter(invoke, { issueKey, retries = 2 }) {
  if (!issueKey) throw new Error('No request key in the Jira context.');
  const inFlight = new Map();
  let rev; // the last rev the server reported (snapshot.rev); sent on every write once CODE ships it

  const check = (op, r) => {
    if (!VIEWS.has(op) || !r || typeof r !== 'object') return r;
    // A view for another request never reaches the screen (Frame events are broadcast; invoke should never do this,
    // but the check is one line).
    if (r.issueKey && r.issueKey !== issueKey) throw new RequestMismatch(`Answer for ${r.issueKey} arrived in ${issueKey}.`);
    if (Number.isInteger(r.snapshot?.rev)) rev = r.snapshot.rev;
    return r;
  };

  /** @param {Op} op */
  return function call(op, payload = {}) {
    const name = OPS[op];
    if (!name) return Promise.reject(new Error(`Unknown operation ${op}.`));
    const read = READS.has(op);
    // A repeat while the same operation is in flight gets the same answer, never a second write.
    if (inFlight.has(op)) return inFlight.get(op);
    const body = read || rev === undefined ? payload : { ...payload, rev };
    const run = async () => {
      for (let i = 0; ; i++) {
        try { return check(op, await invoke(name, body)); }
        catch (e) { if (!read || i >= retries || e instanceof RequestMismatch) throw e; }
      }
    };
    const p = run().finally(() => inFlight.delete(op));
    inFlight.set(op, p);
    return p;
  };
}
