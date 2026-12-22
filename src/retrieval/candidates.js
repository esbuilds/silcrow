// Turns graph rows into candidate records with every path that reached them, plus a coverage
// statement. Pure. Rows carry the custodian and relation (assigned/reported) they came from:
//   workItems:   {custodian, relation, i}
//   contentRows: {custodian, relation, i, p}   (page smart-links the work item)
//   remoteRows:  {custodian, relation, i, r}   (Jira remote link; URL only)
//   hydrated:    Map<pageId, page | null>      (null = the graph returned data: null for the caller)
// Remote-link titles and URLs are never copied into the output: for a page the caller cannot open
// they carry the restricted page's title. The pages the graph withheld go to the blind-spot meter (./blindspot.js)
// as page ids and space keys only.
import { unreachedLinks } from './blindspot.js';
import { logPageIssueKey } from '../ledger/copy.js';

export function pageIdFromUrl(url) {
  const u = url || '';
  return u.match(/\/pages\/(\d+)/)?.[1] || u.match(/[?&]pageId=(\d+)/)?.[1] || null;
}

export function hydrationTargets(remoteRows, knownPageIds) {
  const out = [];
  for (const { r } of remoteRows) {
    const id = pageIdFromUrl(r?.webUrl);
    if (id && !knownPageIds.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

const day = t => (t || '').slice(0, 10);

// Pages Silcrow wrote itself are never records (the Dec 7 judge run, FAIL 2): the search
// record a send writes is linked from the custodian's work item, so the next search and every rerun reached it.
// logPageIds: from logPageIdsIn below. Pure.
export const pageIdOfAri = ari => String(ari || '').match(/:page\/(\d+)$/)?.[1] || null;
export function dropOwnPages(candidates, logPageIds) {
  const all = candidates || [], kept = all.filter(c => !logPageIds.has(pageIdOfAri(c.pageAri)));
  return { kept, own: all.length - kept.length };
}
// The log page ids among candidates: a page titled exactly like a search record (logPageTitle) counts only when the
// sent ledger of the request its title names stored that page's id (responded.logPageId), as the log page banner
// checks, so a person's page that only looks like one stays a record. readLedger: request key -> ledger or null.
// Kept simple: one ledger read per distinct request whose log page the search reached; a small id index if that grows.
export async function logPageIdsIn(candidates, readLedger) {
  const all = candidates || [], keys = [...new Set(all.map(c => logPageIssueKey(c.title)).filter(Boolean))];
  // The search declaration page (responded.declaration.pageId) is the app's own output in the same way.
  // So are the pages of a send that stopped part way: noted on sending, kept as unsentPages (keepUnsentPages in state.js).
  const stored = new Map(await Promise.all(keys.map(async k => { const l = await readLedger(k), r = l?.responded;
    return [k, new Set([r?.logPageId, r?.declaration?.pageId, ...(l?.unsentPages || []), ...(l?.sending?.pageIds || [])].filter(Boolean).map(String))]; })));
  return new Set(all.map(c => pageIdOfAri(c.pageAri)).filter((id, n) => id && stored.get(logPageIssueKey(all[n].title))?.has(id)));
}

// exclude: work item keys to leave out entirely, the custodian tasks of every request (src/ledger/collect.js),
// so asking a custodian never turns into search noise or changes the work item count.
export function buildCandidates({ workItems: wi, contentRows: cr, remoteRows: rr, hydrated }, window, exclude = []) {
  const skip = new Set(exclude), keep = rows => rows.filter(r => !skip.has(r.i?.key));
  const [workItems, contentRows, remoteRows] = [keep(wi), keep(cr), keep(rr)];
  const ownTasks = new Set(wi.map(w => w.i?.key).filter(k => skip.has(k))).size;
  const byPage = new Map(); // pageId -> candidate
  const unreadable = new Map(); // workItemKey -> Set(pageId)
  const withheld = []; // remote links to pages the graph returned as data: null for the caller
  let unresolvedLinks = 0;

  const addPath = (p, { custodian, relation, i }, via) => {
    let c = byPage.get(p.pageId);
    if (!c) {
      c = { pageAri: p.id, pageId: p.pageId, title: p.title, webUrl: p.webUrl, lastUpdatedAt: p.lastUpdatedAt, paths: [] };
      byPage.set(p.pageId, c);
    }
    // The work item summary is kept for ranking (src/retrieval/rank.js); it is never shown.
    const path = { custodian, relation, workItemKey: i.key, workItemSummary: i.summary ?? null, via };
    if (!c.paths.some(x => JSON.stringify(x) === JSON.stringify(path))) c.paths.push(path);
  };

  for (const row of contentRows) addPath(row.p, row, 'content_link');

  for (const row of remoteRows) {
    const id = pageIdFromUrl(row.r?.webUrl);
    const known = id && (byPage.get(id) || hydrated.get(id));
    if (known) addPath({ ...known, pageId: id }, row, 'remote_link');
    else if (id && hydrated.get(id) === null) {
      if (!unreadable.has(row.i.key)) unreadable.set(row.i.key, new Set());
      unreadable.get(row.i.key).add(id);
      withheld.push({ url: row.r.webUrl, custodian: row.custodian });
    } else unresolvedLinks++; // tiny link, non-Confluence URL, or never hydrated
  }

  const all = [...byPage.values()];
  const candidates = all.filter(c => day(c.lastUpdatedAt) >= window.from && day(c.lastUpdatedAt) <= window.to);
  return {
    candidates,
    coverage: {
      workItems: new Set(workItems.map(w => w.i.key)).size,
      ...(ownTasks ? { ownTasks } : {}),
      unreadable: [...unreadable].map(([workItemKey, ids]) => ({ workItemKey, count: ids.size })),
      unresolvedLinks,
      outOfWindow: all.length - candidates.length,
      blindSpot: unreachedLinks(withheld, new Set(byPage.keys())),
    },
  };
}
