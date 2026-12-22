// Phone numbers, email addresses and Social Security numbers found by code, beside the model's list (src/suggest/run.js).
// They need no model, so they show when Forge LLMs can't answer, and they read the whole record, not only its start.
// A pattern can't tell whose number it is, so the panel lists these apart and says so. Pure; nothing here logs.
import { countMatches } from '../ledger/redact.js';

// The off switch. false: only the model's list, as before.
export const PATTERNS_ON = true;
const MAX = 20;
export const SSN = 'a Social Security number';
const PATTERNS = [
  // Ranges the Social Security Administration never issues (000, 666, 9xx, group 00, serial 0000) are left out.
  [SSN, /(?<![\d-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/g],
  // Ten digits, US style: 502-555-0142, (502) 555-0142, 502.555.0142, +1 502 555 0142. Seven digits alone are not matched.
  ['a phone number', /(?<![\d.-])(?:\+?1[-. ])?(?:\(\d{3}\) ?|\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d|-\d)/g],
  ['an email address', /[A-Za-z0-9][\w.+-]{0,63}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}(?![A-Za-z])/g] // bounded, so a long run of letters can't stall it,
];

// record: { title, text } as a release would send it. known: the model's suggestions, whose phrases aren't repeated.
// Returns [{ phrase, kind, count, pattern: true }], in the order of the kinds above.
export function patternSuggestions({ title, text }, known = []) {
  if (!PATTERNS_ON) return [];
  const seen = known.map(k => k.phrase.toLowerCase()), out = [];
  for (const [kind, re] of PATTERNS) for (const [phrase] of String(text ?? '').matchAll(re)) {
    const p = phrase.toLowerCase();
    if (seen.some(k => k.includes(p) || p.includes(k)) || out.length >= MAX) continue;
    const count = countMatches(text, [phrase])[0];
    if (!count || countMatches(title, [phrase])[0]) continue; // a title is printed as it is
    seen.push(p);
    out.push({ phrase, kind, count, pattern: true });
  }
  return out;
}
