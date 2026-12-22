// Redaction on release. Pure: no Forge, no network.
// A redacted record leaves as plain-text paragraphs (tags stripped, entities decoded), so nothing hides
// in an attribute, a link target or a macro parameter. Each phrase the clerk listed is replaced by a
// bracket naming the exemption. This matches exact phrases only. It does not find names or numbers
// on its own, and it does not read images or attached files.
// Kept simple: one exemption per record; store { phrase, exemptionId } pairs if a page needs two.

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HOLD = '\u0000'; // stands in for a redaction until the brackets go in, so bracket text is never searched

// One per line from the panel, or an array. Trimmed, inner whitespace collapsed, blanks and repeats dropped.
export function cleanPhrases(input) {
  const list = Array.isArray(input) ? input : String(input ?? '').split(/\r?\n/);
  const seen = new Set();
  return list.map(p => String(p ?? '').replace(/\s+/g, ' ').trim()).filter(p => {
    const k = p.toLowerCase();
    if (!p || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'del', 'em', 'font', 'i', 'ins', 'kbd', 'mark', 'q', 's',
  'samp', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'time', 'tt', 'u', 'var']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018',
  rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d', hellip: '\u2026', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', deg: '\u00b0',
  middot: '\u00b7', bull: '\u2022', sect: '\u00a7' };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
const INVISIBLE = /[\u0000\u00ad\u200b-\u200d\u2060\ufeff]/g; // soft hyphen and zero-width characters split words unseen

// Confluence storage or export HTML to plain text. Paragraphs are separated by a blank line; a <br> is a
// line break inside its paragraph. Inline tags vanish without a gap, so "4<b>47</b>1" reads "4471".
export function htmlToText(html) {
  const s = String(html ?? '').replace(/\u0000/g, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;'))
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '\n\n')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/?([a-zA-Z][\w:-]*)[^>]*>/g, (_, tag) => (INLINE.has(tag.toLowerCase()) ? '' : '\n\n'));
  return decode(s).replace(INVISIBLE, '').split(/\n[^\S\n]*\n/)
    .map(par => par.split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'))
    .filter(Boolean).join('\n\n');
}

// Characters a clerk types one way and a page stores another.
const ALIKE = ["'\u2018\u2019\u02bc", '"\u201c\u201d', '-\u2010\u2011\u2012\u2013\u2014\u2212'];
const charPattern = ch => {
  const set = ALIKE.find(a => a.includes(ch));
  return set ? `[${set.replace(/[-\]\\^]/g, '\\$&')}]` : ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
};
// Case-insensitive; any run of whitespace (or none, where a tag or line break sat) between the words.
const pattern = phrase => phrase.trim().split(/\s+/).map(w => [...w].map(charPattern).join('')).join('\\s*');
export const finder = (phrase, flags) => new RegExp(pattern(phrase), flags);

export const containsPhrase = (text, phrase) => finder(phrase, 'iu').test(String(text ?? '').replace(INVISIBLE, ''));
export const countMatches = (text, phrases) => phrases.map(p => (String(text ?? '').match(finder(p, 'giu')) || []).length);

// Every match of every phrase, found on the original text, with overlapping spans merged into one. So
// "Jane Doe" and "Doe Street" together take out all of "Jane Doe Street".
function hold(text, phrases) {
  const spans = phrases.flatMap(p => [...text.matchAll(finder(p, 'giu'))].map(m => [m.index, m.index + m[0].length]))
    .filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let out = '', at = 0, end = -1;
  for (const [a, b] of spans) {
    if (a < end) { end = Math.max(end, b); continue; }
    if (end >= 0) at = end;
    out += text.slice(at, a) + HOLD;
    at = a; end = b;
  }
  return out + text.slice(end >= 0 ? end : at);
}

// "[Redacted, KRS 61.878(1)(a)]". The trailing period of a citation such as "(c)1." is dropped.
export const marker = citation => `[Redacted, ${String(citation).replace(/\.$/, '')}]`;

const refuse = (title, what) => { throw new Error(`Could not redact: ${title}. ${what} Nothing was sent. Fix or change the decision, then send again.`); };

// Returns the redacted body as escaped paragraphs, or throws. It fails closed: a phrase that matched
// nothing, or that can still be read in the body or the title afterwards, stops the send. The message
// names the record and the phrase's position in the list, never the phrase.
export function redactRecord({ title, bodyHtml, phrases, citation }) {
  const text = htmlToText(bodyHtml);
  const nth = i => `Redaction phrase ${i + 1} of ${phrases.length}`;
  const counts = countMatches(text, phrases);
  const missing = counts.findIndex(n => n === 0);
  if (!phrases.length || missing !== -1) refuse(title, phrases.length ? `${nth(missing)} was not found in the page.` : 'No phrases were given.');
  const held = hold(text, phrases);
  // The title is printed in the file, the file name and the letter, and is not rewritten.
  const left = phrases.findIndex(p => containsPhrase(held, p) || containsPhrase(title, p));
  if (left !== -1) refuse(title, `${nth(left)} still appears in the page or its title after redaction. Withhold the record if its title is exempt.`);
  const mark = esc(marker(citation));
  return {
    bodyHtml: held.split('\n\n').map(par => `<p>${esc(par).replace(/\n/g, '<br>').replaceAll(HOLD, mark)}</p>`).join('\n'),
    counts,
    total: held.split(HOLD).length - 1,
  };
}

// The same redaction for a record that is plain text already (a work item with its comments, card T1). Line breaks
// are kept. Fails closed the same way: a phrase that matched nothing, or that can still be read in the text or the
// title afterwards, throws, and the caller sends nothing. Returns { text, counts, total }.
export function redactText({ title, text, phrases, citation, what = 'work item' }) {
  const plain = String(text ?? '').replace(INVISIBLE, '');
  const nth = i => `Redaction phrase ${i + 1} of ${phrases.length}`;
  const counts = countMatches(plain, phrases);
  const missing = counts.findIndex(n => n === 0);
  if (!phrases.length || missing !== -1) refuse(title, phrases.length ? `${nth(missing)} was not found in the ${what}.` : 'No phrases were given.');
  const held = hold(plain, phrases);
  const left = phrases.findIndex(p => containsPhrase(held, p) || containsPhrase(title, p));
  if (left !== -1) refuse(title, `${nth(left)} still appears in the ${what} or its title after redaction. Withhold the record if its title is exempt.`);
  return { text: held.replaceAll(HOLD, marker(citation)), counts, total: held.split(HOLD).length - 1 };
}
