// Is the keyword count complete, on a site where Build made pages? Confluence's search index can trail the pages Build just made
// by minutes or by hours (8 minutes on Dec 12, more than six hours on Dec 17), and page by page, so no clock can tell. Before each
// keyword search the resolver (checkIndex in src/index.js) asks the same search, as the same signed-in user, for those
// pages by id, and stores the answer as keywordRun.index: { of, found }, or { failed } when it couldn't be asked. The calls
// are passed in. Outside ledgerHash.
// The check runs on every request, typed or sample, and covers only the pages Build made: [] on a site where Build never ran.
export const builtPageIds = seed => Object.values(seed?.map?.pages || {}).map(p => p.id);

export const indexCheckCql = ids => `id in (${ids.join(', ')}) AND type = page`;

// The pages the search doesn't list, or null when it didn't answer.
// Kept simple: one search reads 100 results and Build makes 66 pages; page through them if the corpus passes 100.
export function missingPages(ids, r) {
  if (!r?.ok || !Array.isArray(r.json?.results)) return null;
  const listed = new Set(r.json.results.map(x => String(x.content?.id)));
  return [...new Set(ids.map(String))].filter(id => !listed.has(id));
}

// search(ids) and read(id) answer { ok, status, json }. When only some pages are listed, each missing one is read: one that
// was deleted, archived or closed to this user will never be listed, so it isn't counted. Any other failed read counts
// it as missing. When none is listed, the first ten that include a page still there settle it; when none is still there, of
// is 0 and the count stands, so a site whose demo pages were deleted isn't told to wait for them.
export async function indexCheck(ids, search, read) {
  const missing = ids.length ? missingPages(ids, await search(ids).catch(() => null)) : null;
  if (!missing) return { failed: true };
  const found = new Set(ids.map(String)).size - missing.length;
  let waiting = 0;
  for (let k = 0; k < missing.length; k += 10) {
    waiting += (await Promise.all(missing.slice(k, k + 10).map(id => read(id).catch(() => null))))
      .filter(p => !(p?.status === 404 || (p?.ok && p.json?.status && p.json.status !== 'current'))).length;
    if (!found && waiting) return { of: missing.length, found };
  }
  return { of: found + waiting, found };
}

// Off switch: false goes back to only saying the count is incomplete.
export const DIRECT_ON = true;
// The pages Build made that Confluence's search doesn't list yet are read as this user instead, in one call, and matched here:
// every word of the phrase, whole and in any letter case, in the title or the text. That rule gives the same pages as
// Confluence's own search on all eight labeled requests (test/directread.test.js). Kept simple: no word endings, so
// "signals" doesn't match "signal" here; Confluence's search may, once it lists the page.
const words = s => String(s ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
export function matchesWords(phrase, title, text) {
  const has = new Set(words(`${title} ${text}`)), want = words(phrase);
  return want.length > 0 && want.every(w => has.has(w));
}

// ids, search and read as for indexCheck. readAll(ids): GET /wiki/api/v2/pages?id=...&body-format=storage, as the user; a page
// that is gone or closed to them isn't in its answer, so it isn't waited for. Returns { index, pages }: pages is what was
// read, and index.read how many. When that read fails, the plain check, with no pages.
export async function checkAndRead(ids, search, read, readAll) {
  const listed = await search(ids).catch(() => null), missing = missingPages(ids, listed);
  if (DIRECT_ON && missing?.length) {
    const r = await readAll(missing).catch(() => null);
    if (r?.ok && Array.isArray(r.json?.results) && !r.json._links?.next) {
      const pages = r.json.results.filter(p => p?.id && p.status === 'current' && typeof p.body?.storage?.value === 'string');
      const found = new Set(ids.map(String)).size - missing.length;
      return { index: { of: found + pages.length, found, read: pages.length }, pages };
    }
  }
  return { index: await indexCheck(ids, async () => listed, read), pages: [] };
}
const wasRead = i => i?.read > 0 && i.found + i.read >= i.of;
const readWords = i => `Confluence's search listed ${i.found || 'none'} of the ${i.of} pages Build made, so Silcrow read ${i.found ? `the other ${i.read}` : 'them'} directly, as the clerk, and looked for every word of the phrase. ${i.direct ? `${i.direct} matched` : 'None matched'}.`;
// The panel's line, and the note on a record found that way.
export const directLine = i => (wasRead(i) ? `${readWords(i)}${i.direct ? ' They count under keyword and are marked "read directly, not yet indexed".' : ''} Pages other people just made can still be missing from Confluence's search.` : null);
export const DIRECT_NOTE = 'Read directly, not yet indexed: Confluence\'s search didn\'t list this page';

// built: Build made pages on this site. null: the count stands. 'none' or 'some': that much of the demo is in the index. 'unchecked': the check failed.
// 'old': a 0 stored before this check existed (a stored count above 0 is left as it was).
export function indexState({ built, keywordRun }) {
  if (!built || !keywordRun) return null;
  const i = keywordRun.index;
  if (!i) return keywordRun.hits === 0 ? 'old' : null;
  if (i.failed) return 'unchecked';
  if (!i.of || wasRead(i)) return null;
  return i.found === 0 ? 'none' : i.found < i.of ? 'some' : null;
}

const AGAIN = 'press Run keyword search again';
// The warning under the search buttons in the panel.
export function indexLine(state, index) {
  if (state === 'none') return `Confluence hasn't indexed the new pages yet, so the keyword count isn't complete. Its search lists none of the ${index.of} pages Build made. On a new site that can take several hours. Come back later and ${AGAIN}.`;
  if (state === 'some') return `Confluence hasn't indexed all of the new pages yet, so the keyword count may be too low. Its search lists ${index.found} of the ${index.of} pages Build made. Come back later and ${AGAIN}.`;
  if (state === 'unchecked') return `Silcrow couldn't check whether Confluence has indexed the pages Build made, so the keyword count may be too low. To check, ${AGAIN}.`;
  if (state === 'old') return `An earlier version of Silcrow ran this keyword search and didn't check whether Confluence had indexed the pages Build made, so the 0 may not be real. To check, ${AGAIN}.`;
  return null;
}

// Beside the keyword count on the sent log page, and in the declaration's limitations. index is stored only by
// a search that asked, so this adds nothing to an older one or on a site where Build never ran.
export function indexRecordLine(index, count = 'This count') {
  if (wasRead(index)) return readWords(index);
  const state = index && indexState({ built: true, keywordRun: { index } });
  return state === 'none' ? `${count} isn't complete: Confluence's search listed none of the ${index.of} demo pages on this site when it ran.`
    : state === 'some' ? `${count} may be too low: Confluence's search listed only ${index.found} of the ${index.of} demo pages on this site when it ran.`
    : state === 'unchecked' ? `${count} may be too low: Silcrow couldn't check whether Confluence had indexed the demo pages on this site.`
    : null;
}

// Why the answer key line gives no keyword number (src/ledger/answerkey.js).
const UNKNOWN = "No keyword number, because Silcrow doesn't know whether Confluence had indexed the new pages.";
export const INDEX_NO_KEY = {
  none: "No keyword number yet, because Confluence hasn't indexed the new pages.",
  some: 'No keyword number yet, because Confluence has indexed only some of the new pages.',
  unchecked: UNKNOWN, old: UNKNOWN,
};

// Why Compare searches shows no numbers (src/ledger/compare.js). 'old' uses the reason compare.js already has.
export const INDEX_NO_COMPARISON = {
  none: "No comparison yet. Confluence hasn't indexed the new pages, so the keyword side is incomplete.",
  some: 'No comparison yet. Confluence has indexed only some of the new pages, so the keyword side is incomplete.',
  unchecked: "No comparison. Silcrow couldn't check whether Confluence has indexed the new pages, so the keyword side may be incomplete.",
};
