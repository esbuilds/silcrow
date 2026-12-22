// The open exhibit: one finished request the seeder created, shown in full on the public log page.
// Pure. Built by whitelist (EXHIBIT_SHAPE): anything not listed is dropped, so redaction phrases, the
// requester's text, collection notes and the custodian's comments never reach a logged-out visitor.
// Only a request the seeder created qualifies, decided from the stored seed state, never from input.
import { recordsHeading, recordPathLines, coverageLines, recordOrder } from './copy.js';
import { publicRow } from './publiclog.js';
import { exemptionById } from './exemptions.js';
import { hideTitles } from './phrases.js';
import { lawOf } from '../clock/law.js';
import { isEmail, mailboxCoverage } from '../mail/lines.js';

const citationOf = id => exemptionById(id)?.citation ?? null;

// A `true` keeps the value. An array holds the shape of each element. An object keeps its listed keys only.
export const EXHIBIT_SHAPE = {
  key: true, received: true, due: true, jurisdiction: true, heading: true,
  records: [{
    title: true, found: true, paths: true,
    relevance: { responsive: true }, // the clerk's typed reason stays private (a fresh test site run, Dec 5)
    disclosure: { outcome: true, citation: true, explanation: true },
  }],
  coverage: true, letter: true, hash: true,
};

export function keepListed(value, shape) {
  if (shape === true) return value === undefined ? null : value;
  if (value === null || typeof value !== 'object') return null;
  if (Array.isArray(shape)) return (Array.isArray(value) ? value : []).map(v => keepListed(v, shape[0]));
  return Object.fromEntries(Object.keys(shape).map(k => [k, keepListed(value[k], shape[k])]));
}

// An email from a custodian's mailbox is named to a signed-out reader only when it was released, since the letter
// then names it too. Its path, which can quote another email's subject, is one plain line.
const EMAIL_UNNAMED = "An email in a custodian's mailbox, not released and not named here";
const EMAIL_PATH = ["In a mailbox file on a custodian's task"];

// Redaction phrases are dropped here: the outcome says "Release with redactions" and the citation says why.
const outcome = d => !d.release ? 'Withhold' : d.redactions?.length ? 'Release with redactions' : 'Release';
const found = r => r.candidate.workItem ? ['graph', 'work item'] : r.candidate.file ? ['file'] : [r.candidate.paths?.length ? 'graph' : null, r.keyword ? 'keyword' : null].filter(Boolean);

function records(ledger) {
  // Responsive records first (what was released or withheld), then the rest, each in the panel's order.
  const order = recordOrder(ledger.records, []);
  const first = order.filter(a => ledger.records[a].relevance?.responsive);
  return [...first, ...order.filter(a => !first.includes(a))].map(ari => {
    const r = ledger.records[ari], d = r.disclosure;
    return {
      title: isEmail(r.candidate) && !r.disclosure?.release ? EMAIL_UNNAMED : r.candidate.title,
      found: found(r),
      paths: isEmail(r.candidate) ? EMAIL_PATH : recordPathLines(r.candidate),
      relevance: r.relevance ? { responsive: r.relevance.responsive === true, reason: r.relevance.reason } : null,
      disclosure: d ? { outcome: outcome(d), citation: citationOf(d.exemptionId), explanation: d.explanation ?? null } : null,
    };
  });
}

// Every string of the exhibit through scrub, not just the path lines: the coverage box names the custodian too
// (a fresh test site, Dec 7: "Jira lists 30 work items assigned to or reported by the builder.").
export const scrubAll = (v, scrub) => typeof v === 'string' ? scrub(v)
  : Array.isArray(v) ? v.map(x => scrubAll(x, scrub))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubAll(x, scrub)]))
  : v;

// The coverage box as a signed-out reader sees it: "you" means the clerk who ran the search, and the line about
// the clerk's own Jira cap (a real site's work items) says nothing to that reader. Applied on the way out, so an
// exhibit stored before this wording (the second demo site REC-4, Nov 27) reads right without a new send.
export const publicCoverage = lines => lines
  .filter(l => !/so the graph result was not compared with Jira/.test(l))
  .map(l => l.replace(/^Searched as you\./, 'Searched as the clerk who ran it.').replace(/ read as you\./g, ' read as the clerk.'));

// The requester's private status link (src/ledger/letter.js) stays off the public page: its token opens that
// request's status without signing in. Applied at send and again on the way out, so an exhibit stored with the
// line (the video site REC-75, a test site REC-1, Dec 21) loses it without a new send.
export const publicLetter = s => typeof s === 'string' ? s.split('\n').filter(l => !/^Track this request without signing in:/.test(l.trim())).join('\n').replace(/\n{3,}/g, '\n\n') : s;

// ledger: a ledger with `responded` set (the send has finished). letter: the text the requester received.
export function buildExhibit(ledger, { letter, scrub = s => s }) {
  const row = publicRow(ledger);
  const last = ledger.runs.at(-1);
  return scrubAll(keepListed({
    key: ledger.requestKey, received: ledger.received, due: row.due, ...(row.jurisdiction ? { jurisdiction: row.jurisdiction } : {}),
    heading: recordsHeading(Object.values(ledger.records)),
    records: records(hideTitles(ledger)(ledger)),
    coverage: last ? mailboxCoverage(coverageLines(last.coverage), ledger).map(lawOf(ledger).localize).map(l => l.replace(' Track them as collection tasks below.', '')) : ['No graph search ran.'],
    letter: publicLetter(letter),
    hash: row.hash, // the same 16 characters as this request's row in the public log
  }, EXHIBIT_SHAPE), scrub);
}

// seed: the stored seed state (src/seed/seeder.js). True only for a request the seeder filed.
export function isSeededRequest(seed, requestKey) {
  if (!seed || !requestKey) return false;
  return seed.sampleRequestKey === requestKey || (seed.moreSamples || []).includes(requestKey);
}

// Real people's names out of the public page. On a site without the demo accounts, a real person stands in for the
// fictional custodians (src/setup/plan.js mapPeople), so path lines would carry their display name (a fresh test site, Dec 5:
// "the builder (assigned, reported), PWIT-3"). Every name the seed recorded that isn't one of the corpus's fictional people
// becomes "a staff member". fictional: the corpus's people, passed in by the caller.
export function nameScrubber(seed, fictional = []) {
  const keep = new Set(fictional);
  const real = [...new Set(Object.values(seed?.names || {}))].filter(n => n && !keep.has(n)).sort((a, b) => b.length - a.length);
  if (!real.length) return s => s;
  const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${real.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  return s => (typeof s === 'string' ? s.replace(re, 'a staff member') : s);
}

// The exhibit for a send, or null when the request was not created by the seeder.
export function exhibitFor(seed, ledger, letter, fictional = []) {
  if (!ledger?.responded || !isSeededRequest(seed, ledger.requestKey)) return null;
  return buildExhibit(ledger, { letter, scrub: nameScrubber(seed, fictional) });
}
