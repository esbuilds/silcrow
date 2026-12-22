// Whiteboards and databases the custodians created or contributed to (card #3: KRS 61.870(2), "regardless of
// physical form or characteristics"). Pure. The graph reaches them from a person only: content_entity_links_entity
// does not start from a whiteboard or a database, so they can't be found through work items the way pages are.
// Rows: { custodian, relation: 'created' | 'contributed', n } where n is the graph node (or a data: null wrapper).

export const FORM_QUERIES = {
  userCreatedWhiteboards: 'created', userContributedWhiteboards: 'contributed',
  userCreatedDatabases: 'created', userContributedDatabases: 'contributed',
};
const KIND = { ConfluenceWhiteboard: 'whiteboard', ConfluenceDatabase: 'database' };
const day = t => (t || '').slice(0, 10);

// One record per whiteboard or database (by ARI), with every custodian and relation that reached it, kept when
// lastUpdatedAt falls in the scope's dates, the same test pages get (./candidates.js). Neither type has a
// documented created date. A node the clerk can't read (data: null) has no type and is left out.
export function formRecords(rows, { from, to }) {
  const by = new Map();
  for (const { custodian, relation, n } of rows) {
    const kind = KIND[n?.__typename];
    if (!kind || typeof n.id !== 'string') continue;
    let r = by.get(n.id);
    if (!r) {
      r = { kind, ari: n.id, contentId: String(n.whiteboardId ?? n.databaseId ?? ''), title: typeof n.title === 'string' ? n.title.slice(0, 500) : null, lastUpdatedAt: typeof n.lastUpdatedAt === 'string' ? n.lastUpdatedAt : null, paths: [] };
      by.set(n.id, r);
    }
    if (!r.paths.some(p => p.custodian === custodian && p.relation === relation)) r.paths.push({ custodian, relation });
  }
  const all = [...by.values()];
  const records = all.filter(r => day(r.lastUpdatedAt) >= from && day(r.lastUpdatedAt) <= to);
  return { records, outOfWindow: all.length - records.length };
}

// The search's whiteboards and databases as records to decide, beside the pages (src/index.js, finishSearch).
// No pageId and no webUrl: nothing that reads or attaches a page body ever reaches them. The link comes from
// Confluence's REST API after the list renders (formLink below).
export const formCandidates = forms => (forms?.records || []).map(r => ({
  pageAri: r.ari, form: r.kind, contentId: r.contentId, title: r.title || `Untitled ${r.kind}`, webUrl: null,
  lastUpdatedAt: r.lastUpdatedAt, paths: r.paths.map(p => ({ ...p, via: 'form' })),
}));

// GET /wiki/api/v2/whiteboards/{id} or /databases/{id}, as the clerk: { title, _links: { base, webui } }.
// Returns { title, webUrl } or null. Only an https link on the answer's own base is kept.
export function formLink(json) {
  const base = json?._links?.base, webui = json?._links?.webui;
  if (typeof base !== 'string' || !/^https:\/\/[^\s/]+\/wiki$/.test(base) || typeof webui !== 'string' || !/^\/[^\s]*$/.test(webui)) return null;
  return { title: typeof json.title === 'string' && json.title.trim() ? json.title.slice(0, 500) : null, webUrl: `${base}${webui}` };
}

// What a browser-run search may send back for run.forms (./run.js, browserRunError). Returns true when the shape is right.
const FORM_ARI = /^ari:cloud:confluence:[^:\s]+:(whiteboard|database)\/\S+$/;
export const formsShapeOk = f => Array.isArray(f?.records) && f.records.length <= 500 && Number.isInteger(f.outOfWindow) && f.outOfWindow >= 0
  && f.records.every(r => (r?.kind === 'whiteboard' || r?.kind === 'database') && typeof r.ari === 'string' && r.ari.length <= 500 && FORM_ARI.test(r.ari)
    && typeof r.contentId === 'string' && r.contentId.length <= 200
    && (r.title === null || (typeof r.title === 'string' && r.title.length <= 500))
    && (r.lastUpdatedAt === null || (typeof r.lastUpdatedAt === 'string' && r.lastUpdatedAt.length <= 40))
    && Array.isArray(r.paths) && r.paths.length <= 200
    && r.paths.every(p => typeof p?.custodian === 'string' && p.custodian.length <= 200 && (p.relation === 'created' || p.relation === 'contributed')));
