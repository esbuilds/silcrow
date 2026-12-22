// Before anything is uploaded, Send looks for every marked phrase (./phrases.js) in the letter and in the files as built.
// A name can be exempt in one record and fine in another, so the clerk may confirm the places it lists, and only those.
// Both notes sit on the ledger's top level, outside ledgerHash: phraseStop { places, at } until a new decision or a send,
// phraseOk { places, by, at } for good.
// Limit: a custodian's file is read as plain text, so a phrase inside a PDF or an Office file isn't seen.
import { createHash } from 'node:crypto';
import { htmlToText } from './redact.js';
import { blankOut, markedPhrases, readable } from './phrases.js';

const keyOf = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24);

// [{ key, name }], one for each phrase in each place. The key covers the place, the phrase and when that record was
// decided (for the rest of the letter, the lines themselves), so anything new has a new key. name never shows the phrase.
export function phrasePlaces(ledger, files, letter) {
  const phrases = markedPhrases(ledger);
  if (!phrases.length) return [];
  const title = ari => blankOut(ledger.records[ari].candidate.title, phrases);
  const recs = Object.entries(ledger.records).filter(([, r]) => r.relevance?.responsive && r.disclosure);
  // What is left of the letter once the titles, file names and explanations checked by themselves are out.
  const known = [...files.map(f => f.name), ...recs.flatMap(([, r]) => [r.candidate.title, r.disclosure.explanation])].filter(Boolean);
  const rest = known.reduce((s, t) => s.replaceAll(t, ' ... '), letter).split('\n');
  const places = [
    ...recs.filter(([, r]) => r.disclosure.release).map(([ari, r]) => ({ ari, name: `the title of "${title(ari)}"`, text: [r.candidate.title] })),
    ...recs.filter(([, r]) => r.disclosure.explanation).map(([ari, r]) => ({ ari, name: `the explanation for "${title(ari)}"`, text: [r.disclosure.explanation] })),
    ...files.map(f => ({ ari: f.pageAri, name: `the file for "${title(f.pageAri)}"`, text: [String(f.content), htmlToText(String(f.content))] })), // the raw text too, for a link behind the words
    ...rest.map(line => ({ line, name: 'the letter, outside the list of records', text: [line] })),
  ];
  return places.flatMap(({ ari, line, name, text }) => phrases.filter(p => text.some(t => readable(t, p)))
    .map(p => ({ key: keyOf(name, ari ?? line, p, ari ? ledger.decidedAt?.[ari] ?? null : null), name })));
}

// Throws, carrying the places, unless the clerk confirmed every one of them.
export function stopOnPhrases(ledger, files, letter) {
  const places = phrasePlaces(ledger, files, letter), ok = new Set((ledger.phraseOk?.places || []).map(p => p.key));
  if (places.every(p => ok.has(p.key))) return;
  const names = [...new Set(places.map(p => p.name))].join('; ');
  throw Object.assign(new Error(`Something you redacted in this response can still be read in ${names}. Nothing was sent. Redact it there, withhold that record or change the wording, or confirm below that you checked.`), { places });
}

export function confirmPhrases(ledger, accountId, at = new Date().toISOString()) {
  if (!ledger.phraseStop || ledger.responded || ledger.sending) throw new Error('There is nothing to confirm. Press Send first.');
  const { phraseStop, ...rest } = ledger;
  return { ...rest, phraseOk: { places: phraseStop.places, by: String(accountId || ''), at } };
}
