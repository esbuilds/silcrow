// Forge function handler named in manifest.yml (connector-change). Not imported by tests.
import { graph } from '@forge/teamwork-graph';
import { handleConnectionChange, nextConnections, connectionStatus, CONNECTIONS_KEY, STATUS_KEY } from './handler.js';
import { CLOSED_REQUESTS, CUSTODIAN_RECORDS } from './fixtures.js';
import { kv } from '../forge.js';

// The event carries a context token, so only the action and connection are logged.
export const onConnectionChange = async (event) => {
  console.log('connector-event', JSON.stringify({ action: event?.action, connectionId: event?.connectionId }));
  // The setup page's seed maps demo custodians to people on this site (src/seed/seeder.js) and keeps the keys of the
  // work items it made. Without a seed, the records go in without createdBy and no mail goes in.
  let users = {}, keys = {};
  try {
    const st = await kv.get('seed:state');
    users = st?.users || {};
    keys = Object.fromEntries(Object.entries(st?.map?.items || {}).map(([ref, i]) => [ref, i?.key]).filter(([, k]) => k));
  } catch (e) { console.log('connector-seed-error', e.message); }
  try { await kv.set(CONNECTIONS_KEY, nextConnections(await kv.get(CONNECTIONS_KEY), event)); } catch (e) { console.log('connector-kv-error', e.message); }
  // The setup page's Mail archive row reads this (card T5). Read back and logged, so forge logs show the write landed.
  const at = new Date().toISOString();
  const keep = async status => {
    try { await kv.set(STATUS_KEY, status); console.log('connector-status', JSON.stringify(await kv.get(STATUS_KEY))); } catch (e) { console.log('connector-kv-error', e.message); }
  };
  let out;
  try { out = await handleConnectionChange(event, graph, [...CLOSED_REQUESTS, ...CUSTODIAN_RECORDS], users, keys); } catch (e) {
    await keep(connectionStatus(event, null, at, e.message));
    throw e;
  }
  console.log('connector-result', JSON.stringify(out));
  await keep(connectionStatus(event, out, at));
  return out;
};
