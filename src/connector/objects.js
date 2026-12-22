// Maps one closed records request to the Teamwork Graph atlassian:document shape (plain object, no SDK import).
import { FIXTURE_SOURCE, MAIL_THREADS } from './fixtures.js';

const MAX_PER_CALL = 100;
const MAX_PROPERTIES = 5;

// Raised when what the connector sends for an existing object changes (2: createdBy, 3: owners), so the graph takes the update.
const DATA_VERSION = 3;

// users: demo custodian name to site account id, from the setup page's seed. A record whose custodian has an
// account gets createdBy, which the graph turns into atlassian_user_created_documents from that person.
export function toDocumentObject(record, index = 0, users = {}) {
  const accountId = record.custodian && users[record.custodian];
  return {
    schemaVersion: '1.0',
    id: `${FIXTURE_SOURCE}:${record.id}`,
    updateSequenceNumber: DATA_VERSION * 1000 + index + 1,
    ...(accountId ? { createdBy: { accountId, externalId: `ashford:${record.custodian}` }, owners: [{ accountId, externalId: `ashford:${record.custodian}` }] } : {}),
    displayName: record.title,
    url: `https://legacy-archive.example.com/${record.custodian ? 'records' : 'requests'}/${encodeURIComponent(record.id)}`,
    createdAt: record.received,
    lastUpdatedAt: record.closed,
    // Workspace-wide on purpose for fictional data only. Real archive records need agency-level access control.
    permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
    'atlassian:document': {
      type: { category: 'DOCUMENT', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text: record.text },
    },
  };
}

// setObjects takes at most 100 objects per call and at most 5 property tags.
export function buildSetObjectsRequests(records, connectionId, users = {}) {
  const objects = records.map((r, i) => toDocumentObject(r, i, users));
  const requests = [];
  for (let start = 0; start < objects.length; start += MAX_PER_CALL) {
    requests.push({
      objects: objects.slice(start, start + MAX_PER_CALL),
      properties: { source: FIXTURE_SOURCE, batch: String(requests.length + 1) },
      connectionId,
    });
  }
  return requests;
}

// Mail (card S1): every thread as one atlassian:conversation and its atlassian:message objects (shapes from the
// connector reference, Message and Conversation, and @forge/teamwork-graph 5.4 types). Two setObjects calls,
// conversations first, so each message's containerKey names an object the graph already has. A message takes
// description, never displayName. keys: corpus work item ref to this site's issue key (seed:state map.items); a
// thread whose work item wasn't seeded here is left out, because the association is the only thing that ties it
// to a custodian's work item. createdBy and members only when the custodian has an account on this site.
// The graph keeps an object's first copy until a later one carries a higher sequence number, so MAIL_USN rises every
// time the fixture text or dates change: 3001 to 3003 (kill test), 5001 to 5006 (first S1 load, Dec 4), 7001 up (now).
const MAIL_USN = 7000;
export function buildMailRequests(connectionId, users = {}, keys = {}, threads = MAIL_THREADS) {
  const permissions = [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }];
  const conversations = [], messages = [];
  for (const t of threads.filter(t => keys[t.workItem])) {
    const accountId = users[t.custodian];
    const who = accountId ? { accountId, externalId: `ashford:${t.custodian}` } : null;
    const first = t.messages[0].at, last = t.messages.at(-1).at;
    const associations = { lastUpdatedAt: last, set: [{ associationType: 'issueIdOrKeys', values: [keys[t.workItem]] }] };
    const base = { schemaVersion: '2.0', permissions, associations, ...(who ? { createdBy: who } : {}) };
    const conversation = {
      ...base, id: `${FIXTURE_SOURCE}:${t.id}`, updateSequenceNumber: MAIL_USN + conversations.length + 1,
      displayName: `Fictional mail: ${t.title}`, description: `Fictional mail: ${t.title}`,
      url: `https://legacy-archive.example.com/mail/${encodeURIComponent(t.id)}`, createdAt: first, lastUpdatedAt: last,
      'atlassian:conversation': { type: 'group_direct_message', membershipType: 'private', workspace: 'Ashford mail archive (fictional)', topic: t.title, members: who ? [who] : [], lastActive: last },
    };
    conversations.push(conversation);
    for (const m of t.messages) messages.push({
      ...base, id: `${FIXTURE_SOURCE}:${m.id}`, updateSequenceNumber: MAIL_USN + messages.length + 1,
      description: m.text, url: `https://legacy-archive.example.com/mail/${encodeURIComponent(t.id)}/${encodeURIComponent(m.id)}`,
      createdAt: m.at, lastUpdatedAt: m.at,
      containerKey: { type: 'atlassian:conversation', value: { entityId: conversation.id } },
      'atlassian:message': { lastActive: m.at },
    });
  }
  if (!conversations.length) return [];
  return [
    { objects: conversations, properties: { source: FIXTURE_SOURCE, batch: 'mail-conversations' }, connectionId },
    { objects: messages, properties: { source: FIXTURE_SOURCE, batch: 'mail-messages' }, connectionId },
  ];
}

// setObjects answers per object (BulkObjectResponse in @forge/teamwork-graph): results.accepted and results.rejected,
// each rejected one with its key and validation errors. Counts only, plus the ids and error keys of rejected
// objects, so the log line is never cut off.
export function setObjectsCounts(r) {
  const rejected = (r?.results?.rejected || []).map(x => ({ id: Object.values(x?.key?.entityId || {})[0] ?? null, errors: (x?.errors || []).map(e => e?.key || e?.message || String(e)).slice(0, 3) }));
  return { success: r?.success !== false, accepted: r?.results?.accepted?.length ?? 0, rejected: rejected.length, ...(rejected.length ? { rejectedIds: rejected.slice(0, 10) } : {}) };
}

// Answered before (card S1): a note that a response was sent, written back into the graph as a message tied to the
// work items on the paths of the records the letter names, so the next search on any of those work items walks to
// it. One conversation per request, holding one message. The graph copy is visible to the whole workspace, so it
// carries only what Answered before reads: the subject (letterSubject, request key and send date) and the work item
// keys in the association. Never the letter's text: withheld titles, explanations, the delay reason and custodian
// reports stay in the reply on the request (review B1, Dec 4). Real data, so no "fictional" label.
// url: the response's search record page (responded.logPageUrl), which Confluence permissions guard; the connector
// reference makes url required on every object, and a letter without one is refused (the development site, Dec 4).
// Sequence number: send time in seconds, times 10, plus LETTER_SHAPE. Shape 0 (seconds alone) carried the full
// letter on the development site; the higher number makes a rewrite replace it.
export const LETTER_SHAPE = 1;
export function buildLetterRequests(connectionId, { requestKey, sentAt, subject, workItemKeys, url }) {
  const keys = [...new Set(workItemKeys)].slice(0, 100);
  if (!keys.length || typeof url !== 'string' || !/^https:\/\/\S+$/.test(url)) return [];
  const usn = Math.floor(Date.parse(sentAt) / 1000) * 10 + LETTER_SHAPE;
  const permissions = [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }];
  const associations = { lastUpdatedAt: sentAt, set: [{ associationType: 'issueIdOrKeys', values: keys }] };
  const base = { schemaVersion: '2.0', permissions, associations, url, createdAt: sentAt, lastUpdatedAt: sentAt, updateSequenceNumber: usn };
  const id = `responsive-letter:${requestKey}`;
  const conversation = {
    ...base, id, displayName: subject, description: subject,
    'atlassian:conversation': { type: 'group_direct_message', membershipType: 'private', workspace: 'Silcrow response letters', topic: subject, members: [], lastActive: sentAt },
  };
  const message = {
    ...base, id: `${id}:letter`, description: subject,
    containerKey: { type: 'atlassian:conversation', value: { entityId: id } },
    'atlassian:message': { lastActive: sentAt },
  };
  return [
    { objects: [conversation], properties: { source: 'responsive-letters', batch: 'letter-conversation' }, connectionId },
    { objects: [message], properties: { source: 'responsive-letters', batch: 'letter-message' }, connectionId },
  ];
}

export const LIMITS = { MAX_PER_CALL, MAX_PROPERTIES };
