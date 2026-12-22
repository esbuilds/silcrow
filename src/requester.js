// The customer portal panel's own function (manifest: requester-resolver). Customers can run it, so it
// has exactly one definition and never shares the clerk's resolver in src/index.js, where a customer
// could otherwise call decide or respond. It takes no input from the page: the request key comes from
// the platform context, Jira decides whether this person may see the request, and the answer is the
// five-field whitelist in src/ledger/requester.js.
import Resolver from '@forge/resolver';
import { route } from '@forge/api';
import { kv, rest, log } from './forge.js';
import { requesterView } from './ledger/requester.js';
import { jurisdiction, DEFAULT_JURISDICTION } from './clock/engine.js';
import { SITE_JURISDICTION_KEY } from './clock/law.js';

const resolver = new Resolver();

resolver.define('requesterView', async ({ context }) => {
  const key = context?.extension?.request?.key;
  if (!key) {
    // Field names only, for the kill test: which context field carries the request key here.
    log('requester-context', { extension: Object.keys(context?.extension || {}) });
    return {};
  }
  const request = await rest('jira', 'GET', route`/rest/servicedeskapi/request/${key}`);
  const issueKey = request.ok ? request.json?.issueKey : null;
  const [ledger, seed, site] = issueKey ? await Promise.all([kv.get(`ledger:${issueKey}`), kv.get('seed:state'), kv.get(SITE_JURISDICTION_KEY)]) : [null, null, null]; // same keys as src/index.js and src/seed/seeder.js
  return requesterView(request, ledger ?? null, issueKey?.split('-')[0] === seed?.target?.jsmProjectKey, new Date().toISOString(), jurisdiction(site || DEFAULT_JURISDICTION));
});

export const handler = resolver.getDefinitions();
