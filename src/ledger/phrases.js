// A phrase redacted in one record, wherever else it turns up in the same response. Pure, and safe to bundle in the panel.
import { containsPhrase, finder } from './redact.js';

export const EXEMPT_TITLE = 'A record whose title is exempt';

// Can the phrase be read in the text? As a redaction finds it (letter case, spacing, kinds of dash), and for a phone
// number also with other spacing, dashes or brackets between its digits. Nothing looser: no dots, no partial numbers.
const PHONE = /^[\d\s()+\-\u{2010}-\u{2015}]+$/u;
const phone = phrase => {
  const digits = phrase.replace(/\D/g, '');
  return PHONE.test(phrase) && digits.length >= 7 ? new RegExp(`(?<!\\d)${[...digits].join('[\\s()\\-\\u{2010}-\\u{2015}]*')}(?!\\d)`, 'gu') : null;
};
export const readable = (text, phrase) => containsPhrase(text, phrase) || !!phone(phrase)?.test(String(text ?? ''));
// A title as a message may show it.
export const blankOut = (text, phrases) => phrases.reduce((s, p) => { const n = phone(p), t = s.replace(finder(p, 'giu'), '[redacted]'); return n ? t.replace(n, '[redacted]') : t; }, String(text ?? ''));

// Every phrase the clerk marked: taken out of a released record, or the reason a withheld record's title is left out.
export const markedPhrases = ledger => [...new Set(Object.values(ledger.records || {}).flatMap(r => [...(r.disclosure?.redactions || []), ...(r.disclosure?.titlePhrases || [])]))];

// Is this record's title left out of what is sent? Asked for each row in the panel, and by hideTitles below.
export function titleHidden(ledger) {
  const phrases = markedPhrases(ledger);
  return r => !r.disclosure?.release && phrases.some(p => readable(r.candidate.title, p));
}

// The letter, the log page, the declaration and the exhibit name a record by its title. A record that isn't released and
// whose title holds a marked phrase is named EXEMPT_TITLE there instead, with no link, since a Confluence link spells the
// title out. Returns a function that does this to a ledger (or anything taken from one); the ledger itself is unchanged,
// so each page prints the hash of the real one.
export function hideTitles(ledger) {
  const hidden = Object.values(ledger.records || {}).filter(titleHidden(ledger));
  // An email's subject too: the other emails of its thread quote it as the reason they were listed (src/mail/walk.js).
  const titles = new Set([...hidden.map(r => r.candidate.title), ...hidden.filter(r => r.candidate.file?.email).map(r => r.candidate.title.replace(/ \(email from .*$/, ''))].sort((a, b) => b.length - a.length));
  if (!titles.size) return x => x;
  const hide = x => typeof x === 'string' ? [...titles].reduce((s, t) => s.replaceAll(t, EXEMPT_TITLE), x)
    : Array.isArray(x) ? x.map(hide)
    : x && typeof x === 'object' ? { ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, hide(v)])), ...(titles.has(x.title) && 'webUrl' in x ? { webUrl: null } : {}) } : x;
  return hide;
}
