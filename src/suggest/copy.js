// Suggested redactions (card T4): what the panel prints, and which rows get suggestions. Pure, and free of node:crypto,
// so the frontend bundle can import it.

// Suggestions are made for one exemption only. A record still takes one exemption for all its redactions (redact.js).
export const SUGGEST_EXEMPTION = '61.878(1)(a)';
const CITE = 'KRS 61.878(1)(a)';

// Part of the feature, on every row that shows a result, with or without suggestions: a detail the model missed goes
// out if the clerk trusts the list.
export const NOT_COMPLETE = 'This is not a complete list; read the record.';
export const SUGGEST_NONE = `No phrases suggested for redaction. ${NOT_COMPLETE}`;
export const SUGGEST_CUT = 'Only the start of this record was read for suggestions.';
export const SUGGEST_BUTTON = 'Suggest redactions';
export const SUGGEST_WORKING = 'Looking for phrases to suggest...';
export const SUGGEST_UNAVAILABLE = "Suggestions aren't available on this site.";
export const SUGGEST_FAILED = "No suggestions this time: the model didn't give a list the app could check. Read the record.";
export const SUGGEST_REFUSED = 'No suggestions this time: Forge LLMs refused the request, which can happen when a usage limit is reached. Read the record.';
export const SUGGEST_QUOTA = "No suggestions this time: Silcrow has used up this hour's Forge LLMs allowance, which every site using the app shares. Read the record, or ask again at the top of the next hour.";
export const SUGGEST_UNREADABLE = "Couldn't open this record as you.";
export const SUGGEST_GONE = 'A ticked phrase is no longer found in the record. Ask for suggestions again.';
export const AGREE_REDACT = 'Agree and redact the ticked phrases';
export const RELEASE_REDACT = 'Release with the ticked phrases redacted';
export const HOW_LABEL = 'How the exemption applies (sent to the requester)';

const kindsOf = list => [...new Set(list.map(s => s.kind))];

// A kind without its article, and the same for more than one ("home addresses", "dates of birth").
const bare = kind => kind.replace(/^an? /, '');
const plural = noun => (noun === 'date of birth' ? 'dates of birth' : `${noun}${noun.endsWith('s') ? 'es' : 's'}`);
// Each kind once, in the order first seen, with how many phrases carry it.
const tally = list => kindsOf(list).map(kind => ({ kind, n: list.filter(s => s.kind === kind).length }));

// "2 phrases suggested for redaction under KRS 61.878(1)(a): a phone number, a home address. Each was found in this
// record word for word. This is not a complete list; read the record." Two of one kind: "2 home addresses".
// note: why the model gave no list; then only what code found is offered (patternLine).
export function suggestLine(all, note = null) {
  if (note) return `${note} ${NOT_COMPLETE}`;
  const suggestions = all.filter(s => !s.pattern), n = suggestions.length;
  if (!n) return SUGGEST_NONE;
  const kinds = tally(suggestions).map(t => (t.n === 1 ? t.kind : `${t.n} ${plural(bare(t.kind))}`));
  return `${n === 1 ? '1 phrase' : `${n} phrases`} suggested for redaction under ${CITE}: ${kinds.join(', ')}. ${n === 1 ? 'It was' : 'Each was'} found in this record word for word. ${NOT_COMPLETE}`;
}

// Under the model's list: what code found by its shape alone.
export const patternLine = n => `${n} found by pattern, without the model. Code can't tell a private person's from the agency's own, so tick only a private person's.`;
// The ones Agree stops for: everything the model pointed at, and a phone or Social Security number however it was found.
// Not an email address found by pattern: every email's own headers hold staff addresses, so it would stop each time.
export const mustAsk = list => (list || []).filter(s => !s.pattern || s.kind !== 'an email address');

// The label beside one tick: the phrase, what it is, and how often it appears.
export const tickLabel = s => `"${s.phrase}", ${s.kind}, ${s.count === 1 ? '1 match' : `${s.count} matches`}${s.pattern ? ', found by pattern' : ''}`;

// A first explanation for the letter, built from the kinds of the ticked phrases and never from the phrases. The clerk
// can change it. It says what the redacted text is; why releasing it would be unwarranted is the clerk's to add.
// One of each kind: "a private person's phone number and home address." A kind ticked more than once is plural, and
// the app can't tell whose each is: "the home addresses and phone number of private people."
export function explanationFor(ticked) {
  const kinds = tally(ticked);
  if (!kinds.length) return '';
  const many = kinds.some(t => t.n > 1);
  const nouns = kinds.map(t => (t.n > 1 ? plural(bare(t.kind)) : bare(t.kind)));
  const list = nouns.length === 1 ? nouns[0] : `${nouns.slice(0, -1).join(', ')} and ${nouns.at(-1)}`;
  return many ? `The redacted text is the ${list} of private people.` : `The redacted text is a private person's ${list}.`;
}

// Under a draft that withholds a whole record under KRS 61.878(1)(a), when phrases were found to take out instead.
// The decision is cited for the separation point only; its summary also faults the agency on another ground.
export const SEPARATE_HEADING = 'Or release with redactions.';
export const SEPARATE_LINE = 'KRS 61.878(4): the agency "shall separate the excepted and make the nonexcepted material available for examination." In 26-ORD-204 (Wolfe County Coroner, May 11, 2026) the Attorney General found a violation in "failing to separate any exempt material from the records per KRS 61.878(4) rather than denying the request entirely."';
export const SEPARATE_LINK = { text: '26-ORD-204 on ag.ky.gov', url: 'https://www.ag.ky.gov/Resources/orom/2026/26-ORD-204.pdf' };

// Which rows get suggestions: a page or a work item (the kinds whose text the app reads and can redact), not yet
// sent, and either marked responsive with no release decision yet, or undecided with a usable draft that releases it
// or withholds it under KRS 61.878(1)(a). rec: the ledger record. entry: its drafts entry, if any. stale: the draft is
// from another version or failed its re-check.
export function wantsSuggestions(rec, entry, { sent = false, stale = false } = {}) {
  const c = rec?.candidate;
  if (!c || sent || c.form || (c.file && !c.file.email)) return false;
  if (rec.relevance) return rec.relevance.responsive === true && !rec.disclosure;
  const d = entry?.draft;
  return !!d && !stale && d.responsive === true && (d.release === true || d.exemptionId === SUGGEST_EXEMPTION);
}

// The panel asks for at most this many rows on its own each time it opens; the rest get the button.
export const SUGGEST_AUTO_MAX = 12;

// Agree on a draft that releases (Dec 10 race: Agree sent a phone number before the row's suggestions came back).
// Agree looks for phrases first, and a release with phrases suggested and none ticked takes a second, named press.
export const RELEASE_BARE = 'Release without redacting';
export const BARE_LINE = 'Tick the phrases to take out and press Agree and redact, or press Release without redacting to send the record as it is.';
// What one Agree press does. wanted: wantsSuggestions for the row. sug: the row's suggestions state. ticked: how many
// are ticked. confirmed: the clerk has seen BARE_LINE. Returns 'redact' (agree with the ticked phrases), 'bare' (agree,
// confirmed unredacted), 'agree' (nothing suggested, or suggestions unavailable), 'ask' (ask for suggestions first),
// 'wait' (they're on their way) or 'confirm' (show the phrases and BARE_LINE). Pure.
export function agreeStep({ wanted, sug, ticked = 0, confirmed = false }) {
  if (ticked > 0) return 'redact';
  if (confirmed) return 'bare';
  if (!wanted) return 'agree';
  if (sug?.loading) return 'wait';
  if (sug?.suggestions) return mustAsk(sug.suggestions).length ? 'confirm' : 'agree';
  if (sug?.error) return 'agree';
  return 'ask';
}
