// The production log: a Confluence page (storage format) that records the whole search.
import { exemptionById } from './exemptions.js';
import { ledgerHash } from './state.js';
import { hideTitles } from './phrases.js';
import { carriedLine } from './decided.js';
import { coverageLines, recordPathLines, byHandKind, localDate, lastArchive, ARCHIVE_NOTE, archiveLine, versionLine, versionSentLine, blindSpotRecordLine } from './copy.js';
import { delayNoticeText } from './delaynotice.js';
import { isCustodianTask } from './collect.js';
import { mailboxLines, maskEmails, mailboxCoverage } from '../mail/lines.js';
import { dueOf, lawOf } from '../clock/law.js';
import { indexRecordLine } from './searchindex.js';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const p = s => `<p>${esc(s)}</p>`;
const row = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const table = (head, rows) => `<table><tbody><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.join('')}</tbody></table>`;

// redacted: pageAri -> passages replaced in the file that was sent. Counts only; the phrases stay on the ledger.
// "Who worked on this?" (src/retrieval/people.js): the queries traced from the keyword hits, each person
// with the work items that connect them, and whether the clerk added them to the scope.
function suggestionsSection(l) {
  const g = l.suggestions;
  if (!g) return [];
  const now = new Set(l.scope.custodians.map(c => c.accountId));
  const status = p => p.inScope ? 'Already in the scope' : now.has(p.accountId) ? 'Added to the scope by the clerk' : 'Not added';
  return [
    '<h3>People connected to the keyword hits</h3>',
    p(`Traced ${g.at}: ${g.traced} of ${g.hits} keyword hits. A suggestion is not a scope; only the clerk adds a custodian.`),
    table(['Query', 'Page', 'Rows', 'Errors'], g.queries.map(q => row([esc(q.opName), esc(q.page), esc(q.rows), esc((q.errors || []).join(', '))]))),
    table(['Person', 'Connected through', 'Keyword hits', 'Clerk'], g.people.map(x => row([
      esc(x.name), esc(x.workItems.map(w => `${w.key} (${w.relations.join(', ')})`).join(', ')), esc(x.hits), esc(status(x))]))),
    g.unlinked.length ? p(`No work item links: ${g.unlinked.join('; ')}.`) : '',
    g.untraced.length ? p(`Not traced, a query failed: ${g.untraced.join('; ')}.`) : '',
    g.unreadable ? p(`${g.unreadable} linked work item${g.unreadable === 1 ? '' : 's'} the clerk cannot open; the people on ${g.unreadable === 1 ? 'it' : 'them'} are not named.`) : '',
    g.unnamed ? p(`${g.unnamed} connected account${g.unnamed === 1 ? '' : 's'} could not be looked up as a person and ${g.unnamed === 1 ? 'is' : 'are'} not named.`) : '',
  ];
}

// Custodians asked to check email, shared drives and paper (src/ledger/collect.js): their full comment
// and the clerk's note, which the letter shortens.
function custodiansSection(l) {
  const ts = l.collectionTasks.filter(isCustodianTask);
  if (!ts.length) return [];
  const state = t => t.status === 'answered' ? `Answered ${t.answeredAt}${t.answer === 'nothing further' ? ': Nothing further' : ''}` : 'No answer';
  return [
    '<h3>Custodians asked</h3>',
    table(['Custodian', 'Work item', 'Asked', 'Due', 'Status', 'Their comment', 'Clerk\'s note'], ts.map(t => row([
      esc(t.custodian.name), esc(t.issueKey), esc(t.askedAt), esc(t.due), esc(state(t)), esc(t.note || ''), esc(t.closed ? `${t.closed.reason} (${t.closed.at})` : ''),
    ]))),
    ...mailboxLines(l).map(m => p(`Mailbox ${m.text}`)),
  ];
}

// "Edited after receipt" (src/ledger/versions.js): each page that changed or was created after receipt, and the
// version sent when it was released. versions: pageAri -> facts from the pageVersions resolver.
function versionsSection(l, versions, sent) {
  const rows = Object.values(l.records).filter(r => versionLine(versions?.[r.candidate.pageAri], l.received));
  if (!rows.length) return [];
  return ['<h3>Pages edited after receipt</h3>', ...rows.map(r => {
    const a = r.candidate.pageAri, f = sent[a];
    return p(`${r.candidate.title}. ${versionLine(versions[a], l.received)}${f?.version ? ` ${versionSentLine(f.version, f.version === versions[a].atReceipt?.number)}` : ''}`);
  })];
}

// files: [{ pageAri, name, sha256, version }], the files as uploaded; the full hash of each goes beside its record.
// blindSpot: [{ spaceKey, count }] from the blindSpot resolver for the last search, or null. Not in ledgerHash.
export function renderLogPage(real, { agency, today, redacted = {}, files = [], versions = null, blindSpot = null }) {
  const l = maskEmails(hideTitles(real)(real));
  const sent = Object.fromEntries(files.map(f => [f.pageAri, f]));
  const fileLine = r => sent[r.candidate.pageAri] ? ` File sent: ${sent[r.candidate.pageAri].name}, SHA-256 ${sent[r.candidate.pageAri].sha256}.` : '';
  const s = l.scope;
  const recs = Object.values(l.records);
  const usedM = recs.some(r => r.disclosure?.exemptionId?.startsWith('61.878(1)(m)'));
  // A decision the clerk accepted from a model's draft says so, with the model and the day it drafted (src/drafts/store.js).
  // A decision carried from an earlier request says which one (src/ledger/decided.js).
  const closed = text => `${text}${/[.!?]$/.test(text.trim()) ? '' : '.'}`;
  const fromDraft = (text, d) => (d?.carried ? `${closed(text)} ${carriedLine(d)}.`
    : !d?.drafted ? text
    : `${closed(text)} Accepted from a draft (${d.drafted.model}, ${localDate(d.drafted.at)}).`);
  const decision = r => !r.relevance ? 'Undecided'
    : `${r.relevance.responsive ? 'Responsive' : 'Not responsive'}: ${fromDraft(r.relevance.reason, r.relevance)}`;
  const cite = r => exemptionById(r.disclosure.exemptionId).citation;
  const disclosure = r => !r.disclosure ? ''
    : r.disclosure.byHand ? `Provided by hand, not attached (${byHandKind(r.candidate)})`
    : r.disclosure.release && r.disclosure.redactions?.length ? `Release with redactions, ${cite(r)}: ${r.disclosure.explanation}${redacted[r.candidate.pageAri] == null ? '' : ` Redacted passages: ${redacted[r.candidate.pageAri]}.`}${fileLine(r)}`
    : r.disclosure.release ? `Release${fileLine(r) ? `.${fileLine(r)}` : ''}`
    : `Withhold, ${cite(r)}: ${r.disclosure.explanation}`;
  return [
    `<h2>Search record for ${esc(l.requestKey)}</h2>`,
    p(`${agency}. Issued ${today}.`),
    p(`Received ${l.received}${l.receivedAfterHours ? ' after business hours' : ''}. ${lawOf(l).dueUnder(dueOf(l))}`),
    '<h3>Scope</h3>',
    p(`Custodians: ${s.custodians.map(c => c.name).join(', ')}. Date range ${s.from} to ${s.to}. Keyword phrase: ${s.keywordPhrase || 'none'}.`),
    '<h3>Searches run</h3>',
    table(['When', 'ms', 'Query', 'Custodian', 'Params', 'Rows', 'Errors'], l.runs.flatMap(r => r.queries.map(q =>
      row([esc(q.via === 'browser' ? `${r.at} (from the clerk's browser)` : r.at), esc(r.ms), esc(q.opName), esc(q.custodian || ''), esc(JSON.stringify(q.params)), esc(q.rows), esc((q.errors || []).join(', '))])))),
    ...(l.runs.some(r => r.via === 'browser') ? [p("Graph queries marked from the clerk's browser ran there, as the clerk, because the graph refused the app's server. The Jira comparison and this record were made on the server.")] : []),
    l.keywordRun ? p([`Keyword search ${l.keywordRun.at}: ${l.keywordRun.cql}, ${l.keywordRun.hits} hits.`, indexRecordLine(l.keywordRun.index)].filter(Boolean).join(' ')) : '',
    '<h3>Coverage of the last search</h3>',
    ...(l.runs.length ? mailboxCoverage(coverageLines(l.runs.at(-1).coverage), l).map(lawOf(l).localize).map(p) : [p('No graph search ran.')]),
    blindSpot?.length ? p(blindSpotRecordLine(blindSpot)) : '',
    '<h3>Records</h3>',
    table(['Record', 'Found by', 'Path', 'Relevance', 'Disclosure'], recs.map(r => row([
      `${r.candidate.webUrl ? `<a href="${esc(r.candidate.webUrl)}">${esc(r.candidate.title)}</a>` : esc(r.candidate.title)}${r.stillFound ? '' : ' (no longer found)'}`,
      esc(r.candidate.workItem ? 'graph, work item' : r.candidate.file?.workItemFile ? 'work item file' : r.candidate.file?.email ? 'email in a custodian mailbox' : r.candidate.file ? 'custodian file' : [r.candidate.paths.length ? 'graph' : null, r.direct ? 'keyword, read directly' : r.keyword ? 'keyword' : null].filter(Boolean).join(', ')),
      recordPathLines(r.candidate).map(esc).join('<br/>'),
      esc(decision(r)), esc(fromDraft(disclosure(r), r.disclosure)),
    ]))),
    ...(lastArchive(l.runs).length ? ['<h3>Older records system</h3>', p(ARCHIVE_NOTE), table(['Record', 'Found through'], lastArchive(l.runs).map(a => row([
      a.url ? `<a href="${esc(a.url)}">${esc(a.title)}</a>` : esc(a.title), esc(archiveLine(a)),
    ])))] : []),
    ...versionsSection(l, versions, sent),
    ...suggestionsSection(l),
    '<h3>Collection tasks</h3>',
    table(['Source', 'Status'], l.collectionTasks.filter(t => !isCustodianTask(t)).map(t => row([esc(t.source), esc(t.status)]))),
    ...custodiansSection(l),
    l.delay ? p(`Delay under ${lawOf(l).delayCite}: ${l.delay.explanation} Available on ${l.delay.availableOn}.`) : '',
    // The delay notice as it was posted, with its date (src/ledger/delaynotice.js).
    ...(l.delayNotice ? ['<h3>Delay notice</h3>', p(`Sent ${localDate(l.delayNotice.at)}. Public reply ${l.delayNotice.commentId ?? 'not recorded'}.`), ...delayNoticeText(l, agency).split('\n').map(p)] : []),
    usedM ? p(`Notice required: ${exemptionById('61.878(1)(m)1.f').note}`) : '',
    p(`Search record hash (scope, records and decisions): ${ledgerHash(real)}`),
  ].join('');
}
