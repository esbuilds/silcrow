// The web trigger function (manifest: status-web). Anonymous callers reach it, so it reads only KV: no asUser
// and no Jira call. The token comes in the query string; everything else is decided by serveStatus.
import { kv } from '../forge.js';
import { statusKey } from './token.js';
import { serveStatus } from './page.js';

const firstParam = v => (Array.isArray(v) ? v[0] : v);

export async function handler(request) {
  const token = firstParam(request?.queryParameters?.token);
  return serveStatus(token, {
    issueFor: t => kv.get(statusKey(t)),
    ledgerFor: issueKey => kv.get(`ledger:${issueKey}`), // same key as src/index.js
    now: new Date().toISOString(),
  });
}
