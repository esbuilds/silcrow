// The internal note that drafts the agency's written response to an appeal (40 KAR 1:030 section 2).
// Pure: every fact comes from the stored ledger. It states the timeline, how the search was run, each
// withheld or redacted record with its exemption and explanation, and the log page and hash. It argues nothing.
// The resolver in src/index.js posts it as an internal comment, so the requester does not see it.
import { KY_EXEMPTIONS } from './exemptions.js';
import { coverageLines, localDate } from './copy.js';

const utc = iso => `${String(iso).slice(0, 16).replace('T', ' ')} UTC`;
// The coverage line points at the panel's collection tasks; outside the panel there is nothing below.
const BELOW = ' Track them as collection tasks below.';
import { isCustodianTask } from './collect.js';
import { maskEmails, mailboxCoverage } from '../mail/lines.js';
import { dueDate } from '../clock/kentucky.js';
import { KY_HOLIDAYS } from '../clock/ky-holidays.js';

export const APPEAL_HEADING = 'Response to the Attorney General, 40 KAR 1:030 section 2';
export const APPEAL_FOOTER = 'Under KRS 61.880(2), the Attorney General decides within 20 days, not counting weekends and legal holidays, and may extend that by up to 30 more work days. The burden of proof rests with the agency. Review before sending to the Attorney General.';

const H = new Set(KY_HOLIDAYS.dates);
const cite = id => KY_EXEMPTIONS.find(e => e.id === id)?.citation || id;

export function renderAppeal(ledger) {
  const r = ledger.responded;
  if (!r) throw new Error('Send the response first.');
  const d = ledger.delay;
  const recs = Object.values(maskEmails(ledger).records).filter(x => x.relevance?.responsive && x.disclosure);
  const withheld = recs.filter(x => !x.disclosure.release);
  const redacted = recs.filter(x => x.disclosure.release && x.disclosure.redactions?.length);
  const scope = ledger.scope || {};
  const custodians = (scope.custodians || []).map(c => c.name);
  const runs = ledger.runs || [];
  const tasks = (ledger.collectionTasks || []).filter(t => !isCustodianTask(t));
  const asked = (ledger.collectionTasks || []).filter(isCustodianTask);

  const lines = [
    APPEAL_HEADING,
    `Request ${ledger.requestKey}. Internal note for agency review. The requester cannot see it.`,
    '',
    'Timeline',
    `- Received ${ledger.received}${ledger.receivedAfterHours ? ', after business hours' : ''}.`,
    `- Decision due ${dueDate(ledger.received, H, ledger.receivedAfterHours)} under KRS 61.880(1).`,
    `- Answered ${localDate(r.at)}.`,
    d ? `- Delay under KRS 61.872(5): ${d.explanation}` : null,
    d ? `- Records promised for ${d.availableOn}.` : null,
    ledger.delayNotice ? `- Delay notice sent ${localDate(ledger.delayNotice.at)} under KRS 61.872(5).` : null,
    d ? (ledger.delivered ? `- Delayed records delivered ${localDate(ledger.delivered.at)}.` : '- Delayed records not yet marked delivered.') : null,
    '',
    'How we searched',
    `- Custodians: ${custodians.length ? custodians.join(', ') : 'none'}.`,
    `- Date range ${scope.from} to ${scope.to}.`,
    `- Keyword phrase: ${scope.keywordPhrase || 'none'}.`,
    ...runs.map(run => `- Graph search ${utc(run.at)}: ${run.queries.length} ${run.queries.length === 1 ? 'query' : 'queries'}.`),
    ledger.keywordRun ? `- Keyword search ${utc(ledger.keywordRun.at)}: ${ledger.keywordRun.cql}, ${ledger.keywordRun.hits} hits.` : null,
    ...(runs.length ? ['- Coverage of the last search:', ...mailboxCoverage(coverageLines(runs.at(-1).coverage), ledger).map(l => `- ${l.replace(BELOW, '')}`)] : ['- No graph search ran.']),
    ...tasks.map(t => `- Collection task ${t.source}: ${t.status}.`),
    ...asked.map(t => `- Custodian ${t.custodian.name} asked on ${t.issueKey}: ${t.status === 'answered' ? `answered ${t.answeredAt}` : 'no answer'}.`),
    '',
    'Withheld and redacted records',
    ...(withheld.length + redacted.length ? [
      ...withheld.map(x => `- ${x.candidate.title}. Withheld under ${cite(x.disclosure.exemptionId)}: ${x.disclosure.explanation}`),
      ...redacted.map(x => `- ${x.candidate.title}. Released with redactions under ${cite(x.disclosure.exemptionId)}: ${x.disclosure.explanation}`),
    ] : ['- None.']),
    '',
    r.logPageUrl ? `Production log page: ${r.logPageUrl}` : null,
    r.ledgerHash ? `Search record hash: ${r.ledgerHash}` : null,
    '',
    APPEAL_FOOTER,
  ];
  return lines.filter(l => l !== null).join('\n');
}
