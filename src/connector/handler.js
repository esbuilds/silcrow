// Connection lifecycle logic for the connector. The graph client is passed in so tests run without the SDK.
import { CLOSED_REQUESTS, CUSTODIAN_RECORDS, FIXTURE_SOURCE, RETIRED_MESSAGES } from './fixtures.js';
import { buildSetObjectsRequests, buildMailRequests, setObjectsCounts } from './objects.js';

// Atlassian deletes the connector's data when a connection is removed, so DELETED does nothing here.
// keys: corpus work item ref to this site's issue key, from the setup page's seed; without it no mail goes in.
// Every setObjects call is logged as counts (setObjectsCounts), so a rejected object can't go unnoticed.
export async function handleConnectionChange(event, graph, records = [...CLOSED_REQUESTS, ...CUSTODIAN_RECORDS], users = {}, keys = {}) {
  const action = event?.action;
  if (action !== 'CREATED' && action !== 'UPDATED') {
    return { action, ingested: 0, calls: 0 };
  }
  // Map each custodian's external id to their Atlassian account first: createdBy names the custodian by
  // externalId, and the graph's created-documents link needs that person resolved to an Atlassian user.
  const mappings = [...new Set(records.map(r => r.custodian).filter(c => c && users[c]))]
    .map(c => ({ externalId: `ashford:${c}`, accountId: users[c], updateSequenceNumber: 2, updatedAt: Date.parse('2026-11-28T00:00:00Z') }));
  if (mappings.length && graph.mapUsers) {
    const m = await graph.mapUsers({ directMappings: mappings, connectionId: event.connectionId });
    if (m && m.success === false) throw new Error(`mapUsers failed: ${JSON.stringify(m.error ?? m.results)}`);
  }
  const requests = buildSetObjectsRequests(records, event.connectionId, users);
  const results = [];
  let ingested = 0;
  for (const request of requests) {
    const r = await graph.setObjects(request);
    if (r && r.success === false) throw new Error(`setObjects failed: ${JSON.stringify(r.error)}`);
    ingested += request.objects.length;
    results.push({ batch: request.properties.batch, sent: request.objects.length, ...setObjectsCounts(r) });
  }
  const linked = requests.flatMap(r => r.objects).filter(o => o.createdBy).length;
  // Mail after the documents, so a refusal here leaves the archive as it was.
  const mail = buildMailRequests(event.connectionId, users, keys);
  let mailed = 0;
  for (const request of mail) {
    const r = await graph.setObjects(request);
    results.push({ batch: request.properties.batch, sent: request.objects.length, ...setObjectsCounts(r) });
    if (r && r.success === false) throw new Error(`setObjects (mail) failed: ${JSON.stringify({ error: r.error, results })}`);
    mailed += request.objects.length;
  }
  // Messages earlier builds loaded and this one doesn't. A failed delete is logged, never fatal.
  let retired = 0;
  if (graph.deleteObjectsByExternalId && RETIRED_MESSAGES.length) {
    const d = await graph.deleteObjectsByExternalId({ objectType: 'atlassian:message', externalIds: RETIRED_MESSAGES.map(id => `${FIXTURE_SOURCE}:${id}`), connectionId: event.connectionId });
    retired = d?.success === false ? -1 : RETIRED_MESSAGES.length;
  }
  return { action, ingested, calls: requests.length + mail.length, linked, mapped: mappings.length, mailed, retired, results };
}

// The connections this site has made to the connector, kept in KV by entry.js so a search can say whether email was
// searched. CREATED and UPDATED add the id, DELETED removes it.
export const CONNECTIONS_KEY = 'connector:connections';
export function nextConnections(list, event) {
  const ids = (Array.isArray(list) ? list : []).filter(id => id !== event?.connectionId);
  return event?.action === 'DELETED' || !event?.connectionId ? ids : [...ids, event.connectionId];
}

// What the last connection event did, kept in KV by entry.js for the setup page's Mail archive row (card T5): the
// action, the time, and what the graph accepted of each kind. Counts only: no connection id, no object ids.
// out: handleConnectionChange's result, or null when it threw (error is then its message).
export const STATUS_KEY = 'connector:status';
export function connectionStatus(event, out, at, error = null) {
  const sum = test => (out?.results || []).filter(r => test(String(r.batch)))
    .reduce((n, r) => ({ sent: n.sent + (r.sent || 0), accepted: n.accepted + (r.accepted || 0) }), { sent: 0, accepted: 0 });
  return {
    action: event?.action ?? null, at,
    documents: sum(b => !b.startsWith('mail-')), conversations: sum(b => b === 'mail-conversations'), messages: sum(b => b === 'mail-messages'),
    rejected: (out?.results || []).reduce((n, r) => n + (r.rejected || 0), 0),
    ...(error ? { error: String(error).slice(0, 200) } : {}),
  };
}
