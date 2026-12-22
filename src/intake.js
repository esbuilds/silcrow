// The portal request form's clock (manifest: intake-resolver). Anonymous visitors, customers and
// unlicensed users can run it, so it has exactly one definition, reads no request data, and returns
// only dates. It shows only on the service project the setup page built or picked, so a real help desk
// on the same site never sees records-law deadline text. The clock is the site's jurisdiction (setup page).
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { intakeDue } from './ledger/requester.js';
import { jurisdiction, DEFAULT_JURISDICTION } from './clock/engine.js';
import { SITE_JURISDICTION_KEY } from './clock/law.js';

const resolver = new Resolver();

resolver.define('intakeClock', async ({ context }) => {
  const deskId = Number(context?.extension?.portal?.id);
  const seed = await kvs.get('seed:state'); // same key as src/seed/seeder.js
  const want = seed?.target?.jsmProjectKey;
  if (!deskId || !want) return { show: false };
  // As the app: the visitor may be anonymous, and this reads only the desk's project key.
  const res = await api.asApp().requestJira(route`/rest/servicedeskapi/servicedesk/${deskId}`, { headers: { Accept: 'application/json' } });
  const desk = res.ok ? await res.json() : null;
  if (desk?.projectKey !== want) return { show: false };
  const j = jurisdiction((await kvs.get(SITE_JURISDICTION_KEY)) || DEFAULT_JURISDICTION);
  return { show: true, jurisdiction: j.id, ...intakeDue(new Date().toISOString(), j) };
});

export const handler = resolver.getDefinitions();
