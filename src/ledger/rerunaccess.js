// What a rerun found, as the person looking may see it. The stored result was made by whoever pressed the button, so
// each page is read again as the person asking before its title, link or path goes out. Pure but for get.
import { route } from '@forge/api';
import { pageIdOfAri } from '../retrieval/candidates.js';

const AT_ONCE = 10;

// One page as the person asking: 'open' with the title and version it has now, 'denied' when Confluence says no (it
// answers 404 for restricted, moved and deleted alike), or 'unread' when the answer says nothing either way.
async function readPage(id, get) {
  let r;
  try { r = await get('confluence', 'GET', route`/wiki/api/v2/pages/${id}`); } catch { return { state: 'unread' }; }
  if (r?.status === 403 || r?.status === 404) return { state: 'denied' };
  if (!r?.ok || typeof r.json?.title !== 'string' || !Number.isInteger(r.json.version?.number)) return { state: 'unread' };
  if (['trashed', 'deleted'].includes(r.json.status)) return { state: 'denied' };
  const { base, webui } = r.json._links || {};
  return { state: 'open', title: r.json.title, version: r.json.version.number, webUrl: base && webui ? `${base}${webui}` : null };
}

// ids -> Map of id to readPage's answer. get: rest from src/forge.js, or a fake in tests.
// Kept simple: one GET per page, ten at once; move to the pages?id= list if a rerun ever finds hundreds.
export async function readPages(ids, get) {
  const out = new Map(), all = [...new Set(ids)];
  for (let k = 0; k < all.length; k += AT_ONCE) await Promise.all(all.slice(k, k + AT_ONCE).map(async id => { out.set(id, await readPage(id, get)); }));
  return out;
}

// The stored rerun with only the pages that opened; denied and unread count the rest and name nothing. byPage: the
// decisions on late finds (./rerunreview.js). earlier: pages decided before that this rerun didn't reach. hiddenReviews:
// the decisions, without their reasons, on pages that didn't open.
export async function visibleRerun(r, get, byPage = {}) {
  if (!r) return r;
  const finds = new Set([...r.before, ...r.after].map(c => pageIdOfAri(c.pageAri)));
  const pages = await readPages([...finds, ...Object.keys(byPage)], get);
  const hidden = { denied: 0, unread: 0 }, hiddenReviews = [];
  const one = (id, c) => {
    const p = pages.get(id), review = byPage[id]?.at(-1);
    if (p.state === 'open') return [{ ...c, pageId: id, title: p.title, version: p.version, ...(review && { review: { ...review } }) }];
    if (finds.has(id)) hidden[p.state]++;
    if (review) hiddenReviews.push(review.status);
    return [];
  };
  const open = list => list.flatMap(c => one(pageIdOfAri(c.pageAri), c));
  return { ...r, before: open(r.before), after: open(r.after),
    earlier: Object.keys(byPage).filter(id => !finds.has(id)).flatMap(id => one(id, { webUrl: pages.get(id).webUrl })), ...hidden, hiddenReviews };
}
