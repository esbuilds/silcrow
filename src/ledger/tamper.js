// "Check the record" after the log page was edited: what changed, line by line, and a restore of the page the
// app wrote. The diff is pure. restoreLogPage takes its Confluence reads and write as arguments
// (restoreLogPage in src/index.js passes them) and runs only when the clerk confirms.

// The named characters Confluence's editor writes for ones the app wrote plainly; numeric references are decoded below.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—',
  hellip: '…', middot: '·', bull: '•', sect: '§', para: '¶', deg: '°', copy: '©', reg: '®', trade: '™', times: '×', frac12: '½',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä', ccedil: 'ç', egrave: 'è', agrave: 'à' };
const BREAK = /<\/(p|h\d|li|tr|pre|blockquote)>|<br\s*\/?>/gi;

// Storage format to readable lines: one per paragraph, heading or list item, and one per table row whatever is inside
// its cells. Confluence's editor wraps every cell's text in a paragraph on any save, so a break inside a row isn't a line.
export function pageLines(storage) {
  return String(storage || '')
    .replace(/<tr[\s>][\s\S]*?<\/tr>/gi, r => `${r.replace(BREAK, ' ').replace(/<\/t[hd]>/gi, ' ')}\n`)
    .replace(BREAK, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]+\d*));/gi, (whole, dec, hex, name) => (name ? ENTITIES[name] ?? whole : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16))))
    .split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// Long lines (a records table row) are cut to the stretch around the first difference.
const WIDTH = 160;
export function clip(was, now) {
  if (Math.max(was?.length || 0, now?.length || 0) <= WIDTH) return { was, now };
  let k = 0;
  while (was && now && k < was.length && was[k] === now[k]) k++;
  const start = Math.max(0, k - 60);
  const cut = s => s == null ? s : `${start ? '...' : ''}${s.slice(start, start + WIDTH)}${s.length > start + WIDTH ? '...' : ''}`;
  return { was: cut(was), now: cut(now) };
}

// An Atlassian account id, alone or inside a user ARI, as the name the record holds for it, or "(account)". The lines are
// compared before this, so an id someone changed still shows.
const ACCOUNT = /(?:ari:cloud:identity::user\/)?(?<![0-9a-z])(\d{4,8}:[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{24})(?![0-9a-z])/gi;
const named = (s, names) => (s == null ? s : s.replace(ACCOUNT, (_, id) => names[id] || '(account)'));
function shown({ was, now }, names) {
  const a = named(was, names), b = named(now, names);
  return clip(a, a != null && a === b ? `${b} (a different account)` : b);
}

// Changed lines between the page as the app wrote it and the page now. Each run of removed and added lines between
// unchanged ones pairs up in order; an unpaired side is null (a line removed or added outright).
// Kept simple: LCS table, O(lines^2); log pages run to a few hundred lines. Switch to Myers diff if pages grow past ~5,000.
// names: account id -> name, for the ids the page's query table carries.
export function changedLines(wroteBody, nowBody, max = 10, names = {}) {
  const a = pageLines(wroteBody), b = pageLines(nowBody);
  const L = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const pairs = [];
  let was = [], now = [];
  const flush = () => {
    for (let k = 0; k < Math.max(was.length, now.length); k++) pairs.push(shown({ was: was[k] ?? null, now: now[k] ?? null }, names));
    was = []; now = [];
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { flush(); i++; j++; }
    else if (j < b.length && (i === a.length || L[i][j + 1] >= L[i + 1][j])) now.push(b[j++]);
    else was.push(a[i++]);
  }
  flush();
  return { changed: pairs.slice(0, max), more: Math.max(0, pairs.length - max) };
}

// Publishes the version the app wrote as a new version. sent: ledger.responded. read(version or null for the
// current one) and write(body) return { ok, status, json } like rest() in src/forge.js. Changes nothing unless the
// page reads, the written version still carries the search record hash, and the page differs from it now.
export async function restoreLogPage(sent, { read, write }) {
  const v = sent.logPageVersion;
  const [now, was] = await Promise.all([read(null), read(v)]);
  const failed = [now, was].find(r => !r?.ok);
  if (failed) return { error: `The log page could not be read (${failed?.status ?? 'no answer'}). Nothing was changed.` };
  const body = was.json?.body?.storage?.value;
  if (typeof body !== 'string' || !body.includes(sent.ledgerHash))
    return { error: `Version ${v} of the log page doesn't read as the app wrote it, so it was not restored. Nothing was changed.` };
  if (now.json?.body?.storage?.value === body) return { text: `The log page already reads as the app wrote it in version ${v}. Nothing was changed.` };
  const next = (now.json?.version?.number || 0) + 1;
  const r = await write({
    id: String(sent.logPageId), status: 'current', title: now.json.title,
    body: { representation: 'storage', value: body },
    version: { number: next, message: `Restored by Silcrow: the page as the app wrote it in version ${v}` },
  });
  if (!r?.ok) return { error: `The page was not restored (${r?.status ?? 'no answer'})${r?.status === 403 ? '; you may not have permission to edit it' : ''}. Nothing was changed.` };
  const n = r.json?.version?.number || next;
  return { restored: n, text: `Restored as version ${n}; the edited version stays in the page history.` };
}
