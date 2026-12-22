// The golden-journey tracker under Build on the setup page: one line per beat of the sample request's run, each
// done or not, from what the app already stores. Pure. index.js (the journey resolver) passes in:
//   key: the sample request's issue key, or null before Build seeded one
//   ledger: its ledger from KV, or null before Start search record
//   answerKey: { counts: { graph, keyword }, total, noKeyword } on a seeded scope, null on a typed one (src/ledger/answerkey.js)
//   refusedAt: the validator's last refusal of Jira's Resolve on it (refusedKey in src/index.js): { at, kind } with
//     kind from refusalKind, an ISO string from before kinds were stored, or null
//   ruleOk: whether Jira's Resolve on this request runs the rule (ruleCovers in src/setup/provision.js, read live)
//   logged: whether the public log's stored rows list this request (shown only while it's on)
//   publicOn: whether the public log is on
//   mail: { connections } from the connector's KV list (card T5); left out, the email line is left out too
//   noCustodian: the sample scope this request was filed with has a phrase and no custodian (a sample seeded after
//     the Build), so Run both searches can't run until the clerk adds a person
import { recordsHeading } from '../ledger/copy.js';

// A record is decided once it has relevance, and a release or withhold if responsive: the same test as canRespond.
const decided = r => !!r.relevance && (!r.relevance.responsive || !!r.disclosure);

// Why the validator refused, stored with the time: no search yet, records undecided, or something else canRespond
// waits on (a delay without its details, a custodian task still open).
export const refusalKind = ledger => !ledger?.runs?.length ? 'nosearch'
  : Object.values(ledger.records).some(r => !decided(r)) ? 'undecided' : 'other';
const REFUSED_WHEN = { nosearch: ' before a search ran', undecided: ' while records were undecided', other: ' while a delay or a custodian task was still open' };

// The clicks on Jira's own Resolve, as Jira names them (a fresh test site, 2026-12-05: there is no button named Resolve).
const TRY_RESOLVE = 'open its status dropdown in Jira, choose Resolve this issue, pick the resolution Done and press Update';

export function journeyLines({ key, ledger, answerKey, refusedAt, ruleOk, logged, publicOn, mail, noCustodian }) {
  const line = (done, text) => ({ done: !!done, text });
  if (!key) return [line(false, 'Built: not yet. Press Build the demo agency.')];
  const records = Object.values(ledger?.records || {});
  const total = records.length;
  const n = records.filter(decided).length;
  const ran = !!ledger?.runs?.length;
  const sent = !!ledger?.responded;
  const none = ran && total === 0; // a search that found nothing: nothing to decide, and Resolve has nothing to wait on
  const allDecided = ran && total > 0 && n === total;
  const found = ledger?.runs?.at(-1)?.coverage?.mail; // what the last graph search read through the mail walks
  const when = REFUSED_WHEN[refusedAt?.kind] ?? ''; // an old ISO string has no kind, so the line names none
  const counts = answerKey && [
    `graph ${answerKey.counts.graph} of ${answerKey.total}`,
    ...(ledger.keywordRun && !answerKey.noKeyword ? [`keyword ${answerKey.counts.keyword} of ${answerKey.total}`] : []),
  ].join(', ');

  return [
    line(true, `Built: done. The sample request is ${key}.`),
    ran ? line(true, `Records found: done. ${recordsHeading(records)}.${counts ? ` Answer key: ${counts}.${ledger.keywordRun && answerKey.noKeyword ? ` ${answerKey.noKeyword}` : ''}` : ''}`)
      : line(false, noCustodian
        ? `Records found: not yet. On ${key}, press Use the sample scope, then Start search record, then Run keyword search. Add a person it names, press Save scope, then Search the graph.`
        : `Records found: not yet. On ${key}, press Use the sample scope, then Start search record, then Run both searches.`),
    none ? line(false, `Records decided: nothing to decide. The search on ${key} found no records.`)
      : line(allDecided, ran ? `Records decided: ${allDecided ? 'done' : 'not yet'}, ${n} of ${total}.` : 'Records decided: not yet. There is nothing to decide until a search runs.'),
    refusedAt ? line(true, `Jira's Resolve refused: done. Silcrow stopped Jira's Resolve on ${key}${when}.`)
      : !ruleOk ? line(false, `Jira's Resolve refused: not set up. The resolve rule isn't on the workflow ${key} uses (see the resolve rule row above), so Jira's Resolve doesn't ask Silcrow. Send in the panel still refuses until every record is decided.`)
        : none ? line(false, `Jira's Resolve refused: not seen. The search on ${key} found no records, so Jira's Resolve has nothing to wait on. To see it refuse, press Seed another sample request and, before you decide its records, ${TRY_RESOLVE}.`)
        : allDecided || sent ? line(false, `Jira's Resolve refused: not seen. Every record on ${key} is decided, so Jira's Resolve goes through. To see it refuse, press Seed another sample request and, before you decide its records, ${TRY_RESOLVE}.`)
          : line(false, `Jira's Resolve refused: not yet. Try it now, before you decide the last record: on ${key}, ${TRY_RESOLVE}. A red Silcrow banner refuses and says what is left. Then press Cancel, then Discard.`),
    line(sent, sent ? 'Response sent: done.' : `Response sent: not yet. Once every record is decided, press Send response and resolve on ${key}.`),
    logged && publicOn ? line(true, `Public log row: done. ${key} is on the public log.`)
      : logged ? line(false, `Public log row: hidden. ${key} has a row, but the public log is off. Turn it on below to show it.`)
      : sent ? line(false, `Public log row: none. The public log was off when ${key} was sent, so it has no row. Only responses sent while it's on are added.`)
        : line(false, publicOn ? 'Public log row: not yet. Sending the response adds it.' : 'Public log row: not yet. Turn on the public log below before you send, and the response adds a row.'),
    // Optional, so it comes last. The count is the last graph search's, the same number the coverage box shows.
    ...(!mail ? []
      : found?.kept ? [line(true, `Email found through the graph: ${found.kept} on ${key}.`)]
      : found ? [line(false, `Email found through the graph: 0 on ${key}. A new mail archive usually reaches the graph in about 5 minutes. Press Search the graph on ${key} again.`)]
      : mail.connections ? [line(false, `Email found through the graph: not yet. A mail archive is connected. Press Search the graph on ${key}.`)]
        : [line(false, 'Email found through the graph: not connected. This part is optional: see the Mail archive row above.')]),
  ];
}

// The resolve rule row when the stored row is green but this sample's workflow has no rule (a request type added
// after the rule step ran). Amber, so the setup page lists the clicks and offers Check again, which attaches it.
export const ruleGapRow = (key, workflow) => ({ state: 'warn',
  text: `Not set up for ${key}: Jira's Resolve on it runs the workflow "${workflow}", which doesn't have the rule. Press Check again to add it.` });
