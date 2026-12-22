// The search declaration: the search record restated the way courts judge whether a search was adequate. Written as
// a Confluence page at send (src/index.js respond). Pure: reads the ledger, never changes it, so ledgerHash and the
// letter's last line are untouched. The declaration carries its own hash over its own facts.
//
// What courts ask a search description to say, quoted from official court and Attorney General sources
// (lanes/declare/CITATIONS.md has the URLs, the file hashes and the commands that found each quote):
import { createHash } from 'node:crypto';
import { ledgerHash } from './state.js';
import { hideTitles } from './phrases.js';
import { indexRecordLine } from './searchindex.js';
import { isCustodianTask } from './collect.js';
import { mailboxLines, maskEmails, MAILBOX_LIMIT } from '../mail/lines.js';
import { notSearchedLine, partialLine, lastArchive, graphLimitLines, queryWords, localDay, localStamp } from './copy.js';
import { WORK_ITEM_CAP } from '../retrieval/workitems.js';
import { dispositionLine } from './leads.js';
import { QUERY_KEYS } from '../graph/keys.js';

export const AUTHORITIES = [
  {
    cite: 'Reporters Committee for Freedom of the Press v. FBI, 877 F.3d 399 (D.C. Cir. 2017)',
    quote: 'Here, the Hardy declarations are utterly silent as to which files or record systems were examined in connection with the targeted searches and how any such searches were conducted, including, where relevant, which search terms were used to hunt within electronically stored materials',
    via: null,
    url: 'https://media.cadc.uscourts.gov/opinions/docs/2017/12/17-5042.pdf',
  },
  {
    cite: 'Oglesby v. U.S. Department of the Army, 920 F.2d 57, 68 (D.C. Cir. 1990)',
    quote: '[a] reasonably detailed affidavit, setting forth the search terms and the type of search performed, and averring that all files likely to contain responsive materials (if such records exist) were searched',
    via: 'Reporters Committee v. FBI, 877 F.3d 399',
    url: 'https://media.cadc.uscourts.gov/opinions/docs/2017/12/17-5042.pdf',
  },
  {
    cite: 'Weisberg v. DOJ, 627 F.2d 365, 371 (D.C. Cir. 1980)',
    quote: 'denote which files were searched or by whom, . . . reflect any systematic approach to document location, . . . [or] provide information specific enough to enable [a plaintiff] to challenge the procedures utilized',
    via: 'Reporters Committee v. FBI, 877 F.3d 399',
    url: 'https://media.cadc.uscourts.gov/opinions/docs/2017/12/17-5042.pdf',
  },
  {
    cite: 'Valencia-Lucena v. U.S. Coast Guard, 180 F.3d 321, 325 (D.C. Cir. 1999)',
    quote: 'this court has required agencies to make more than perfunctory searches and, indeed, to follow through on obvious leads to discover requested documents',
    via: null,
    url: 'https://media.cadc.uscourts.gov/opinions/docs/1999/06/98-5041a.txt',
  },
  {
    cite: 'City of Fort Thomas v. Cincinnati Enquirer, 406 S.W.3d 842, 848 n.3 (Ky. 2013)',
    quote: 'may also be called upon to prove that its search was adequate',
    via: 'Kentucky Attorney General, 25-ORD-272 (Sept. 25, 2025)',
    kentucky: true, // shown only on a Kentucky declaration
    url: 'https://www.ag.ky.gov/Resources/orom/2025/25-ORD-272.pdf',
  },
];

// Same canonical rule as the search record hash (docs/HASH-SPEC.md, section 2). state.js keeps its copy private.
const canonical = v => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  : JSON.stringify(v ?? null);

const GRAPH_WHERE = 'Jira work items assigned to or reported by each custodian, and the Confluence pages linked from them';
const foundBy = r => r.candidate.file ? 'custodian file' : r.candidate.workItem || r.candidate.paths?.length ? 'graph' : r.keyword ? 'keyword' : 'other';

// jurisdiction: a jurisdiction file (src/clock/schema.js); only name, law and clock.citation are read.
// due: the due date the clock gave, or null when the jurisdiction has no clock. exemptions: the catalog the letter
// cites ([{ id, citation }]); an id not in it prints as stored.
// Who ran each search (Weisberg: "which files were searched or by whom"). run.by and keywordRun.by hold the account id
// of the clerk who pressed the button, on the runs, which ledgerHash never reads. people: account id -> display name,
// looked up at send. A ledger whose runs carry no by (sent before the field existed) keeps the old wording.
const day = at => localDay(at ? String(at) : '');
const ranBy = (runs, people) => runs.some(r => people[r?.by])
  ? { by: runs.map(r => people[r.by] ? `Run by ${people[r.by]}, ${day(r.at)}` : `Run as the clerk, ${day(r.at)}`) } : {};

// The clerk confirms this in the panel before the send (attestation). It claims no oath.
export const ATTESTATION_STATEMENT = 'I ran or directed the searches this page describes, and it describes them accurately to the best of my knowledge. This is the agency\'s record of its search. It is not a sworn statement and not legal advice.';
// The persisted Teamwork Graph queries in use (src/graph/keys.js, text in cypher/queries.md): a new registration changes it.
export const QUERY_VERSION = createHash('sha256').update(canonical(QUERY_KEYS)).digest('hex').slice(0, 12);
export const RETENTION_LINE = 'Records retention: not checked. Silcrow does not check whether records from the date range were destroyed under a retention schedule before the request arrived.';
// A failure reads as a failure, never as an empty result. The panel's "press ..." advice means nothing on this page.
const failureLine = s => s.replace(/; press [^)]*\)/, ')');

// "Limitations on this search" (review F13): what bounds this search, from data the ledger already holds. Never says
// the search is complete. run: the last graph run (queries with rows, pages and errors; coverage.workItemRecords;
// via 'browser' when the graph refused the app's server). Older runs without a field just skip that line.
export function limitationLines(ledger, people = {}) {
  const l = ledger, run = l.runs?.at(-1), lines = [];
  const index = indexRecordLine(l.keywordRun?.index, 'The keyword count');
  if (!run) return ['No graph search ran, so the custodians\' work items and the pages linked from them were not searched.', ...(index ? [index] : [])];
  const queries = run.queries || [], c = run.coverage || {};
  const failed = queries.filter(q => q.errors?.length), partial = c.partial || [];
  lines.push(failed.length || partial.length
    ? `${failed.length + partial.length} graph quer${failed.length + partial.length === 1 ? 'y' : 'ies'} failed or returned only part of ${failed.length + partial.length === 1 ? 'its' : 'their'} results (listed above), so this search is incomplete.`
    : 'Every graph query answered without an error. That is not proof that every record was found: the limits below still apply.');
  const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  for (const q of failed.filter(q => q.rows > 0)) {
    const what = queryWords(q.opName, q.custodian || q.workItemKey);
    lines.push(q.errors.includes('maxPages reached')
      ? `${what}: stopped at Silcrow's limit of ${pl(q.pages, 'page', 'pages')} (${pl(q.rows, 'row', 'rows')}), so later results were not read.`
      : `${what}: ${pl(q.pages, 'page', 'pages')} (${pl(q.rows, 'row', 'rows')}) came back before the next page failed, so its results stop there.`);
  }
  if (index) lines.push(index);
  const w = c.workItemRecords;
  if (w && Number.isInteger(w.listed) && Number.isInteger(w.rest))
    lines.push(`Work items as records: only a work item whose summary shares two words with the request, or one word when it leads to a page whose title shares two, is listed, at most ${WORK_ITEM_CAP} a search. ${pl(w.listed, 'work item was', 'work items were')} listed and ${pl(w.rest, 'other work item', 'other work items')} of the custodians ${w.rest === 1 ? 'was' : 'were'} not.`);
  if (c.personPages) lines.push('Pages reached only through a person: a page a custodian created, contributed to or is mentioned in, with no work item linking it, is listed only when its title shares two words with the request. The coverage of the last search gives the number not listed.');
  lines.push(`Dates: a page counts as in the range when its last-updated date (the Teamwork Graph's lastUpdatedAt) falls from ${l.scope.from} to ${l.scope.to}, so a page created in the range and edited after ${l.scope.to} is left out. A work item is left out when it was created after the range or last updated before it.`);
  const graphAs = people[run.by] || 'the clerk';
  const kwAs = l.keywordRun ? people[l.keywordRun.by] || 'the clerk' : null;
  lines.push(`Account: the graph search ran as ${graphAs}${run.via === 'browser' ? ", from that person's browser, because the Teamwork Graph refused the app's server" : ''}${kwAs ? `, and the keyword search as ${kwAs}` : ''}. Each search sees only what that account can open.`);
  return lines;
}

// attestation: { name, role, at } from the clerk's confirmation, or null. leads: leadsOf(ledger, blindSpot) from
// src/ledger/leads.js, with dispositions. siteUrl: the Jira site, for links to the custodian tasks.
export function declarationFacts(ledger, { jurisdiction, due = null, sentOn, exemptions = [], people = {}, attestation = null, leads = [], siteUrl = '' }) {
  if (!jurisdiction?.name || !jurisdiction?.clock?.citation) throw new Error('A declaration names the jurisdiction and its statute.');
  const l = maskEmails(hideTitles(ledger)(ledger)), recs = Object.values(l.records || {}), last = l.runs?.at(-1)?.coverage;
  const count = by => recs.filter(r => foundBy(r) === by).length;
  const tasks = (l.collectionTasks || []).filter(isCustodianTask);
  const where = [GRAPH_WHERE, last?.personPages ? 'Confluence pages the custodians created, contributed to or are mentioned in' : null, last?.forms ? 'whiteboards and databases the custodians created or contributed to' : null,
    last?.mail && !last.mail.failed ? "the agency's connected mail archive" : null].filter(Boolean).join('; ');
  const graphBy = ranBy(l.runs || [], people);
  const methods = [
    ...(l.runs?.length ? [{ method: graphBy.by ? 'Teamwork Graph search' : 'Teamwork Graph search, run as the clerk', when: l.runs.map(r => r.at), where,
      terms: `custodians and the date range ${l.scope.from} to ${l.scope.to}`, found: count('graph'),
      errors: l.runs.at(-1).queries?.flatMap(q => q.errors || []).length || 0, ...graphBy }] : []),
    ...(l.keywordRun ? [{ method: 'Keyword search of Confluence', when: [l.keywordRun.at], where: 'every Confluence page the clerk can open',
      terms: l.keywordRun.cql, found: l.keywordRun.hits, errors: 0, ...ranBy([l.keywordRun], people) }] : []),
    ...(l.keywordRun?.index?.read ? [{ method: "Pages read directly, because Confluence's search didn't list them yet", when: [l.keywordRun.at], where: `${l.keywordRun.index.read} pages Silcrow's Build made`,
      terms: `every word of "${l.scope.keywordPhrase}"`, found: l.keywordRun.index.direct || 0, errors: 0, ...ranBy([l.keywordRun], people) }] : []),
    ...tasks.map(t => ({ method: 'Custodian asked to check email, shared drives and paper files', when: [t.askedAt, t.answeredAt || null],
      where: `${t.custodian.name}, work item ${t.issueKey}`, terms: l.scope.keywordPhrase || 'the request', by: [`Searched by ${t.custodian.name}`],
      found: recs.filter(r => r.candidate.file?.taskKey === t.issueKey).length,
      answer: t.status === 'answered' ? t.answer : t.closed ? `closed: ${t.closed.reason}` : 'no answer', errors: 0 })),
    ...(lastArchive(l.runs).length ? [{ method: "Older records system, through Silcrow's graph connector", when: [l.runs.at(-1).at],
      where: 'the older records system', terms: 'the requester\'s words', found: lastArchive(l.runs).length, errors: 0 }] : []),
  ];
  const unreadable = (last?.unreadable || []).reduce((n, u) => n + (u.count || 0), 0);
  const mailOn = last?.mail && !last.mail.failed;
  const notSearched = [
    ...(l.runs?.length ? [] : ["Custodians' Jira work items and the pages linked from them: the Teamwork Graph search did not run."]),
    ...(l.keywordRun ? [] : ["Confluence, by the requester's words: the keyword search did not run."]),
    ...(l.runs?.length && !last?.forms ? ['Whiteboards and databases: their graph queries did not run on the last search.'] : []),
    ...(unreadable ? [`${unreadable} linked record${unreadable === 1 ? '' : 's'}, linked from ${last.unreadable.map(u => u.workItemKey).join(', ')}: the clerk's account can't open ${unreadable === 1 ? 'it' : 'them'} (restricted or deleted), so the graph withheld ${unreadable === 1 ? 'it' : 'them'}.`] : []),
    tasks.length ? `Email${mailOn ? ' outside the connected archive' : ''}, shared drives and paper files: Silcrow can't reach them, so the custodians listed under "Custodians notified" were asked to search them.`
      : `Email${mailOn ? ' outside the connected archive' : ''}, shared drives and paper files: Silcrow can't reach them${mailOn ? '' : ' (no mail archive is connected)'}, and no custodian was asked.`,
    ...mailboxLines(l).map(m => `Mailbox ${m.text}`), ...(mailboxLines(l).some(m => m.read) ? [MAILBOX_LIMIT] : []),
    ...graphLimitLines(last?.limits),
    RETENTION_LINE,
  ];
  const failures = l.runs?.length ? [...new Set([...(last?.notSearched || []).map(notSearchedLine), ...(last?.partial || []).map(partialLine)])].map(failureLine) : [];
  const notified = tasks.map(t => ({ name: t.custodian.name, key: t.issueKey, url: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/browse/${t.issueKey}` : null,
    asked: t.askedAt, due: t.due, status: t.status === 'answered' ? `answered ${t.answeredAt}${t.answer === 'nothing further' ? ': nothing further' : ': see the comment on the work item'}` : t.closed ? `closed by the clerk: ${t.closed.reason.replace(/[.\s]+$/, '')}` : 'no answer' }));
  const cite = id => exemptions.find(e => e.id === id)?.citation || id;
  // The withholding index (Vaughn v. Rosen, 484 F.2d 820 (D.C. Cir. 1973)): one row per record withheld in full or in
  // part. reviewer: who set the decision (decidedBy, outside the hash). Federal requests add foreseeable harm
  // (5 U.S.C. 552(a)(8)(A)(i)): the clerk's statement from the panel (ledger.foreseeableHarm, outside the hash), or
  // where the clerk stated it when there is none.
  const federal = jurisdiction.exemptions === 'foia';
  const withheldIndex = Object.values(l.records || {}).filter(r => r.relevance?.responsive && r.disclosure && !r.disclosure.byHand && (!r.disclosure.release || r.disclosure.redactions?.length))
    .map(r => ({ id: r.candidate.pageAri, title: r.candidate.title, exemption: cite(r.disclosure.exemptionId), reason: r.disclosure.explanation || '',
      released: r.disclosure.release ? `Released in part: ${r.disclosure.redactions.length} passage${r.disclosure.redactions.length === 1 ? '' : 's'} redacted, the rest released` : 'Withheld in full; no part released',
      reviewer: people[l.decidedBy?.[r.candidate.pageAri]] || (l.decidedBy?.[r.candidate.pageAri] ? 'the clerk' : 'not recorded'),
      ...(federal ? { foreseeableHarm: l.foreseeableHarm?.[r.candidate.pageAri] || 'Stated in the reason, if at all; Silcrow keeps no separate field' } : {}) }))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const responsive = recs.filter(r => r.relevance?.responsive);
  return {
    requestKey: l.requestKey,
    jurisdiction: { name: jurisdiction.name, law: jurisdiction.law || null, statute: jurisdiction.clock.citation },
    dates: { received: l.received, due, sent: sentOn },
    custodians: l.scope.custodians.map(c => c.name ?? c),
    terms: { phrase: l.scope.keywordPhrase || null, from: l.scope.from, to: l.scope.to },
    methods,
    notSearched,
    failures,
    limitations: limitationLines(l, people),
    notified,
    leads: leads.map(x => ({ id: x.id, kind: x.kind, label: x.label, via: x.via, disposition: x.disposition ? dispositionLine(x.disposition) : 'No disposition',
      ...(x.disposition ? { by: people[x.disposition.by] || 'the clerk', at: day(x.disposition.at) } : {}) })),
    queryVersion: QUERY_VERSION,
    withheldIndex,
    attestation: attestation ? { name: attestation.name || 'the clerk', role: attestation.role || null, date: day(attestation.at), statement: attestation.statement || ATTESTATION_STATEMENT } : null,
    results: {
      found: recs.length, foundBy: { graph: count('graph'), keyword: count('keyword'), file: count('custodian file') },
      notResponsive: recs.filter(r => r.relevance && !r.relevance.responsive).length,
      released: responsive.filter(r => r.disclosure?.release).length,
      withheld: responsive.filter(r => r.disclosure && !r.disclosure.release).map(r => ({ title: r.candidate.title, under: cite(r.disclosure.exemptionId) })),
      redacted: responsive.filter(r => r.disclosure?.redactions?.length).map(r => ({ title: r.candidate.title, under: cite(r.disclosure.exemptionId) })),
    },
    searchRecordHash: ledgerHash(ledger),
  };
}

export const declarationHash = facts => createHash('sha256').update(canonical(facts)).digest('hex');
export const declarationTitle = (issueKey, iso) => `Search declaration ${issueKey}, ${localStamp(iso)}`;
export const declarationLetterLine = url => `How the agency searched (search declaration): ${url}`;
// The public log's exhibit shows the letter; the declaration and the withholding index stay off the public log.
export const withoutDeclarationLine = letter => String(letter).split('\n').filter(l => !l.startsWith('How the agency searched (search declaration): ')).join('\n');

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const p = s => `<p>${esc(s)}</p>`;
const ul = xs => `<ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const link = (url, text) => url ? `<a href="${esc(url)}">${esc(text)}</a>` : esc(text);
const table = (head, rows) => `<table><tbody><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

export const foundLine = r => `${r.found} ${r.found === 1 ? 'record' : 'records'} found (graph ${r.foundBy.graph}, keyword ${r.foundBy.keyword}, custodian files ${r.foundBy.file}). ${r.notResponsive} not responsive. ${r.released} released. ${r.withheld.length} withheld.`;

// Confluence storage format. Every line comes from facts, so the hash printed at the foot covers what the page says.
export function renderDeclaration(facts, { agency }) {
  const f = facts, r = f.results, hash = declarationHash(f);
  return [
    `<h2>Search declaration for ${esc(f.requestKey)}</h2>`,
    p(`${agency}. ${f.jurisdiction.name}${f.jurisdiction.law ? `, ${f.jurisdiction.law}` : ''}. Received ${f.dates.received}. ${f.dates.due ? `Due ${f.dates.due} under ${f.jurisdiction.statute}` : `Deadline under ${f.jurisdiction.statute}: no due date computed`}. Sent ${f.dates.sent}.`),
    p('This page sets out how the agency searched for the records requested: who was searched, with which terms, where, by which methods, what each method found, and what was not searched and why. Silcrow wrote it from the stored search record when the response was sent. The clerk made every decision; no model decided or sent anything.'),
    '<h3>Who was searched</h3>', p(f.custodians.length ? f.custodians.join(', ') : 'No custodian was named; the keyword search covered every page the clerk can open.'),
    '<h3>Search terms and dates</h3>', p(`Requester's words: ${f.terms.phrase || 'none given'}. Records dated ${f.terms.from} to ${f.terms.to}.`),
    '<h3>Methods, locations and what each found</h3>',
    table(['Method', 'Who ran it', 'When', 'Where', 'Terms', 'Found', 'Errors'], f.methods.map(m => [m.method, (m.by || []).join('; '), m.when.filter(Boolean).join(', '), m.where, m.terms, `${m.found}${m.answer ? ` (answer: ${m.answer})` : ''}`, m.errors])),
    p(`Graph queries: Silcrow's persisted Teamwork Graph queries, query set ${f.queryVersion} (the query text is published with the app's source).`),
    '<h3>Searches that failed or came back incomplete</h3>',
    f.failures.length ? ul(f.failures) : p(f.methods.length ? 'None. Every graph query answered without an error.' : 'No search ran.'),
    ...(f.limitations ? ['<h3>Limitations on this search</h3>', ul(f.limitations)] : []),
    '<h3>Not searched, and why</h3>', ul(f.notSearched),
    p('An empty result is not proof that no records exist.'),
    ...(f.notified.length ? ['<h3>Custodians notified</h3>',
      `<ul>${f.notified.map(n => `<li>${esc(n.name)}: asked ${esc(n.asked)} through work item ${link(n.url, n.key)}, due ${esc(n.due)}; ${esc(n.status)}.</li>`).join('')}</ul>`] : []),
    '<h3>Leads the graph surfaced</h3>',
    f.leads.length ? table(['Lead', 'How the graph surfaced it', 'Disposition', 'By', 'Date'], f.leads.map(x => [x.label, x.via, x.disposition, x.by || '', x.at || '']))
      : p('None. Every person the graph connected to the records was in the scope, and every linked page opened.'),
    '<h3>Outcome</h3>',
    p(foundLine(r)),
    ...(r.withheld.length ? [ul(r.withheld.map(w => `Withheld: ${w.title}, under ${w.under}`))] : []),
    ...(r.redacted.length ? [ul(r.redacted.map(w => `Released with redactions: ${w.title}, under ${w.under}`))] : []),
    '<h3>Withholding index</h3>',
    f.withheldIndex.length ? table(['Record', 'Exemption', 'Reason', 'What was released', 'Reviewer', ...(f.withheldIndex[0].foreseeableHarm ? ['Foreseeable harm'] : [])],
      f.withheldIndex.map(w => [w.title, w.exemption, w.reason, w.released, w.reviewer, ...(w.foreseeableHarm ? [w.foreseeableHarm] : [])])) : p('Nothing was withheld or redacted.'),
    '<h3>Why a search is described this way</h3>',
    ul(AUTHORITIES.filter(a => !a.kentucky || /^KRS /.test(f.jurisdiction.statute)).map(a => `${a.cite}: "${a.quote}."${a.via ? ` Quoted in ${a.via}.` : ''} ${a.url}`)),
    '<h3>Attestation</h3>',
    f.attestation ? p(`"${f.attestation.statement}" Confirmed in Silcrow by ${f.attestation.name}${f.attestation.role ? `, ${f.attestation.role}` : ''}, on ${f.attestation.date}.`)
      : p('Not attested: the response was sent before Silcrow asked the clerk to confirm this page.'),
    p(`Search record hash (the letter's last line): ${f.searchRecordHash}`),
    p(`Declaration hash (SHA-256 of this page's facts, canonical JSON as in Silcrow's HASH-SPEC section 2): ${hash}`),
  ].join('');
}
