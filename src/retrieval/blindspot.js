// The blind-spot meter (card #5). The graph runs as the clerk and leaves out pages the clerk can't open, but a
// Jira remote link on a custodian's work item still shows that the link exists. The gap is the blind spot. Pure.
// Only page ids, space keys, custodian names and counts come out: never a title, never a URL, because a
// Confluence URL can carry the page title (/display/KEY/Title, /spaces/KEY/pages/ID/Title-Slug).

const SPACE_KEY = /^~?[A-Za-z0-9_-]{1,255}$/;
const PAGE_ID = /^\d{1,20}$/;
// Kept simple: at most 50 pages per search are checked; past that the meter counts the first 50.
export const MAX_UNREACHED = 50;

// A Confluence Cloud page link: { pageId, spaceKey }, spaceKey null when the URL doesn't name the space
// (viewpage.action?pageId=). Anything else (another site, a tiny link, a link with no page id) is null.
// Kept simple: Confluence lives under /wiki/; a site on a custom Confluence domain is not recognized.
export function confluenceLink(url) {
  let u;
  try { u = new URL(String(url || '')); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.pathname.startsWith('/wiki/')) return null;
  const pageId = u.pathname.match(/\/pages\/(\d+)(?:\/|$)/)?.[1] || u.searchParams.get('pageId');
  if (!PAGE_ID.test(pageId || '')) return null;
  let key = u.pathname.match(/\/spaces\/([^/]+)\//)?.[1] ?? u.searchParams.get('spaceKey');
  try { key = key && decodeURIComponent(key); } catch { key = null; }
  return { pageId, spaceKey: SPACE_KEY.test(key || '') ? key : null };
}

// links: [{ url, custodian }], the remote links on the custodians' work items. reached: Set of page ids the search
// could read. Returns the Confluence pages it didn't reach, one entry per page: { pageId, spaceKey, custodians }.
export function unreachedLinks(links, reached) {
  const byId = new Map();
  for (const { url, custodian } of links || []) {
    const c = confluenceLink(url);
    if (!c || reached.has(c.pageId)) continue;
    const e = byId.get(c.pageId) || { ...c, custodians: [] };
    e.spaceKey ||= c.spaceKey;
    if (typeof custodian === 'string' && custodian && !e.custodians.includes(custodian)) e.custodians.push(custodian);
    byId.set(c.pageId, e);
  }
  return [...byId.values()].slice(0, MAX_UNREACHED);
}

// The stored list can come from a search that ran in the clerk's browser, so it is checked before use: page ids
// and space keys by shape, custodian names only if they are in the scope.
export function cleanUnreached(list, scopeNames) {
  const names = new Set(scopeNames);
  return (Array.isArray(list) ? list : []).filter(l => PAGE_ID.test(l?.pageId || '')).slice(0, MAX_UNREACHED).map(l => ({
    pageId: l.pageId,
    spaceKey: SPACE_KEY.test(l.spaceKey || '') ? l.spaceKey : null,
    custodians: (Array.isArray(l.custodians) ? l.custodians : []).filter(n => names.has(n)),
  }));
}

// Counts per space. Every unreached page counts: the app's read is bound by page restrictions too (the development site, 2026-12-03),
// so a 404 can mean restricted or deleted and the copy says both. spaceKeys: pageId -> space key from the read as
// the app, used only for a link that doesn't name its space.
export function countBySpace(unreached, spaceKeys = {}) {
  const by = new Map();
  for (const l of unreached) {
    const spaceKey = l.spaceKey || (SPACE_KEY.test(spaceKeys[l.pageId] || '') ? spaceKeys[l.pageId] : null);
    const s = by.get(spaceKey) || { spaceKey, count: 0, custodians: [] };
    s.count++;
    for (const n of l.custodians) if (!s.custodians.includes(n)) s.custodians.push(n);
    by.set(spaceKey, s);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || String(a.spaceKey).localeCompare(String(b.spaceKey)));
}
