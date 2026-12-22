// The scope a judge types on a request with no search yet (card G1, 2026-12-02). Pure: no Forge, no KV.
// index.js saveScope cleans and checks the form's scope with these, and view() asks whether a saved scope is
// still the sample's. The searches read the scope exactly as before (src/retrieval/run.js); nothing here searches.
import { scopeError } from './state.js';

export const PHRASE_MAX = 120;

// Trims the phrase and each name, drops entries without an account, and keeps one entry per account.
export function cleanScope(scope = {}) {
  const seen = new Set();
  const custodians = [];
  for (const c of scope.custodians || []) {
    if (!c?.accountId || seen.has(c.accountId)) continue;
    seen.add(c.accountId);
    custodians.push({ name: String(c.name || '').trim(), accountId: c.accountId });
  }
  return { custodians, from: scope.from, to: scope.to, keywordPhrase: String(scope.keywordPhrase || '').trim() };
}

// The message for a typed scope, or null. Length first, then the checks state.js already makes
// (a date, a custodian or a phrase, and a date range that is not empty).
export function scopeInputError(received, scope) {
  const s = cleanScope(scope);
  if (s.keywordPhrase.length > PHRASE_MAX) return `The keyword phrase is longer than ${PHRASE_MAX} characters. Use a few words.`;
  return scopeError(received, s);
}

// Whether a saved scope is the sample's (src/seed/sample.js): its dates and phrase, and only the sample
// custodian if it names one (names: the sample custodian's name as this site shows it). The answer key covers
// this scope and no other, so a typed scope gets none. The phrase compares without case, since the keyword
// search ignores case. Seeded "another sample" requests start with no custodian, so the judge adds the
// sample custodian, and that still counts.
export function isSampleScope(scope, sample, names = [sample.custodian]) {
  const s = cleanScope(scope);
  return s.from === sample.from && s.to === sample.to
    && s.keywordPhrase.toLowerCase() === sample.keywordPhrase.toLowerCase()
    && s.custodians.every(c => names.includes(c.name));
}

// The names that count as the sample custodian for the answer key: the corpus name, the person the setup page mapped
// it to (seed.users / seed.names, so a one-person site's stand-in counts on every extra sample, not only on the
// first: a fresh test site, Dec 10, REC-26 read "No answer key exists for a typed search"), and any custodian the prefill named.
export const sampleNames = (sample, seed, suggested) => [...new Set([sample.custodian, seed?.names?.[seed?.users?.[sample.custodian]],
  ...(suggested?.custodians || []).map(c => c.name)].filter(Boolean))];
