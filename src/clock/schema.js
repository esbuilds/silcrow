// The shape of one jurisdiction file, src/clock/jurisdictions/<id>.json, and a validator for it. Every lane that
// writes jurisdiction data imports this; nobody redefines it. The engine (src/clock/engine.js) reads exactly these
// fields. Pure: no Forge, no I/O.
//
// A state with nothing official to quote gets a stub, so the picker lists it as not built with the reason:
//   { id, name, law, unbuilt: '<why, for LIMITS>', rules: [] }   (rules may hold unverified candidates)
// The engine counts nothing for a stub, and src/clock/law.js shows none of its text.
//
// A state whose rule changed on a date lists its versions, oldest first, and has no clock of its own:
//   { id, name, law, rules: [], versions: [{ through: 'YYYY-MM-DD', applies, ...the fields below }, { from, applies, ... }] }
// Each version is a full rule with its own quotes. The first has no from, the last no through, and each from is the day
// after the through before it. applies is the sentence the panel shows about which rule applied. ruleOn (engine.js)
// picks one by the date the request was received.
//
// {
//   id: 'us-federal'                 lowercase; a state is its USPS code ('pa', 'tx'), federal is 'us-federal'
//   name: 'Federal (FOIA)'           shown in the jurisdiction picker
//   law: 'Freedom of Information Act, 5 U.S.C. 552'
//   delegate?: 'ky'                  Kentucky only: the engine calls the frozen src/clock/kentucky.js
//   clock: {
//     count: 20 | null               null only when unit is 'none'
//     unit: 'business' | 'working' | 'calendar' | 'none'
//                                    business and working both skip weekends and the holiday table;
//                                    'none' is "promptly" or "a reasonable time": no due date is computed
//     words: '20' | 'five' | 'promptly'   the count as the statute says it ('promptly' for unit none)
//     unitWords: 'working days'      the unit as the statute says it ('' for unit none)
//     rollForward?: true             calendar unit only: a due date on a closed day moves to the next open day
//     kind?: 'fixed' | 'conditional' | 'presumptive'   default fixed. Only a fixed clock gets a counted due date;
//                                    the others show condition and the quote, never a date
//     condition?: string             for conditional or presumptive: when the count applies, in the statute's words
//     citation: '5 U.S.C. 552(a)(6)(A)(i)'
//     requires: 'decide-and-notify' | 'produce' | 'acknowledge'   what must happen by the due date
//   }
//   receipt: {
//     afterHoursNextDay: boolean     after-hours receipt moves day zero to the next open day
//     closedDayMovesDayZero: boolean receipt on a weekend or holiday moves day zero to the next open day
//     receiptIsDayOne?: true         the day zero above is itself the first day counted (New York). Business or working
//                                    units only, with both flags true, so the first day is always an open one
//     citation, note                 where the rule comes from; what the clerk should know
//   }
//   holidays: {                      ignored when delegate is set
//     fixed: [{ name, month, day, observed? }]      shifted by its own observed, else the jurisdiction's
//     nth: [{ name, month, weekday (0 = Sunday), n (1-based; -1 = last), offset? }]
//                                    offset in days: the day after Thanksgiving is { month: 11, weekday: 4, n: 4, offset: 1 }
//     easter: [{ name, offset }]     days from Easter Sunday: Good Friday is offset -2
//       every fixed, nth and easter entry may also carry from and to (years, inclusive) and
//       years: 'all' | 'even' | 'odd' (even-year Election Day)
//     observed: { saturday: -1 | 0, sunday: 1 | 0 } days to move a fixed holiday that falls on a weekend
//     published: ['YYYY-MM-DD']                     one-off closures the statute counts, each from an official list
//     words?: 'federal legal public holidays'       how the public log names the skipped days
//     citation, note
//   }
//   extension: { count: number | null, unit, citation, conditions, notice }
//   tolls?: ['information' | 'fees']  pauses the law allows (federal FOIA 552(a)(6)(A)(ii)); the clerk enters the days
//   events?: [{                      other clocks the law sets (acknowledge, delay notice, deemed denial, referral), shown
//     kind, words, citation, rule   as lines beside the main clock and never counted; rule is the id of the verified
//   }]                               rule that quotes it
//   exemptions: 'ky' | 'foia' | 'pa' | null  the exemption catalog drafts and letters cite (src/ledger/exemptions.js)
//   text?: {                         optional sentences for letters and screens (src/clock/law.js); each repeats a verified
//     appeal?, separation?,          rule's words. Missing: the line is left out, never guessed.
//     recordCite?, recordPhrase?, agencyWho?, draftPlace?, draftPresumption?
//   }
//   kentuckyOnly?: true              shows the Kentucky-only panels (AG rulings strip, county map, statewide)
//   rules: [{                        every rule the clock relies on; all must be verified or there is no clock
//     id: 'clock' | 'receipt' | 'holidays' | 'extension' | string
//     citation: string
//     quote: string                  the exact sentence, word for word, as on the official page
//     urls: [string]                 official sources; the quote must be found at every one
//     status: 'verified' | 'unverified'   written only by eval/jurisdictions/verify.mjs
//     checked: null | { at, results: [{ url, found, sha256 | error }] }
//   }]
// }

export const UNITS = ['business', 'working', 'calendar', 'none'];
export const CLOCK_KINDS = ['fixed', 'conditional', 'presumptive'];
export const REQUIRES = ['decide-and-notify', 'produce', 'acknowledge'];
export const EXEMPTION_CATALOGS = ['ky', 'foia', 'pa', null];
export const STATUSES = ['verified', 'unverified'];

const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const str = v => typeof v === 'string' && v.trim().length > 0;

// Returns a list of problems, empty when the file is valid. A valid file can still be unverified.
export function validateJurisdiction(j) {
  const e = [];
  if (!j || typeof j !== 'object') return ['not an object'];
  if (j.unbuilt !== undefined) {
    if (!/^[a-z][a-z0-9-]*$/.test(j.id || '')) e.push('id: lowercase letters, digits and hyphens');
    if (!str(j.name) || !str(j.unbuilt)) e.push('stub: name and unbuilt (the reason) are required');
    if (!Array.isArray(j.rules) || j.rules.some(r => r.status === 'verified')) e.push('stub: rules is a list, and none is verified (a verified file is a full file)');
    return e;
  }
  if (j.versions !== undefined) {
    if (!Array.isArray(j.versions) || j.versions.length < 2) return ['versions: two or more, oldest first'];
    if (j.clock || j.holidays || j.extension || !Array.isArray(j.rules) || j.rules.length) e.push('versions: the file itself has no clock, holidays, extension or rules');
    j.versions.forEach((v, i) => {
      const prev = j.versions[i - 1], last = i === j.versions.length - 1;
      const next = prev && isDate(prev.through) ? new Date(Date.parse(`${prev.through}T00:00:00Z`) + 864e5).toISOString().slice(0, 10) : null;
      if (i ? !next || v.from !== next : v.from !== undefined) e.push(`versions[${i}].from: ${i ? 'the day after the version before ends' : 'none on the first'}`);
      if (last ? v.through !== undefined : !isDate(v.through)) e.push(`versions[${i}].through: ${last ? 'none on the last' : 'a date'}`);
      if (!str(v.applies)) e.push(`versions[${i}].applies: the sentence that says which rule applied`);
      e.push(...validateJurisdiction({ ...v, id: j.id, name: j.name, law: j.law, versions: undefined }).map(x => `versions[${i}].${x}`));
    });
    return e;
  }
  if (!/^[a-z][a-z0-9-]*$/.test(j.id || '')) e.push('id: lowercase letters, digits and hyphens');
  if (!str(j.name)) e.push('name: required');
  if (!str(j.law)) e.push('law: required');
  if (j.delegate !== undefined && j.delegate !== 'ky') e.push("delegate: only 'ky'");
  const c = j.clock || {};
  if (!UNITS.includes(c.unit)) e.push(`clock.unit: one of ${UNITS.join(', ')}`);
  if (c.unit === 'none' ? c.count != null : !(Number.isInteger(c.count) && c.count > 0)) e.push('clock.count: a positive integer, or null when unit is none');
  if (!str(c.words)) e.push('clock.words: required');
  if (c.unit !== 'none' && !str(c.unitWords)) e.push('clock.unitWords: required unless unit is none');
  if (c.rollForward !== undefined && c.unit !== 'calendar') e.push('clock.rollForward: calendar unit only');
  if (!str(c.citation)) e.push('clock.citation: required');
  if (c.kind !== undefined && !CLOCK_KINDS.includes(c.kind)) e.push(`clock.kind: one of ${CLOCK_KINDS.join(', ')}`);
  if (c.kind && c.kind !== 'fixed' && !str(c.condition)) e.push('clock.condition: required for a conditional or presumptive clock');
  for (const ev of j.events || []) if (!str(ev.kind) || !str(ev.words) || !str(ev.citation) || !(j.rules || []).some(r => r.id === ev.rule)) e.push(`events: kind, words, citation and a rule id that exists (${JSON.stringify(ev)})`);
  if (!REQUIRES.includes(c.requires)) e.push(`clock.requires: one of ${REQUIRES.join(', ')}`);
  const r = j.receipt || {};
  if (typeof r.afterHoursNextDay !== 'boolean' || typeof r.closedDayMovesDayZero !== 'boolean') e.push('receipt: afterHoursNextDay and closedDayMovesDayZero are booleans');
  if (r.receiptIsDayOne !== undefined && !(r.receiptIsDayOne === true && r.afterHoursNextDay && r.closedDayMovesDayZero && ['business', 'working'].includes(c.unit))) e.push('receipt.receiptIsDayOne: true only, with both flags true and a business or working unit');
  if (!j.delegate) {
    const h = j.holidays || {};
    const obsOk = o => !o || ([0, -1].includes(o.saturday ?? 0) && [0, 1].includes(o.sunday ?? 0));
    const yearsOk = f => (f.from == null || Number.isInteger(f.from)) && (f.to == null || Number.isInteger(f.to)) && [undefined, 'all', 'even', 'odd'].includes(f.years);
    for (const f of h.fixed || []) if (!str(f.name) || !(f.month >= 1 && f.month <= 12) || !(f.day >= 1 && f.day <= 31) || !obsOk(f.observed) || !yearsOk(f)) e.push(`holidays.fixed: bad entry ${JSON.stringify(f)}`);
    for (const f of h.nth || []) if (!str(f.name) || !(f.month >= 1 && f.month <= 12) || !(f.weekday >= 0 && f.weekday <= 6) || ![1, 2, 3, 4, 5, -1].includes(f.n) || !(f.offset == null || Number.isInteger(f.offset)) || !yearsOk(f)) e.push(`holidays.nth: bad entry ${JSON.stringify(f)}`);
    for (const f of h.easter || []) if (!str(f.name) || !Number.isInteger(f.offset) || !yearsOk(f)) e.push(`holidays.easter: bad entry ${JSON.stringify(f)}`);
    if (!obsOk(h.observed)) e.push('holidays.observed: saturday 0 or -1, sunday 0 or 1');
    for (const d of h.published || []) if (!isDate(d)) e.push(`holidays.published: bad date ${d}`);
  }
  const x = j.extension;
  if (x && x.count != null && !(Number.isInteger(x.count) && x.count > 0 && UNITS.includes(x.unit) && x.unit !== 'none')) e.push('extension: count is a positive integer with a unit');
  if (j.text !== undefined && (typeof j.text !== 'object' || Object.values(j.text).some(v => !str(v)))) e.push('text: an object of non-empty strings');
  if (j.tolls !== undefined && !(Array.isArray(j.tolls) && j.tolls.every(t => ['information', 'fees'].includes(t)))) e.push("tolls: 'information' and 'fees' only");
  if (!EXEMPTION_CATALOGS.includes(j.exemptions ?? null)) e.push(`exemptions: one of ky, foia, pa or null`);
  if (!Array.isArray(j.rules) || !j.rules.length) e.push('rules: at least one');
  const ids = new Set();
  for (const rule of j.rules || []) {
    if (!str(rule.id) || ids.has(rule.id)) e.push(`rules: missing or repeated id ${rule.id}`);
    ids.add(rule.id);
    if (!str(rule.citation) || !str(rule.quote)) e.push(`rules.${rule.id}: citation and quote required`);
    if (!Array.isArray(rule.urls) || !rule.urls.length || !rule.urls.every(u => /^https:\/\//.test(u))) e.push(`rules.${rule.id}: urls, https only`);
    if (!STATUSES.includes(rule.status)) e.push(`rules.${rule.id}: status verified or unverified`);
  }
  if (c.unit !== 'none' && !ids.has('clock')) e.push("rules: a 'clock' rule quoting the deadline");
  return e;
}
