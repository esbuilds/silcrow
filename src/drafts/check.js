// The model's reply, read and checked before a clerk sees it. Pure: no Forge, no network.
// A draft that fails any check is dropped and the record says why; it is never shown in part.
import { containsPhrase } from '../ledger/redact.js';

// The one JSON object in a reply, with or without a ```json fence or prose around it. Braces inside
// strings don't count. Two objects is ambiguous, so it is refused rather than guessed.
export function parseDraft(raw) {
  const s = String(raw ?? '');
  const spans = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"' && depth > 0) inStr = true;
    else if (ch === '{') { if (depth++ === 0) start = i; }
    else if (ch === '}' && depth > 0 && --depth === 0) spans.push(s.slice(start, i + 1));
  }
  if (spans.length === 0) return { ok: false, why: 'the reply has no JSON object' };
  if (spans.length > 1) return { ok: false, why: 'the reply has more than one JSON object' };
  try {
    return { ok: true, value: JSON.parse(spans[0]) };
  } catch {
    return { ok: false, why: "the reply's JSON doesn't parse" };
  }
}

const words = s => s.trim().split(/\s+/).filter(Boolean);
const filled = s => typeof s === 'string' && s.trim() !== '';
const no = why => ({ ok: false, why });

// A withholding's explanation is printed in the letter to the requester ("How it applies: ...", src/ledger/letter.js),
// so it must say how the exemption applies in general terms and never carry the record's own words. The quote stays
// with the clerk. Words are compared as letters and digits only, in lower case, so punctuation can't hide a repeat.
const tokens = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) || [];
const RUN = 4;
// Does the explanation repeat 4 words in a row from any of the sources?
function repeatsWords(explanation, sources) {
  const seen = new Set();
  for (const s of sources) { const t = tokens(s); for (let i = 0; i + RUN <= t.length; i++) seen.add(t.slice(i, i + RUN).join(' ')); }
  const e = tokens(explanation);
  for (let i = 0; i + RUN <= e.length; i++) if (seen.has(e.slice(i, i + RUN).join(' '))) return true;
  return false;
}
// Text in quotation marks (double, curly, or single quotes that aren't an apostrophe) whose words, in order, are in one
// of the sources. Quoting the statute is fine; quoting the record isn't, even one word.
const QUOTED = /"([^"]+)"|“([^”]+)”|‘([^’]+)’|(?<![\p{L}\p{N}])'([^']+)'(?![\p{L}\p{N}])/gu;
function quotesRecord(explanation, sources) {
  const hay = sources.map(s => ` ${tokens(s).join(' ')} `);
  for (const m of String(explanation).matchAll(QUOTED)) {
    const t = tokens(m.slice(1).find(x => x !== undefined));
    if (t.length && hay.some(h => h.includes(` ${t.join(' ')} `))) return true;
  }
  return false;
}
// "The clerk should confirm..." is a note to the clerk, and the requester would read it.
const TO_CLERK = /\b(the clerk|clerk (should|must|may|can|will|needs?|ought))\b/i;

// A draft's relevance reason as it is saved once agreed: the sentences that address the clerk using the app ("Before
// the clerk agrees to withhold, confirm ...") are advice for before the decision, so they stay on the draft and are
// left out of the saved reason, which the panel and the public log show. '' when every sentence is such advice.
// A sentence about a clerk in the record ("The county clerk recorded the deed.", "the City Clerk's minutes") stays:
// only "the clerk" right before what the app's clerk does, or an imperative to check something, counts as advice.
// Kept simple: splits on . ! ? followed by a space, so "e.g. the clerk" cuts a sentence early; fine for drafted prose.
const ADVICE = [
  /\b(before|until|once|when|if) the clerk (agrees|decides|withholds|releases|marks|sends)\b/i,
  /\bthe clerk (should|must|may want|needs? to|ought|will want|can confirm|has to)\b/i,
  // An imperative opening a clause, told apart from a noun ("Check register for October", "Confirmation letter") by
  // the word after it: an article, pronoun or clause word starts what the reader is told to check.
  // Kept simple: word list, not a parser; "Check numbers 1041 to 1060" reads as a noun and stays, which is the safe side.
  /(^|[,;:]\s*)(please\s+)?(confirm|verify|check|make sure|ensure|consider|review)\s+(whether|that|if|how|what|which|who|when|where|with|the|a|an|this|these|those|each|every|all|any|its|their|it|they)\b/i,
  // "so check whether ..." and "and confirm that ..." after a clause: the same instruction, joined by so, and or then.
  /\b(so|and|then|or)\s+(please\s+)?(confirm|verify|check|make sure|ensure|consider|review)\s+(whether|that|if|how)\b/i,
  // A sentence that opens "Clerk:" is a note to the clerk, whatever follows it (Dec 10 saved reason).
  /^\s*clerk\s*:/i,
];
export const reasonForRecord = reason => String(reason ?? '').trim().split(/(?<=[.!?])\s+/).filter(s => !ADVICE.some(re => re.test(s))).join(' ');

// Over these lengths a field drops the draft, with a why: the drafts KV item stays small, and nothing is cut short.
export const MAX_CHARS = { reason: 600, quote: 400, explanation: 800 };
const over = (field, s) => s.trim().length > MAX_CHARS[field] && no(`the ${field} is over ${MAX_CHARS[field]} characters`);

// value: the parsed reply. record: { title, text } where text is htmlToText of the version under decision
// ('' for whiteboards, databases and files). Returns the cleaned draft, or why it was dropped.
export function checkDraft(value, { title, text }, exemptions) {
  if (!value || typeof value !== 'object') return no('the reply is not a JSON object');
  const { responsive, reason, quote } = value;
  if (typeof responsive !== 'boolean') return no('the reply has no responsive true or false');
  if (!filled(reason)) return no('the reply gives no reason');
  if (!filled(quote)) return no('the reply has no quote');
  const long = over('reason', reason) || over('quote', quote);
  if (long) return long;
  const q = quote.trim();
  if (q.includes('...') || q.includes('…')) return no('the quote has an ellipsis');
  const wholeTitle = filled(title) && containsPhrase(title, q) && containsPhrase(q, title);
  if (words(q).length < 4 && !wholeTitle) return no('the quote is under 4 words and is not the whole title');
  if (!containsPhrase(text, q) && !containsPhrase(title, q)) return no('quote not found in the record');

  const draft = { responsive, reason: reason.trim(), quote: q };
  if (!responsive) return { ok: true, draft };
  if (typeof value.release !== 'boolean') return no('a responsive draft needs release true or false');
  if (value.release) return { ok: true, draft: { ...draft, release: true } };

  const { exemptionId, explanation } = value;
  if (!exemptions.some(e => e.id === exemptionId)) return no('the exemption is not on the list');
  if (!filled(explanation)) return no('a withholding needs an explanation');
  if (over('explanation', explanation)) return over('explanation', explanation);
  if (quotesRecord(explanation, [q, text])) return no('the explanation quotes the record, and it would go to the requester');
  if (repeatsWords(explanation, [q, text])) return no("the explanation repeats the record's words, and it would go to the requester");
  if (TO_CLERK.test(explanation)) return no('the explanation speaks to the clerk, and it would go to the requester');
  return { ok: true, draft: { ...draft, release: false, exemptionId, explanation: explanation.trim() } };
}
