// Suggested redactions (card T4): the model's reply, read and checked before a clerk sees any of it. Pure.
// A suggestion is kept only when code finds its phrase in the record word for word, through the same countMatches the
// redaction itself uses (src/ledger/redact.js), so a kept phrase is one Release with redactions can act on.
// Nothing here logs, and nothing here returns the model's raw reply: suggested phrases are personal details.
import { parseDraft } from '../drafts/check.js';
import { cleanPhrases, countMatches } from '../ledger/redact.js';
import { KINDS } from './prompt.js';

export const MAX_SUGGESTIONS = 20;
export const MAX_PHRASE_CHARS = 120;

// Every kind on the list is written with a digit, or an @ for an email address. A phrase with neither is a name or
// plain words, which this feature leaves to the clerk.
const DETAIL_SHAPED = /[\p{Nd}@]/u;

// The kind on the list a reply's kind names, or undefined. In the kill test the model often copied the prompt's whole
// bullet ("a home address: where the person lives"), so the words before a colon count.
export const kindOf = given => (typeof given === 'string' ? KINDS.find(k => k === given.split(':')[0].trim()) : undefined);

// raw: the model's reply text. record: { title, text } as the release would send it.
// Returns { ok: true, suggestions: [{ phrase, kind, count }], dropped } or { ok: false, why }.
// dropped counts what the checks threw away; the phrases themselves are not kept anywhere.
export function checkSuggestions(raw, { title, text }) {
  const parsed = parseDraft(raw);
  if (!parsed.ok) return { ok: false, why: parsed.why };
  const list = parsed.value?.phrases;
  if (!Array.isArray(list)) return { ok: false, why: 'the reply has no list of phrases' };
  const suggestions = [], seen = new Set();
  let dropped = 0;
  for (const item of list) {
    const phrase = typeof item?.phrase === 'string' ? cleanPhrases([item.phrase])[0] : undefined;
    const key = phrase?.toLowerCase();
    if (phrase && seen.has(key)) continue; // the same phrase twice is one suggestion
    const count = phrase ? countMatches(text, [phrase])[0] : 0, kind = kindOf(item?.kind);
    const keep = phrase && phrase.length <= MAX_PHRASE_CHARS && kind && DETAIL_SHAPED.test(phrase)
      && count > 0 && countMatches(title, [phrase])[0] === 0 // a title is printed as it is, so a phrase in it can't be redacted
      && suggestions.length < MAX_SUGGESTIONS;
    if (!keep) { dropped++; continue; }
    seen.add(key);
    suggestions.push({ phrase, kind, count });
  }
  return { ok: true, suggestions, dropped };
}
