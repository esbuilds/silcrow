import React, { useEffect, useMemo, useRef, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Checkbox, DatePicker, Heading, Image, Inline, Label, Link, Lozenge, RadioGroup, Select, SectionMessage,
  Spinner, Stack, Strong, Text, TextArea, Textfield, Toggle, Frame, CodeBlock,
} from '@forge/react';
import { invoke, view, events } from '@forge/bridge';
import { isEmail, EMAIL_RELEASE_NOTE, emailsHeading, emailOrder, emailLabel, emailLabelOf } from '../mail/lines.js';
import { lastArchive, archiveHeading, ARCHIVE_NOTE, archiveLine, recordsHeading, recordOrder, fileOverCap, mb, FILE_MAX_BYTES, FILE_NO_REDACT, FORM_NO_ATTACH, FORM_NO_LINK, FORM_BY_HAND, MESSAGE_NO_ATTACH, askCustodiansIntro, mailSearchedIn, answeredBeforeLines, lastMail, letterInGraphLine, localDate, PRECEDENT_HEADING, PRECEDENT_NOTE, precedentLine, USE_SAMPLE_SCOPE, SCOPE_BLANK_HINT, NO_ANSWER_KEY_LINE, ZERO_RESULTS_LINE, SLOW_LINE, searchProgress, RERUN_BUTTON, RERUN_NOTE_BUTTON, RERUN_EXPLAIN, versionLine, versionOptions, sharesWordsLine, otherRecordsLine, blindSpotLine, BLIND_SPOT_BUTTON, DRAFT_HEADER, DRAFT_ACCEPTED, DRAFT_FOUND, DRAFT_CHANGE_NOTE, draftLine, draftingLine, bulkAcceptLine, PREVIEW_BUTTON, PREVIEW_NOTE, PREVIEW_STOPPED, PREVIEW_NO_SHA, stillNeedLine, clockLine, gateTitle, incompleteLine, withIncomplete, SPLIT, ACK_BUTTON, INCOMPLETE_ACK_LINE, coverageSummaryLine, selectedLine, SELECT_LABEL, markSelectedButton, KEYWORD_BUSY, KEYWORD_PENDING, dueTitle, coverageTone, joinErrors, scopeFormKey, createdLine } from "../ledger/copy.js";
import { splitByWords } from '../retrieval/split.js';
import { suggestionNote } from '../retrieval/people.js';
import { readable, titleHidden } from '../ledger/phrases.js';
import { PhraseStop } from './phrasestop.jsx';
import { isWorkItem, isWorkItemFile, inWorkItemGroup, workItemsHeading, workItemsRestLine, WORK_ITEM_RELEASE_NOTE, WORK_ITEM_FILE_NOTE } from '../retrieval/workitems.js';
import { decidedFacts, decidedLine, decidedSummary, carriedLine, AGREE_EARLIER, SHOW_EARLIER } from '../ledger/decided.js';
import { trackStall, stallStart, STALL_CALLS, stalledLine, DRAFT_AGAIN, resumeOnOpen } from '../drafts/loop.js';
import { reasonForRecord } from '../drafts/check.js';
import { suggestLine, patternLine, tickLabel, explanationFor, wantsSuggestions, SUGGEST_EXEMPTION, SUGGEST_CUT, SUGGEST_BUTTON, SUGGEST_WORKING, SUGGEST_FAILED, SUGGEST_AUTO_MAX,
  AGREE_REDACT, RELEASE_REDACT, HOW_LABEL, SEPARATE_HEADING, SEPARATE_LINE, SEPARATE_LINK, RELEASE_BARE, BARE_LINE, agreeStep } from '../suggest/copy.js';
import { nextSuggestStep } from '../suggest/queue.js';
import { pathSvgUri, pathAlt } from './pathsvg.js';
import { nextFocus } from './focus.js';
import { CompareSearches } from './compare.jsx';
import { NextStep } from './nextstep.jsx';
import { nextStep } from '../ledger/nextstep.js';
import { publicLogUrl } from '../statewide/link.js';
import { STATEWIDE_LINK, KENTUCKY_ONLY_LINE, CHECK_SHOWS } from '../ledger/copy.js';
import { jurisdictionOf, lawOf, isKentucky, CLOCK_EVENT_KINDS } from '../clock/law.js';
import { exemptionById } from '../ledger/exemptions.js';
// "KRS 61.878(1)(a)", "5 U.S.C. 552(b)(6)": a stored decision's citation, without a trailing period (as in agent.js).
const citeOf = id => exemptionById(id)?.citation.replace(/\.$/, '') || id;
import { GROUNDS, WEAK_WARNING, isWeakExplanation } from '../ledger/delaynotice.js';
import { Proposal } from './proposal.jsx';
import { runSearch } from '../retrieval/run.js';
import { RerunFinds } from './findreview.jsx';
import { paginate, CUSTOM_QUERY } from '../graph/client.js';
import { browserTg } from './graph.js';

// The blind-spot meter (src/retrieval/blindspot.js), under the records list. Loads after the list renders and shows
// nothing unless the search could not see a linked page that still exists.
function BlindSpot({ runAt, busy }) {
  const [b, setB] = useState(null);
  const [msg, setMsg] = useState({});
  const [posting, setPosting] = useState(false);
  useEffect(() => { if (runAt) invoke('blindSpot').then(r => setB(r?.blindSpot || null)).catch(() => {}); }, [runAt]);
  if (!b?.spaces?.length) return null;
  const ask = async () => {
    setPosting(true);
    const r = await invoke('blindSpot', { op: 'ask' }).catch(e => ({ error: e.message }));
    if (r?.blindSpot) setB(r.blindSpot);
    setMsg({ error: r?.error, notice: r?.notice });
    setPosting(false);
  };
  return (
    <Stack space="space.100">
      {b.spaces.map(s => <Text key={s.spaceKey || '-'}>{blindSpotLine(s)}</Text>)}
      <Button isDisabled={!!busy || posting} onClick={ask}>{BLIND_SPOT_BUTTON}</Button>
      {msg.error ? <Text>{msg.error}</Text> : msg.notice ? <Text>{msg.notice}</Text> : b.asked && <Text>{`Internal note posted ${localDate(b.asked.at)}.`}</Text>}
    </Stack>
  );
}

// A result, error or progress line a screen reader speaks when it changes. The Box stays on the page while it is empty: one that
// appears together with its text is often not spoken (V21/r15k accessibility review, finding 1).
const Say = ({ children, role = 'status' }) => <Box role={role}>{children}</Box>;

const STATUSES = ['Not collected', 'Partly collected', 'Collected', 'None held'].map(s => ({ label: s, value: s }));

const SLOW_AFTER_MS = 20000; // a search past this shows SLOW_LINE under its progress text

// "Show the path" (card P10): the records list drawn as custodian, work item, record. Off by default; built on demand.
function PathPicture({ records, custodians }) {
  const [on, setOn] = useState(false);
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Toggle id="path-toggle" isChecked={on} onChange={() => setOn(x => !x)} />
        <Label labelFor="path-toggle">Show the path</Label>
      </Inline>
      {on && <Image src={pathSvgUri(records, custodians)} alt={pathAlt(records)} width="100%" />}
    </Stack>
  );
}

// How the date was counted, day by day (engine.dueTrace through law.traceOf), and the clerk's closure, toll and
// extension days (src/ledger/clockevents.js). Off by default; nothing here is sent anywhere.
const shortDay = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
function ClockDays({ v, call }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const t = v.trace, events = v.ledger.clockEvents || [], sealed = !!v.ledger.responded;
  const kinds = (v.clockKinds || []).map(k => ({ label: CLOCK_EVENT_KINDS[k], value: k }));
  return (
    <Stack space="space.050">
      <Inline><Button appearance="subtle" onClick={() => setOpen(!open)}>{open ? 'Hide how this date was counted' : 'Show how this date was counted'}</Button></Inline>
      {open && t && (
        <Stack space="space.025">
          <Text>{`Received ${shortDay(t.received)}${t.afterHours ? ', after business hours' : ''}. ${t.dayOne ? 'Day one' : 'Day zero'}: ${shortDay(t.dayZero)}, ${t.dayZeroReason}.`}</Text>
          <Text>{`Counted (${t.counted.length} of ${t.count}): ${t.counted.map((d, i) => `${i + 1} ${shortDay(d)}`).join(', ')}.`}</Text>
          {t.skipped.filter(s => s.why !== 'weekend').map(s => <Text key={s.date}>{`Skipped ${shortDay(s.date)}: ${s.why}.`}</Text>)}
          <Text>{`Weekends skipped: ${t.skipped.filter(s => s.why === 'weekend').length} days. Due ${shortDay(t.due)} under ${t.citation}.`}</Text>
          {t.extendedTo && <Text>{`Extended to ${shortDay(t.extendedTo)} by the unusual-circumstances notice.`}</Text>}
        </Stack>
      )}
      {open && !t && <Text>No date is counted for this request, so there is nothing to show day by day.</Text>}
      {open && events.map((e, i) => (
        <Inline key={`${e.kind}-${e.from}`} space="space.100" alignBlock="center">
          <Text>{`${CLOCK_EVENT_KINDS[e.kind]}: ${e.from}${e.to && e.to !== e.from ? ` to ${e.to}` : ''}. ${e.note}`}</Text>
          {!sealed && <Button appearance="subtle" onClick={() => call('removeClockEvent', { index: i })}>Remove</Button>}
        </Inline>
      ))}
      {open && !sealed && t && (
        <Stack space="space.050">
          <Text>Add a day the count should skip, or the extension notice. Each one makes the date later, so say what happened.</Text>
          <Label labelFor="clock-kind">What happened</Label>
          <Select id="clock-kind" options={kinds} value={kinds.find(k => k.value === kind) || null} onChange={o => setKind(o?.value || null)} />
          <Inline space="space.100">
            <Stack><Label labelFor="clock-from">{kind === 'unusual-circumstances' ? 'Notice sent on' : 'First day'}</Label><DatePicker id="clock-from" value={from} placeholder="MM/DD/YYYY" onChange={setFrom} /></Stack>
            {kind !== 'unusual-circumstances' && <Stack><Label labelFor="clock-to">Last day (if more than one)</Label><DatePicker id="clock-to" value={to} placeholder="MM/DD/YYYY" onChange={setTo} /></Stack>}
          </Inline>
          <Label labelFor="clock-note">What happened, in a few words</Label>
          <Textfield id="clock-note" defaultValue={note} onChange={e => setNote(e.target.value)} />
          <Inline><Button isDisabled={!kind || !from || !note.trim()} onClick={() => call('addClockEvent', { event: { kind, from, to: to || null, note } })}>Add to the clock</Button></Inline>
        </Stack>
      )}
    </Stack>
  );
}

function Clock({ v, call }) {
  const j = jurisdictionOf(v.ledger), L = lawOf(v.ledger), ky = isKentucky(j);
  const late = v.daysLeft != null && v.daysLeft < 0;
  // S4: the statewide rulings on the public log page, which shows them whether or not this agency's log is on.
  const [rulingsUrl, setRulingsUrl] = useState(null);
  useEffect(() => { view.getContext().then(c => setRulingsUrl(publicLogUrl(c)), () => {}); }, []);
  return (
    <SectionMessage appearance={late ? 'error' : v.daysLeft <= 1 ? 'warning' : 'information'} title={dueTitle(v.due, v.daysLeft, ky ? undefined : L.unitDays)}>
      <Text>{L.panelLine(v.ledger.received, v.ledger.receivedAfterHours)} {v.daysLeft == null ? '' : late ? `${-v.daysLeft} ${ky ? 'business days' : L.unitDays} late.` : `${v.daysLeft} ${ky ? 'business days' : L.unitDays} left.`}</Text>
      {!ky && <Text>{`Jurisdiction: ${j.name}. ${j.law}.`}</Text>}
      {!ky && (j.events || []).map(ev => <Text key={ev.kind}>{`${ev.citation}: ${ev.words}`}</Text>)}
      <Text>{L.panelPolicy}</Text>
      <ClockDays v={v} call={call} />
      {v.precedents?.length > 0 && (
        <Stack space="space.050">
          <Text><Strong>{PRECEDENT_HEADING}</Strong></Text>
          {v.precedents.map(p => (
            <Stack key={p.situation} space="space.025">
              <Text>{precedentLine(p)}</Text>
              <Link href={p.url}>{`Decision PDF, ${p.ord.replace(/ \(.*\)$/, '')}`}</Link>
            </Stack>
          ))}
          <Text>{PRECEDENT_NOTE}</Text>
        </Stack>
      )}
      {rulingsUrl && ky && <Link href={rulingsUrl}>{STATEWIDE_LINK}</Link>}
      {!ky && <Text>{KENTUCKY_ONLY_LINE}</Text>}
    </SectionMessage>
  );
}

// Text inputs here are uncontrolled (defaultValue): a controlled value round-trips each key through the UI Kit
// bridge, and fast typing or a held Backspace came back scrambled on the development site (2026-11-27).
function ScopeForm({ v, humans, onSave, onSample, draft }) {
  const sent = !!v.ledger?.responded; // a sent request's scope is sealed: no save, no sample
  // Blank until the judge types or presses Use the sample scope (v.suggested, set by the seeder).
  const s = draft?.scope || v.ledger?.scope || null;
  const [received, setReceived] = useState(v.ledger?.received || v.receivedDefault);
  const [afterHours, setAfterHours] = useState(!!v.ledger?.receivedAfterHours);
  const [custodians, setCustodians] = useState((s?.custodians || []).map(c => ({ label: c.name, value: c.accountId })));
  const [from, setFrom] = useState(s?.from || '2026-09-01');
  const [to, setTo] = useState(s?.to || '2027-02-28');
  const [phrase, setPhrase] = useState(s?.keywordPhrase || '');
  const save = () => onSave({ received, receivedAfterHours: afterHours, scope: { custodians: custodians.map(c => ({ name: c.label, accountId: c.value })), from, to, keywordPhrase: phrase.trim() } });
  return (
    <Stack space="space.100">
      <Heading as="h4">Scope</Heading>
      <Label labelFor="received">Received on (the day the request arrived, which may be before this ticket existed)</Label>
      <DatePicker id="received" value={received} placeholder="MM/DD/YYYY" onChange={setReceived} />
      <Checkbox label="Arrived after business hours" isChecked={afterHours} onChange={e => setAfterHours(e.target.checked)} />
      {!v.ledger && v.createdAt && <Text>{createdLine(v.createdAt)}</Text>}
      <Label labelFor="custodians">Custodians</Label>
      {/* Not a multi-select: Atlaskit's chips have a 16 px remove button and an input that shrinks beside them, below
          the 24 px WCAG 2.2 target size (eval/results/2026-12-15-accessibility.md). Each name gets a full-size Remove
          button, and one picker adds the next. A sent request's scope is sealed, so it shows the names only. */}
      {custodians.length > 0 && (
        <Inline space="space.150" alignBlock="center" shouldWrap>
          {custodians.map(c => (
            <Inline key={c.value} space="space.050" alignBlock="center">
              <Text>{c.label}</Text>
              {!sent && <Button appearance="subtle" onClick={() => setCustodians(custodians.filter(x => x.value !== c.value))}>Remove</Button>}
            </Inline>
          ))}
        </Inline>
      )}
      {!sent && <Select id="custodians" placeholder="Add a custodian" options={humans.filter(h => !custodians.some(c => c.value === h.value))} value={null} onChange={o => o && setCustodians([...custodians, o])} />}
      <Inline space="space.100">
        <Stack><Label labelFor="from">From</Label><DatePicker id="from" value={from} placeholder="MM/DD/YYYY" onChange={setFrom} /></Stack>
        <Stack><Label labelFor="to">To</Label><DatePicker id="to" value={to} placeholder="MM/DD/YYYY" onChange={setTo} /></Stack>
      </Inline>
      <Label labelFor="phrase">Keyword phrase the requester used (for the side-by-side keyword search)</Label>
      <Textfield id="phrase" defaultValue={phrase} onChange={e => setPhrase(e.target.value)} />
      {!v.ledger && <Text>{SCOPE_BLANK_HINT}</Text>}
      <ButtonGroup>
        {!sent && <Button appearance="primary" onClick={save}>{v.ledger ? 'Save scope' : 'Start search record'}</Button>}
        {!v.ledger && v.suggested && <Button onClick={onSample}>{USE_SAMPLE_SCOPE}</Button>}
      </ButtonGroup>
    </Stack>
  );
}

// Any subset at once: the records the clerk ticked, one reason, the same two presses as Mark the rest. The arm holds
// only for the count it was pressed at, so ticking another record asks for the first press again.
function MarkSelected({ aris, call, busy, onDone }) {
  const [reason, setReason] = useState('');
  const [armedFor, setArmedFor] = useState(0);
  const n = aris.length, armed = armedFor === n;
  if (!n) return null;
  return (
    <Stack space="space.050">
      <Text>{selectedLine(n)}</Text>
      <Label labelFor="mark-selected">{`Reason for the ${n} selected record${n === 1 ? '' : 's'}`}</Label>
      <Textfield id="mark-selected" defaultValue="" onChange={e => { setReason(e.target.value); setArmedFor(0); }} />
      <Inline space="space.100" alignBlock="center">
        <Button appearance={armed ? 'warning' : 'default'} isDisabled={!!busy || !reason.trim()} onClick={async () => { if (!armed) return setArmedFor(n); setArmedFor(0); const r = await call('markSelected', { pageAris: aris, reason }); if (r && !r.error) { setReason(''); onDone(); } }}>
          {markSelectedButton(n, armed)}
        </Button>
        {!reason.trim() && <Text>Give a reason first.</Text>}
        {armed && <Button appearance="subtle" onClick={() => setArmedFor(0)}>Cancel</Button>}
        <Button appearance="subtle" onClick={onDone}>Clear selection</Button>
      </Inline>
      <Text>Each selected record goes on the search record with this reason. You can change any of them afterwards.</Text>
    </Stack>
  );
}

// One reason for every record still undecided. Shown only once the clerk has decided at least one, so it
// closes out a long tail; it can't wave a whole search through unread.
function MarkRest({ recs, call, busy }) {
  const [reason, setReason] = useState('');
  const [armed, setArmed] = useState(false); // one press arms, the second decides: one click can't decide them all
  const n = recs.filter(([, r]) => !r.relevance).length;
  if (!n || n === recs.length) return null;
  return (
    <Stack space="space.050">
      <Label labelFor="mark-rest">{`Reason for the ${n} undecided record${n === 1 ? '' : 's'}`}</Label>
      <Textfield id="mark-rest" key={n} defaultValue="" onChange={e => { setReason(e.target.value); setArmed(false); }} />
      <Inline space="space.100" alignBlock="center">
        <Button appearance={armed ? 'warning' : 'default'} isDisabled={!!busy || !reason.trim()} onClick={() => { if (!armed) return setArmed(true); setArmed(false); call('markRest', { reason }); setReason(''); }}>
          {armed ? `Press again to mark ${n} record${n === 1 ? '' : 's'} not responsive` : `Mark the ${n} undecided not responsive`}
        </Button>
        {!reason.trim() && <Text>Give a reason first.</Text>}
        {armed && <Button appearance="subtle" onClick={() => setArmed(false)}>Cancel</Button>}
      </Inline>
      <Text>Each one goes on the search record with this reason. You can change any of them afterwards.</Text>
    </Stack>
  );
}

// busy: a Send, Refresh or search is in flight. Decisions wait for it, so neither save overwrites the other.
// "Edited after receipt" (src/ledger/versions.js): one plain line, and the choice only while it can still change.
function VersionLine({ ari, f, received, choice, choose, sent, busy }) {
  const line = versionLine(f, received);
  if (!line) return null;
  return (
    <Stack space="space.050">
      <Text>{line}</Text>
      {f.status === 'changed' && !sent && <RadioGroup name={`version-${ari}`} options={versionOptions(f).map(o => ({ ...o, name: `version-${ari}` }))} value={choice?.which || 'latest'} isDisabled={!!busy} onChange={e => choose(e.target.value)} />}
    </Stack>
  );
}

// link: for a whiteboard or database, { title, webUrl } from formLinks; undefined while loading, null if the read failed.
// acceptingAri: the record whose Agree is in flight, if any. Every Agree waits for it, so a double click accepts once.
// earlier: this page's decision on an earlier request, with how the page stands now (src/ledger/decided.js), if any.
function RecordRow({ titleOut = false, pick, focusAt, focusKey, ky = true, federal = false, harm = '', saveHarm, ari, rec, paths, exemptions, decide, busy, sent, keyed, version, link, drafted, stale, agree, redraft, drafting, acceptingAri, earlier, agreeEarlier, sug, suggest }) {
  const [openDraft, setOpenDraft] = useState(false);
  const [openEarlier, setOpenEarlier] = useState(false); // an earlier withholding is agreed with only once it is open
  const [reason, setReason] = useState('');
  const [exemption, setExemption] = useState(null);
  const [why, setWhy] = useState('');
  const [editing, setEditing] = useState(false);
  const [harmText, setHarmText] = useState(harm);
  const [redact, setRedact] = useState((rec.disclosure?.redactions || []).join('\n'));
  const [matches, setMatches] = useState(null);
  const c = rec.candidate;
  // Suggested redactions (card T4, src/suggest/): sug is this row's answer, apart from the view. The clerk
  // ticks phrases; ticked ones ride on Agree, or join the typed phrases on a record already marked responsive.
  const [ticks, setTicks] = useState([]);
  const [how, setHow] = useState('');
  const [howEdited, setHowEdited] = useState(false);
  const [whyKey, setWhyKey] = useState(0);
  const [bare, setBare] = useState(false); // the clerk has seen BARE_LINE; the next Agree releases unredacted
  const suggested = sug?.suggestions || [];
  const ticked = suggested.filter(x => ticks.includes(x.phrase));
  const autoHow = explanationFor(ticked), howNow = howEdited ? how : autoHow;
  // Redaction suggestions are built on KRS 61.878(1)(a), so they run only on Kentucky requests.
  const wanted = ky && wantsSuggestions(rec, drafted, { sent, stale });
  // hand: the record is marked responsive, so a tick also picks the exemption and offers a first explanation.
  const toggle = (phrase, on, hand) => {
    const next = on ? [...ticks.filter(x => x !== phrase), phrase] : ticks.filter(x => x !== phrase);
    setTicks(next);
    setMatches(null);
    if (hand && on) {
      if (!exemption) setExemption(SUGGEST_EXEMPTION);
      if (!why.trim()) { setWhy(explanationFor(suggested.filter(x => next.includes(x.phrase)))); setWhyKey(k => k + 1); }
    }
  };
  const tick = hand => x => <Checkbox key={x.phrase} label={tickLabel(x)} isChecked={ticks.includes(x.phrase)} onChange={e => toggle(x.phrase, e.target.checked, hand)} />;
  const suggestBlock = hand => wanted && (
    <Stack space="space.050">
      {sug?.loading && <Text>{SUGGEST_WORKING}</Text>}
      {sug?.error && <Text>{sug.error}</Text>}
      {sug?.suggestions && <Text>{suggestLine(suggested, sug.note)}</Text>}
      {sug?.cut && <Text>{SUGGEST_CUT}</Text>}
      {suggested.filter(x => !x.pattern).map(tick(hand))}
      {suggested.some(x => x.pattern) && <Text>{patternLine(suggested.filter(x => x.pattern).length)}</Text>}
      {suggested.filter(x => x.pattern).map(tick(hand))}
      {!sug?.loading && !sug?.suggestions && <Inline><Button appearance="subtle" onClick={() => suggest(ari)}>{SUGGEST_BUTTON}</Button></Inline>}
    </Stack>
  );
  const howField = ticked.length > 0 && (
    <Stack space="space.050">
      <Label labelFor={`how-${ari}`}>{HOW_LABEL}</Label>
      <Textfield key={howEdited ? 'edited' : autoHow} id={`how-${ari}`} defaultValue={howNow} onChange={e => { setHow(e.target.value); setHowEdited(true); }} />
    </Stack>
  );
  const phrases = [...new Set([...redact.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean), ...(rec.relevance ? ticked.map(x => x.phrase) : [])])];
  const count = async () => {
    setMatches({ note: 'Counting...' });
    const r = await invoke('redactionPreview', { pageAri: ari, phrases }).catch(e => ({ error: e.message }));
    setMatches(r.error ? { note: r.error } : { counts: r.counts.map((n, i) => `"${phrases[i]}": ${n === 1 ? '1 match' : `${n} matches`}`), stop: r.counts.some(n => n === 0), inTitle: r.inTitle });
  };
  // While editing, show the controls again; the saved decision stays until a new one replaces it.
  const rel = editing ? null : rec.relevance, disc = editing ? null : rec.disclosure;
  const [changing, setChanging] = useState(false); // a drafted withholding opened in the withhold controls
  const decideAndClose = p => { setEditing(false); setChanging(false); setReason(''); decide(p); };
  // Change on a drafted withholding: the withhold controls, filled in from the draft. Saving is the clerk's own decision.
  const [reasonBeforeChange, setReasonBeforeChange] = useState('');
  const changeDraft = d => { setReasonBeforeChange(reason); setExemption(d.exemptionId); setWhy(d.explanation); setReason(reasonForRecord(d.reason)); setChanging(true); };
  const exemptionOptions = exemptions.map(e => ({ label: e.citation, value: e.id }));
  const precedent = exemptions.find(e => e.id === exemption)?.precedent; // shown only after the clerk picks
  return (
    <Box padding="space.100" backgroundColor="color.background.neutral.subtle">
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center" shouldWrap={isEmail(c)}>
          {c.form ? (link ? <Link href={link.webUrl} openNewTab>{link.title || c.title}</Link> : <Text>{c.title}</Text>) : c.webUrl ? <Link href={c.webUrl} openNewTab>{c.title}</Link> : <Text>{c.title}</Text>}
          {c.paths.length > 0 && !isWorkItem(c) && <Lozenge appearance="new">graph</Lozenge>}
          {rec.keyword && <Lozenge>keyword</Lozenge>}
          {isWorkItem(c) && <Lozenge appearance="success">work item</Lozenge>}
          {c.file && <Lozenge appearance="success">{isEmail(c) ? 'email' : 'file'}</Lozenge>}
          {c.form && <Lozenge appearance="success">{c.form}</Lozenge>}
          {!rec.stillFound && <Lozenge appearance="moved">no longer found</Lozenge>}
          {keyed && !rec.relevance && <Lozenge>in the key</Lozenge>}
        </Inline>
        {paths.map(p => <Text key={p}>{p}</Text>)}
        {isEmail(c) && <EmailText ari={ari} label={emailLabelOf(c)} />}
        {c.form && c.form !== 'message' && link === null && <Text>{FORM_NO_LINK}</Text>}
        <VersionLine ari={ari} {...version} sent={sent} busy={busy} />
        {!rec.relevance && !sent && earlier && (() => {
          const same = earlier.state === 'same', withheld = earlier.outcome === 'withheld';
          const cite = withheld ? exemptions.find(e => e.id === earlier.exemptionId)?.citation : null;
          return (
            <Stack space="space.050">
              <Text><Strong>{decidedLine(earlier)}</Strong></Text>
              {same && withheld && openEarlier && <Text>{cite ? `${cite}: ` : ''}{earlier.explanation}</Text>}
              {same && earlier.outcome !== 'redacted' && <Inline space="space.100" alignBlock="center">
                {withheld && !openEarlier && <Button appearance="subtle" onClick={() => setOpenEarlier(true)}>{SHOW_EARLIER}</Button>}
                {(!withheld || openEarlier) && <Button appearance="primary" isDisabled={!!busy || !!acceptingAri} onClick={() => agreeEarlier(ari, withheld && openEarlier)}>{AGREE_EARLIER}</Button>}
              </Inline>}
            </Stack>
          );
        })()}
        {!rec.relevance && !sent && drafted?.draft && !stale && (() => {
          const d = drafted.draft, withhold = d.responsive && !d.release, releases = d.responsive && d.release;
          const prec = withhold ? exemptions.find(e => e.id === d.exemptionId)?.precedent : null;
          // Agree on a release looks for phrases to redact first (agreeStep). The server refuses an unredacted
          // release of a record with kept suggestions unless it carries unredacted (acceptPlan, on the server).
          const agreeRelease = async () => {
            let step = agreeStep({ wanted, sug, ticked: ticked.length, confirmed: bare });
            if (step === 'ask') step = agreeStep({ wanted, sug: await suggest(ari), confirmed: false });
            if (step === 'wait') return;
            if (step === 'confirm') { setBare(true); return; }
            agree(ari, step === 'redact' ? { redactions: ticked.map(x => x.phrase), explanation: howNow } : step === 'bare' ? { unredacted: true } : null);
          };
          return (
            <Stack space="space.050">
              <Text><Strong>{draftLine(d, exemptions)}</Strong> {d.reason}</Text>
              {(!withhold || openDraft) && <Text>"{d.quote}" {DRAFT_FOUND}</Text>}
              {withhold && openDraft && <Text>{d.explanation}</Text>}
              {withhold && openDraft && prec && <Text><Strong>Selected decisions.</Strong> From the Attorney General's summary of {prec.ord} ({prec.agency}, {prec.date}): "{prec.quote}" Each decision turned on its own facts. Not legal advice.</Text>}
              {withhold && openDraft && prec && <Link href={prec.url} openNewTab>{prec.ord} on ag.ky.gov</Link>}
              {!withhold && d.responsive && suggestBlock(false)}
              {!withhold && d.responsive && howField}
              {releases && bare && !ticked.length && <Text>{BARE_LINE}</Text>}
              {!changing && <Inline space="space.100" alignBlock="center">
                {withhold && !openDraft && <Button appearance="subtle" onClick={() => setOpenDraft(true)}>Show the draft</Button>}
                {(!withhold || openDraft) && <Button appearance="primary" isDisabled={!!busy || !!acceptingAri || (releases && !!sug?.loading) || (!withhold && ticked.length > 0 && !howNow.trim())} onClick={() => (releases ? agreeRelease() : agree(ari, null))}>{withhold ? 'Open and agree' : ticked.length ? AGREE_REDACT : releases && bare ? RELEASE_BARE : 'Agree'}</Button>}
                {withhold && openDraft && <Button appearance="subtle" isDisabled={!!busy} onClick={() => changeDraft(d)}>Change</Button>}
              </Inline>}
              {/* A whole record withheld under KRS 61.878(1)(a), when phrases were found that could be taken out instead. */}
              {withhold && openDraft && !changing && wanted && suggested.length > 0 && (
                <Stack space="space.050">
                  <Text><Strong>{SEPARATE_HEADING}</Strong> {SEPARATE_LINE}</Text>
                  <Link href={SEPARATE_LINK.url} openNewTab>{SEPARATE_LINK.text}</Link>
                  {suggestBlock(false)}
                  {howField}
                  <Inline><Button isDisabled={!!busy || !!acceptingAri || !ticked.length || !howNow.trim() || !reasonForRecord(d.reason)} onClick={() => decideAndClose({ pageAri: ari, relevance: { responsive: true, reason: reasonForRecord(d.reason) }, disclosure: { release: true, redactions: ticked.map(x => x.phrase), exemptionId: SUGGEST_EXEMPTION, explanation: howNow } })}>{RELEASE_REDACT}</Button></Inline>
                </Stack>
              )}
              {withhold && changing && (
                <Stack space="space.050">
                  <Text>{DRAFT_CHANGE_NOTE}</Text>
                  <Label labelFor={`draft-reason-${ari}`}>Reason</Label>
                  <Textfield id={`draft-reason-${ari}`} defaultValue={reason} onChange={e => setReason(e.target.value)} />
                  <Label labelFor={`exemption-draft-${ari}`}>Exemption</Label>
                  <Select id={`exemption-draft-${ari}`} placeholder="Exemption" options={exemptionOptions} value={exemptionOptions.find(o => o.value === exemption) || null} onChange={o => setExemption(o?.value)} />
                  <Label labelFor={`draft-why-${ari}`}>How the exemption applies (sent to the requester)</Label>
                  <TextArea id={`draft-why-${ari}`} defaultValue={why} onChange={e => setWhy(e.target.value)} />
                  <Inline space="space.100" alignBlock="center">
                    <Button appearance="primary" isDisabled={!!busy || !reason.trim() || !exemption || !why.trim()} onClick={() => decideAndClose({ pageAri: ari, relevance: { responsive: true, reason }, disclosure: { release: false, exemptionId: exemption, explanation: why } })}>Withhold</Button>
                    <Button appearance="subtle" onClick={() => { setReason(reasonBeforeChange); setChanging(false); }}>Cancel</Button>
                  </Inline>
                </Stack>
              )}
            </Stack>
          );
        })()}
        {!rec.relevance && !sent && drafted?.draft && stale && (
          <Inline space="space.100" alignBlock="center">
            <Text>The record changed since this draft. Draft it again.</Text>
            <Button isDisabled={!!drafting} onClick={() => redraft(ari)}>Draft it again</Button>
          </Inline>
        )}
        {/* Every drop can be drafted again: a reply that failed a check, or a page that couldn't be opened then. */}
        {!rec.relevance && !sent && drafted?.dropped && (
          <Inline space="space.100" alignBlock="center">
            <Text>{drafted.dropped}</Text>
            <Button isDisabled={!!drafting} onClick={() => redraft(ari)}>Draft it again</Button>
          </Inline>
        )}
        {rec.relevance && !editing && (rec.relevance.drafted || rec.disclosure?.drafted) && <Text>{DRAFT_ACCEPTED}</Text>}
        {rec.relevance && !editing && carriedLine(rec.relevance) && <Text>{carriedLine(rec.relevance)}</Text>}
        {rel
          ? <Inline space="space.100" alignBlock="center">
              <Text><Strong>{rel.responsive ? 'Marked responsive' : 'Marked not responsive'}</Strong>: {rel.reason}</Text>
              {!sent && <Button appearance="subtle" onClick={() => setEditing(true)}>Change</Button>}
            </Inline>
          : !changing && <Inline space="space.100" alignBlock="center" shouldWrap>
              {pick && !editing && <Checkbox label={SELECT_LABEL} isChecked={pick.on} onChange={e => pick.set(e.target.checked)} />}
              <Textfield key={focusAt === 'reason' ? focusKey : undefined} autoFocus={focusAt === 'reason'} placeholder="Reason (required)" defaultValue={reason} onChange={e => setReason(e.target.value)} />
              <Button isDisabled={!!busy || !reason.trim()} onClick={() => decideAndClose({ pageAri: ari, relevance: { responsive: true, reason } })}>Responsive</Button>
              <Button isDisabled={!!busy || !reason.trim()} onClick={() => decideAndClose({ pageAri: ari, relevance: { responsive: false, reason } })}>Not responsive</Button>
              {editing && <Button appearance="subtle" onClick={() => setEditing(false)}>Cancel</Button>}
            </Inline>}
        {rec.relevance?.responsive && !editing && (disc
          ? <Stack space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Text>Decision: <Strong>{disc.byHand ? FORM_BY_HAND : disc.redactions?.length ? `Release with ${disc.redactions.length === 1 ? '1 phrase' : `${disc.redactions.length} phrases`} redacted under ${citeOf(disc.exemptionId)}` : disc.release ? 'Release' : `Withhold under ${citeOf(disc.exemptionId)}${titleOut ? ', title left out of the letter' : ''}`}</Strong>{disc.exemptionId ? `: ${disc.explanation}` : ''}</Text>
              {!sent && <Button appearance="subtle" isDisabled={!!busy} onClick={() => decide({ pageAri: ari, disclosure: null })}>Change</Button>}
            </Inline>
            {federal && !disc.byHand && (!disc.release || disc.redactions?.length > 0) && (sent
              ? <Text>Foreseeable harm: {harm || 'not stated separately'}</Text>
              : <Inline space="space.100" alignBlock="center" shouldWrap>
                  <Textfield placeholder="Foreseeable harm (5 U.S.C. 552(a)(8)(A)), for the search declaration" defaultValue={harm} onChange={e => setHarmText(e.target.value)} />
                  <Button isDisabled={!!busy || harmText.trim() === harm} onClick={() => saveHarm({ pageAri: ari, text: harmText })}>Save</Button>
                </Inline>)}
            </Stack>
          : c.form
          ? <Stack space="space.050">
              <Text>{c.form === 'message' ? MESSAGE_NO_ATTACH : FORM_NO_ATTACH}</Text>
              <Inline space="space.100" alignBlock="center">
                <Button key={focusAt === 'disclosure' ? focusKey : undefined} autoFocus={focusAt === 'disclosure'} isDisabled={!!busy} onClick={() => decide({ pageAri: ari, disclosure: { release: true, byHand: true } })}>{FORM_BY_HAND}</Button>
                <Label labelFor={`exemption-${ari}`}>Exemption</Label>
                <Select id={`exemption-${ari}`} placeholder="Exemption" options={exemptions.map(e => ({ label: e.citation, value: e.id }))} onChange={o => setExemption(o?.value)} />
                <Textfield placeholder="How the exemption applies (required)" defaultValue={why} onChange={e => setWhy(e.target.value)} />
                <Button isDisabled={!!busy || !exemption || !why.trim()} onClick={() => decide({ pageAri: ari, disclosure: { release: false, exemptionId: exemption, explanation: why } })}>Withhold</Button>
              </Inline>
            </Stack>
          : c.file && !isEmail(c)
          ? <Stack space="space.050">
              {isWorkItemFile(c) && <Text>{WORK_ITEM_FILE_NOTE}</Text>}
              <Text>{`${FILE_NO_REDACT} ${mb(c.file.size)}, ${c.file.mimeType}.`}</Text>
              {fileOverCap(c) && <Text><Strong>{`This file is over ${mb(FILE_MAX_BYTES)}, too large to send from here.`}</Strong> Withhold it, or hand it over outside the app.</Text>}
              <Inline space="space.100" alignBlock="center">
                {!fileOverCap(c) && <Button key={focusAt === 'disclosure' ? focusKey : undefined} autoFocus={focusAt === 'disclosure'} isDisabled={!!busy} onClick={() => decide({ pageAri: ari, disclosure: { release: true } })}>Release whole</Button>}
                <Label labelFor={`exemption-${ari}`}>Exemption</Label>
                <Select id={`exemption-${ari}`} placeholder="Exemption" options={exemptions.map(e => ({ label: e.citation, value: e.id }))} onChange={o => setExemption(o?.value)} />
                <Textfield placeholder="How the exemption applies (required)" defaultValue={why} onChange={e => setWhy(e.target.value)} />
                <Button isDisabled={!!busy || !exemption || !why.trim()} onClick={() => decide({ pageAri: ari, disclosure: { release: false, exemptionId: exemption, explanation: why } })}>Withhold</Button>
              </Inline>
              {(!exemption || !why.trim()) && <Text>To withhold, pick an exemption and say how it applies.</Text>}
            </Stack>
          : <Stack space="space.050">
              <Text>{isWorkItem(c) ? WORK_ITEM_RELEASE_NOTE : isEmail(c) ? EMAIL_RELEASE_NOTE : 'Release sends the whole page to the requester as a file. If part of it is exempt, list the exact phrases to redact below, then pick the exemption and say how it applies. Images and attached files are never redacted, so withhold a page whose exempt material is in one.'}</Text>
              {suggestBlock(true)}
              <Inline space="space.100" alignBlock="center">
                <Button key={focusAt === 'disclosure' ? focusKey : undefined} autoFocus={focusAt === 'disclosure'} isDisabled={!!busy || (phrases.length > 0 && (!exemption || !why.trim()))} onClick={() => decide({ pageAri: ari, disclosure: phrases.length ? { release: true, redactions: phrases, exemptionId: exemption, explanation: why } : { release: true } })}>{phrases.length ? 'Release with redactions' : 'Release'}</Button>
                <Label labelFor={`exemption-page-${ari}`}>Exemption</Label>
                <Select id={`exemption-page-${ari}`} placeholder="Exemption" options={exemptionOptions} value={exemptionOptions.find(o => o.value === exemption) || null} onChange={o => setExemption(o?.value)} />
                <Textfield key={`why-${whyKey}`} placeholder="How the exemption applies (required)" defaultValue={why} onChange={e => setWhy(e.target.value)} />
                <Button isDisabled={!!busy || !exemption || !why.trim()} onClick={() => decide({ pageAri: ari, disclosure: { release: false, exemptionId: exemption, explanation: why } })}>Withhold</Button>
              </Inline>
              {(!exemption || !why.trim()) && <Text>To withhold, pick an exemption and say how it applies.</Text>}
              <Label labelFor={`redact-${ari}`}>Phrases to redact, one per line</Label>
              <TextArea id={`redact-${ari}`} defaultValue={redact} onChange={e => { setRedact(e.target.value); setMatches(null); }} />
              {phrases.length > 0 && <Text>Each phrase is matched exactly, in any letter case, and replaced with the exemption in brackets. The file goes out as plain text. If a phrase is not found, or can still be read afterwards, nothing is sent.</Text>}
              {phrases.length > 0 && <Inline space="space.100" alignBlock="center">
                <Button appearance="subtle" onClick={count}>Count matches</Button>
                {matches?.note && <Text>{matches.note}</Text>}
              </Inline>}
              {matches?.counts?.map(m => <Text key={m}>{m}</Text>)}
              {matches?.stop && <Text><Strong>A phrase with 0 matches stops the send.</Strong> Fix the phrase or remove it.</Text>}
              {phrases.some(p => readable(c.title, p)) && <Text><Strong>A phrase is in this record's title.</Strong> The title is printed in the letter, so this record can't be released with that phrase redacted. Pick an exemption, say how it applies, and withhold it with its title left out.</Text>}
              {phrases.some(p => readable(c.title, p)) && <Inline><Button isDisabled={!!busy || !exemption || !why.trim()} onClick={() => decide({ pageAri: ari, disclosure: { release: false, redactions: phrases.filter(p => readable(c.title, p)), exemptionId: exemption, explanation: why } })}>Withhold and leave the title out</Button></Inline>}
              {precedent && <Text><Strong>Selected decisions.</Strong> From the Attorney General's summary of {precedent.ord} ({precedent.agency}, {precedent.date}): "{precedent.quote}" Each decision turned on its own facts. Not legal advice.</Text>}
              {precedent && <Link href={precedent.url} openNewTab>{precedent.ord} on ag.ky.gov</Link>}
            </Stack>)}
      </Stack>
    </Box>
  );
}

// After a send or resolve, Jira's own status field still shows the old status until reload. view.refresh() re-reads
// the issue view (supported in jira:issuePanel). A failed refresh only leaves the old status on screen.
const refreshIssue = r => (r?.ledger?.responded ? view.refresh().catch(() => {}) : null);

const App = () => {
  const [v, setV] = useState(null);
  const [humans, setHumans] = useState([]);
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState(null); // the letter preview, in memory only
  const [drafting, setDrafting] = useState(''); // own flag, not busy: record buttons stay live while drafting
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [formLinks, setFormLinks] = useState(null); // whiteboard and database links, null until read
  // V19E: every call sends the ledger revision the panel last saw, so a write made on a stale view is refused (STALE_LINE).
  const revRef = useRef(0);
  useEffect(() => { revRef.current = v?.ledger?.rev || 0; }, [v]); // views set without apply (the draft loop's getLedger)
  const apply = r => { if (r?.error) setError(r.error); else setError(''); if (r?.issueKey) { revRef.current = r.ledger?.rev || 0; setV(r); } return r; };
  const call = (name, payload) => invoke(name, { ...(payload || {}), rev: revRef.current }).then(apply).catch(e => setError(e.message));
  // Review F18: after an action, focus goes to the next thing to decide (src/frontend/focus.js). moved counts the
  // actions; it stays 0 until the first one, so opening the panel moves no focus. from: the record acted on.
  const [moved, setMoved] = useState(0);
  const [picked, setPicked] = useState([]); // records ticked for "Mark N selected not responsive"
  const [movedFrom, setMovedFrom] = useState(null);
  const bump = from => r => { setMovedFrom(from); setMoved(m => m + 1); return r; };
  // Answered before (card S1): after a send, the letter is written into the graph when a connector is connected.
  // The send refreshes the issue view, so this runs whenever the panel shows a sent request: the first time it writes,
  // after that it returns what it wrote (a failed write is tried again).
  const [letterInGraph, setLetterInGraph] = useState(null);
  const sentAt = v?.ledger?.responded?.at;
  useEffect(() => { if (sentAt) invoke('letterToGraph').then(setLetterInGraph).catch(() => {}); }, [sentAt]);

  useEffect(() => { call('getLedger'); invoke('humans').then(setHumans).catch(() => {}); }, []);

  // A search that runs past SLOW_AFTER_MS says so, once per search. busy changes text on each step, so the
  // timer keys on whether a search is running, not on the text.
  const [slow, setSlow] = useState(false);
  const running = !!busy;
  useEffect(() => {
    if (!running) { setSlow(false); return undefined; }
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [running]);

  // A failed call must never leave the buttons disabled under "Searching the graph...". Each returns its error
  // text ('' when it worked), so "Run both searches" can show a failure after the other search has run.
  const search = async () => {
    setBusy('Searching the graph...');
    let err = '';
    try {
      let r = await invoke('search', { restart: true });
      while (r && !r.done && !r.error && !r.graphRefused) { setBusy(searchProgress('Searching the graph', r.progress)); r = await invoke('search'); }
      // The graph refused the app's server: the same search runs here, as you, and the server checks and saves it.
      if (r?.graphRefused) {
        setBusy('The graph refused the app\'s server, so the search is running from this browser, as you...');
        const s = await runSearch(r.scope, { tgFn: browserTg, now: Date.now, cloudId: r.cloudId, budgetMs: Infinity, concurrency: 5, exclude: r.exclude });
        setBusy('Checking the results against Jira and saving them...');
        r = await invoke('saveBrowserSearch', { candidates: s.candidates, graphItems: s.graphItems, run: s.run });
      }
      err = apply(r)?.error || '';
    } catch (e) { err = `${e.message} Press Search the graph to try again.`; setError(err); }
    finally { setBusy(''); }
    return err;
  };
  // The keyword search, then who worked on what it found (suggestCustodians). Neither searches the graph for records.
  const keyword = async () => {
    setBusy(KEYWORD_BUSY);
    let err = '';
    const r = await invoke('keywordSearch').then(apply).catch(e => { setError(e.message); return { error: e.message }; });
    if (r?.error) err = r.error;
    else if (r) {
      setBusy('Looking up who worked on these records...');
      try {
        let s = await invoke('suggestCustodians');
        // Refused on the server: trace the same pages from this browser, as you; the server keeps only real keyword hits.
        if (s?.graphRefused) {
          const traced = await Promise.all(s.jobs.map(async j => {
            const t = await paginate(browserTg, `custom:${j.opName}`, CUSTOM_QUERY, { queryKey: j.queryKey, queryParams: { pageAri: j.page.pageAri } }, 'customQuery');
            return { page: j.page, relation: j.relation, opName: j.opName, nodes: t.rows, errors: t.errors };
          }));
          s = await invoke('saveBrowserSuggestions', { traced });
        }
        err = apply(s)?.error || '';
      } catch (e) { err = e.message; setError(err); }
    }
    setBusy('');
    return err;
  };
  // Drafts (src/drafts/): after a search, one call at a time until done, as search does. A call that returns an
  // error has no done, so the loop exits on error and the error stays on screen. One loop at a time (draftRunning,
  // a ref, so it holds before the next render). The loop merges only the draft fields into the current view: an
  // answer that read the ledger before a hand decision must not put the older records back. The ledger is read
  // again at the end, on success only, without touching the error line. STALL_CALLS calls in a row that draft nothing
  // (the model timing out or erroring each time, src/drafts/loop.js) stop the loop with stalledLine of the last model
  // error seen: a refusal by Forge LLMs is said as one. That line sits under the drafting line with a Draft again
  // button (stalled), not in the error box. A site without Forge LLMs ends it with one plain line (draftNote).
  const draftRunning = useRef(false);
  const [draftNote, setDraftNote] = useState('');
  const [stalled, setStalled] = useState('');
  const mergeDrafts = r => { if (r && 'drafts' in r) setV(old => old && { ...old, drafts: r.drafts, draftProgress: r.draftProgress, staleDrafts: r.staleDrafts }); };
  const runDrafts = async (payload = {}) => {
    if (draftRunning.current) return null;
    draftRunning.current = true;
    setDrafting('Drafting...');
    setStalled('');
    try {
      let r = await invoke('draft', payload), stall = stallStart(v?.draftProgress), lastErr = null;
      while (r && !r.done && !r.error) {
        mergeDrafts(r);
        if (r.modelError) lastErr = r.modelError;
        stall = trackStall(stall, r.progress, r.modelError);
        if (stall.still >= STALL_CALLS) { setStalled(stalledLine(lastErr)); return stalledLine(lastErr); }
        if (r.progress) setDrafting(draftingLine(r.progress));
        r = await invoke('draft');
      }
      mergeDrafts(r);
      if (r?.unavailable) setDraftNote(r.unavailable);
      if (r?.error) setError(r.error);
      else { const l = await invoke('getLedger'); if (l?.issueKey && !l.error) setV(l); }
      return r?.error || null;
    } catch (e) { setError(e.message); return e.message; }
    finally { draftRunning.current = false; setDrafting(''); }
  };
  // "Draft the whole response": the draft loop to done, then the letter as it would go out. Nothing is saved. If
  // drafting stops, the preview still comes from the decisions there are, with one line saying drafting stopped.
  const wholeResponse = async () => {
    setPreview(null);
    const stopped = !!(await runDrafts());
    try { const r = await invoke('letterPreview'); if (r?.error) setError(r.error); else setPreview({ ...r, stopped }); } catch (e) { setError(e.message); }
  };
  const searchThenDraft = async () => { const err = await search(); bump(null)(); if (!err) await runDrafts(); };
  const keywordThenDraft = async () => { const err = await keyword(); bump(null)(); if (!err) await runDrafts(); };
  // Graph first, then keyword. If one fails, its error shows and the other still runs and shows its result.
  const both = async () => {
    const g = await search();
    const k = await keyword();
    setError(joinErrors(g, k));
    bump(null)();
    if (!g && !k) await runDrafts();
  };
  // Drafting moves on only while the panel is open, so it picks up again when the panel opens (src/drafts/loop.js,
  // resumeOnOpen). Once per open, and never while a search runs: the search buttons wait for drafting, not the reverse.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !v || busy) return;
    resumed.current = true;
    if (resumeOnOpen(v)) runDrafts();
  }, [v, busy]);
  // Send: the ref holds before the next render, so a double click posts one letter, not two.
  const sendingRef = useRef(false);
  const [attest, setAttest] = useState({ confirmed: false, role: 'Records officer' });
  // The statement names a partial search (withIncomplete), so a new count clears the tick: the clerk reads it again.
  const failedNow = v?.graphFailed || 0;
  useEffect(() => { setAttest(a => (a.confirmed ? { ...a, confirmed: false } : a)); }, [failedNow]);
  // Agree on one draft. The ref holds before the next render, so a double click sends one accept.
  const accepting = useRef(false);
  const [acceptingAri, setAccepting] = useState('');
  // redact (card T4): the suggested phrases the clerk ticked on a draft that releases, and how the exemption applies.
  const agree = async (pageAri, redact = null) => {
    if (accepting.current) return;
    accepting.current = true;
    setAccepting(pageAri);
    try { await call('acceptDraft', { pageAri, ...(redact || {}) }).then(bump(pageAri)); } finally { accepting.current = false; setAccepting(''); }
  };
  // Suggested redactions (card T4): asked one record at a time and held here, never on v. The server keeps each
  // record's list by record version, so asking again when the panel opens costs no model call. The first
  // SUGGEST_AUTO_MAX rows that want them are asked without a click, once drafting is done; any other row has the button.
  const [sugs, setSugs] = useState({});
  const asked = useRef(new Set());
  const suggest = async pageAri => {
    asked.current.add(pageAri);
    setSugs(old => ({ ...old, [pageAri]: { loading: true } }));
    const r = await invoke('suggestRedactions', { pageAri }).catch(() => null);
    const got = r?.suggestions ? { suggestions: r.suggestions, cut: !!r.cut, note: r.note } : { error: r?.error || SUGGEST_FAILED };
    setSugs(old => ({ ...old, [pageAri]: got }));
    return got; // Agree on a release waits for this (agreeStep)
  };
  // Rows the view says have a kept list are fetched together, once each: one resolver call and one ledger read for
  // all of them. A row that comes back empty-handed (its record has a new version) is asked on its own like the rest.
  const triedKept = useRef(new Set());
  const suggestKept = async pageAris => {
    pageAris.forEach(a => triedKept.current.add(a));
    setSugs(old => ({ ...old, ...Object.fromEntries(pageAris.map(a => [a, { loading: true }])) }));
    const r = await invoke('keptRedactions', { pageAris }).catch(() => null);
    const got = pageAris.filter(a => r?.byAri?.[a]?.suggestions);
    got.forEach(a => asked.current.add(a));
    setSugs(old => ({ ...old, ...Object.fromEntries(pageAris.map(a => [a, got.includes(a) ? { suggestions: r.byAri[a].suggestions, cut: !!r.byAri[a].cut } : undefined])) }));
  };
  const suggesting = useRef(false);
  useEffect(() => {
    if (!v?.ledger || v.ledger.responded || drafting || suggesting.current || v.drafts?.unavailable || !isKentucky(jurisdictionOf(v.ledger))) return;
    const next = Object.keys(v.ledger.records).filter(a => !asked.current.has(a)
      && wantsSuggestions(v.ledger.records[a], v.drafts?.byAri?.[a], { stale: !!v.staleDrafts?.includes(a) }));
    const step = nextSuggestStep({ wanting: next, asked: asked.current.size, kept: v.keptSuggestions, tried: triedKept.current, max: SUGGEST_AUTO_MAX });
    if (!step) return;
    suggesting.current = true;
    (step.kept ? suggestKept(step.kept) : suggest(step.one)).finally(() => { suggesting.current = false; setSugs(old => ({ ...old })); });
  }, [v, drafting, sugs]);
  // Agree with a decision sent on an earlier request (card S2). Shares the ref, so one accept is in flight at a time.
  // A refusal (the page changed a moment ago, say) reads the versions again, so the row says what the server saw.
  // read: the versions pageVersions answered, and for which record set. Own state, not on v: a resolver answer that
  // read the stored versions before pageVersions wrote them (suggestCustodians after a keyword search) would put back
  // a list without the new records, and Decided before would say "couldn't be read" (judge run Dec 7, DRIFT 7).
  const [read, setRead] = useState(null);
  const agreeEarlier = async (pageAri, opened) => {
    if (accepting.current) return;
    accepting.current = true;
    setAccepting(pageAri);
    try {
      const r = await call('agreeEarlier', { pageAri, opened });
      if (r?.error) await invoke('pageVersions').then(x => { if (x && 'versions' in x) setRead(old => old && { ...old, versions: x.versions }); }).catch(() => {});
    } finally { accepting.current = false; setAccepting(''); }
  };
  // Add puts the person in the scope form only. The clerk still saves the scope, then searches.
  const addCustodian = p => {
    const s = draft?.scope || v.ledger.scope;
    if (s.custodians.some(c => c.accountId === p.accountId)) return;
    setDraft({ scope: { ...s, custodians: [...s.custodians, { name: p.name, accountId: p.accountId }] }, at: Date.now() });
  };

  // Computed once per record set (a search or a load), not on every decision: see recordOrder.
  const recordSet = v?.ledger ? [v.ledger.runs.length, ...Object.keys(v.ledger.records).sort()].join('|') : '';
  const listed = useMemo(() => (v?.ledger ? recordOrder(v.ledger.records, v.order) : []), [recordSet]);
  // "Edited after receipt": the version lines load after the list renders, so they never slow it down.
  // Not asked on a sent or sending request: there the resolver only hands back the stored lines, which getLedger
  // already returned as v.versions, and asking would read the whole ledger from storage once more.
  const readKey = `${recordSet}#${v?.ledger?.received}`;
  useEffect(() => {
    if (recordSet && !v.ledger.responded && !v.ledger.sending) invoke('pageVersions').then(r => { if (r && 'versions' in r) setRead({ key: readKey, versions: r.versions }); }).catch(() => {});
  }, [readKey]);
  // Decided before waits for the versions read for this record set (null: nothing is said yet). The version lines use
  // the stored ones until then.
  const freshVersions = read?.key === readKey ? read.versions : null;
  const versions = freshVersions || v?.versions;
  // Whiteboard and database links (card #3), read from Confluence as the clerk once the list is on screen.
  // Own state, not on v: every resolver answer replaces v.
  const hasForms = !!v?.ledger && Object.values(v.ledger.records).some(r => r.candidate.form);
  useEffect(() => {
    if (recordSet && hasForms) invoke('formLinks').then(r => setFormLinks(r?.links || {})).catch(() => setFormLinks({}));
  }, [recordSet, hasForms]);

  if (!v) return error ? <SectionMessage appearance="error"><Text>{error} Reload the page to try again.</Text></SectionMessage> : <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Loading this request's search record...</Text></Inline>;
  const allRecs = v.ledger ? listed.filter(ari => v.ledger.records[ari]).map(ari => [ari, v.ledger.records[ari]]) : [];
  // Work item records (card T1, src/retrieval/workitems.js) are their own group under the records: never in
  // "Records: N", the split, the path picture or the answer key. Each work item is followed by its attached files.
  // Emails from a custodian's mailbox (src/mail) are a group too, kept in thread order: a title says little about a reply.
  const emailRows = allRecs.filter(([, r]) => isEmail(r.candidate)).sort(emailOrder);
  const recs = allRecs.filter(([, r]) => !inWorkItemGroup(r.candidate) && !isEmail(r.candidate));
  const workItems = allRecs.filter(([, r]) => isWorkItem(r.candidate));
  const workItemRows = workItems.flatMap(w => [w, ...allRecs.filter(([, r]) => isWorkItemFile(r.candidate) && r.candidate.file.taskKey === w[1].candidate.workItem.key)]);
  const workItemCount = v.ledger?.runs.at(-1)?.coverage?.workItemRecords || null; // { listed, rest } from the last graph search
  // Two groups, each in the order above: records that share words with the request or phrase, then the rest (G1b).
  const split = splitByWords(v.ledger?.requestText, v.ledger?.scope?.keywordPhrase,
    recs.map(([ari, rec]) => ({ ari, rec, title: rec.candidate.title, keyword: !!rec.keyword, paths: rec.candidate.paths || [] })));
  // Decided before (card S2): each earlier decision against the page's version as the panel last read it.
  const earlierFacts = v.ledger && !v.ledger.responded ? decidedFacts(v.ledger, v.earlier, freshVersions) : {};
  const earlierLine = decidedSummary(earlierFacts, recs.length);
  const answered = v.ledger ? answeredBeforeLines(lastMail(v.ledger.runs)?.letters, v.ledger.requestKey) : [];
  const order = [...split.shares, ...split.rest].map(x => [x.ari, x.rec]).concat(emailRows, workItemRows);
  const target = moved ? nextFocus(order, { from: movedFrom, leads: v.leads || [], attest: !!v.check?.ok && !v.ledger?.responded, search: !!v.ledger && !v.ledger.responded }) : null;
  const canGraph = !!v.ledger?.scope?.custodians?.length, canKeyword = !!v.ledger?.scope?.keywordPhrase;
  const searchFocus = target?.at === 'search' ? (canGraph && canKeyword ? 'both' : canGraph ? 'graph' : canKeyword ? 'keyword' : null) : null;
  const focusKey = moved ? `focus-${moved}` : undefined;
  // Bulk marking of any subset: ticked records still undecided (a decision made since drops one from the selection).
  const pickedOpen = picked.filter(a => v.ledger?.records[a] && !v.ledger.records[a].relevance);
  const pickOf = ari => (!v.ledger || v.ledger.responded || v.ledger.records[ari]?.relevance ? null
    : { on: pickedOpen.includes(ari), set: on => setPicked(p => (on ? [...p.filter(a => a !== ari), ari] : p.filter(a => a !== ari))) });
  const titleOut = v.ledger ? titleHidden(v.ledger) : () => false;
  const row = ([ari, rec]) => <RecordRow key={ari} titleOut={titleOut(rec)} pick={pickOf(ari)} focusAt={target?.ari === ari ? target.at : undefined} focusKey={focusKey} ky={isKentucky(jurisdictionOf(v.ledger))} federal={jurisdictionOf(v.ledger).exemptions === 'foia'} harm={v.ledger.foreseeableHarm?.[ari] || ''} saveHarm={p => call('setForeseeableHarm', p)} earlier={earlierFacts[ari]} agreeEarlier={agreeEarlier} ari={ari} rec={rec} paths={v.paths[ari] || []} exemptions={v.exemptions} decide={p => call('decide', p).then(bump(p.pageAri))} busy={busy} sent={!!v.ledger.responded} keyed={!!v.answerKey?.keyed.includes(ari)} version={{ f: versions?.[ari], received: v.ledger.received, choice: v.ledger.versionChoice?.[ari], choose: which => call('chooseVersion', { pageAri: ari, which }) }} link={formLinks ? (formLinks[ari] || null) : undefined} drafted={v.drafts?.byAri?.[ari]} stale={!!v.staleDrafts?.includes(ari)} agree={agree} redraft={pageAri => runDrafts({ redraft: pageAri })} drafting={drafting} acceptingAri={acceptingAri} sug={sugs[ari]} suggest={suggest} />;
  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <NextStep step={nextStep(v.snapshot?.next, { attested: attest.confirmed, canGraph, canKeyword, graphRan: v.ledger?.runs.length > 0, keywordRan: !!v.ledger?.keywordRun || busy === KEYWORD_BUSY })} busy={!!busy} drafting={!!drafting} on={{ both, graph: searchThenDraft, keyword: keywordThenDraft, go: bump(null) }} />
      {v.ledger && <Clock v={v} call={call} />}
      <Proposal v={v} onLoad={setDraft} />
      {/* The draft stays until the save answers with the new view (kept on a refused save), then the key moves to the saved scope. */}
      <ScopeForm key={scopeFormKey(v.ledger, draft)} v={v} draft={draft} humans={humans} onSample={() => setDraft({ scope: v.suggested, at: Date.now() })} onSave={async p => { const r = await call('saveScope', p); if (r?.issueKey) { setDraft(null); bump(null)(); } }} />
      {v.ledger && (
        <Stack space="space.150">
          {!v.ledger.responded && (
            <ButtonGroup>
              <Button appearance="primary" isDisabled={!!busy || !!drafting || !v.ledger.scope.custodians.length || !v.ledger.scope.keywordPhrase} onClick={both} key={searchFocus === 'both' ? focusKey : undefined} autoFocus={searchFocus === 'both'}>Run both searches</Button>
              <Button isDisabled={!!busy || !!drafting || !v.ledger.scope.custodians.length} onClick={searchThenDraft} key={searchFocus === 'graph' ? focusKey : undefined} autoFocus={searchFocus === 'graph'}>Search the graph</Button>
              <Button isDisabled={!!busy || !!drafting || !v.ledger.scope.keywordPhrase} onClick={keywordThenDraft} key={searchFocus === 'keyword' ? focusKey : undefined} autoFocus={searchFocus === 'keyword'}>Run keyword search</Button>
            </ButtonGroup>
          )}
          {!v.ledger.responded && v.indexLine && busy !== KEYWORD_BUSY && <SectionMessage appearance="warning"><Text>{v.indexLine}</Text></SectionMessage>}
          <Say>{!v.ledger.responded && v.directLine && busy !== KEYWORD_BUSY && <Text>{v.directLine}</Text>}</Say>
          {!v.ledger.responded && !v.ledger.scope.custodians.length && <Text>Add at least one custodian and save the scope to search the graph. Run both searches needs a custodian and a keyword phrase. Run the keyword search to see who worked on the records it finds.</Text>}
          <Say>{(busy || drafting) && <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>{busy || drafting}</Text></Inline>}</Say>
          {slow && <Text>{SLOW_LINE}</Text>}
          <People g={v.ledger.suggestions} saved={v.ledger.scope.custodians} draft={draft?.scope?.custodians} onAdd={v.ledger.responded ? null : addCustodian} />
          <Leads leads={v.leads} call={(n, p) => call(n, p).then(bump(null))} focusId={target?.lead} focusKey={focusKey} busy={busy} sealed={!!(v.ledger.responded || v.ledger.sending)} />
          {v.coverage && (
            <SectionMessage appearance={v.graphFailed ? 'warning' : coverageTone(v.coverage)} title="What this search covered">
              {v.graphFailed > 0 && <Text><Strong>{incompleteLine(v.graphFailed)}</Strong></Text>}
              {v.snapshot?.counts && <Text>{coverageSummaryLine(v.snapshot.counts)}</Text>}
              {v.snapshot?.ackLine && <Text>{v.snapshot.ackLine}</Text>}
              {v.coverage.map((l, i) => <Text key={i}>{l}</Text>)}
            </SectionMessage>
          )}
          {recs.length > 0 && <Heading as="h4">{recordsHeading(recs.map(([, r]) => r))}{busy === KEYWORD_BUSY ? KEYWORD_PENDING : ''}</Heading>}
          {v.answerKey && <Text>{v.answerKey.line}</Text>}
          {v.typedScope && <Text>{NO_ANSWER_KEY_LINE}</Text>}
          {(answered.length > 0 || earlierLine) && <Heading as="h5">Before you decide</Heading>}
          {answered.map(l => <Text key={l}>{l}</Text>)}
          {earlierLine && <Text>{earlierLine}</Text>}
          {v.drafts?.model && allRecs.length > 0 && <Text>{DRAFT_HEADER}</Text>}
          {(v.drafts?.unavailable || draftNote) && <Text>{v.drafts?.unavailable || draftNote}</Text>}
          {stalled && !drafting && !v.ledger.responded && <Inline space="space.100" alignBlock="center"><Text>{stalled}</Text><Button isDisabled={!!busy} onClick={() => runDrafts()}>{DRAFT_AGAIN}</Button></Inline>}
          {v.notice && <Text>{v.notice}</Text>}
          {v.bulkAccept && v.confidentCount > 0 && !v.ledger.responded && <Button isDisabled={!!busy || !!drafting} onClick={() => call('acceptConfident').then(bump(null))}>{bulkAcceptLine(v.confidentCount)}</Button>}
          {allRecs.length > 0 && !v.ledger.responded && <Inline><Button isDisabled={!!busy || !!drafting} onClick={wholeResponse}>{PREVIEW_BUTTON}</Button></Inline>}
          {preview && !v.ledger.responded && (() => {
            const open = (preview.withheld || []).filter(a => v.ledger.records[a] && !v.ledger.records[a].relevance && v.drafts?.byAri?.[a]?.draft);
            const need = v.need || { w: 0, a: 0, x: 0 }; // from the view, so it falls after each Agree
            return (
              <SectionMessage appearance="information" title="Letter preview">
                {preview.stopped && <Text>{PREVIEW_STOPPED}</Text>}
                <Text>{PREVIEW_NOTE}</Text>
                {preview.filesLeftOut && <Text>{PREVIEW_NO_SHA}</Text>}
                <Stack space="space.050">{preview.letter.split('\n').map((l, i) => l ? <Text key={i}>{l}</Text> : <Text key={i}> </Text>)}</Stack>
                {need.w + need.a + need.x > 0 && <Heading as="h5">{stillNeedLine(need)}</Heading>}
                {open.map(a => {
                  const d = v.drafts.byAri[a].draft;
                  return (
                    <Stack key={a} space="space.050">
                      <Text><Strong>{v.ledger.records[a].candidate.title}</Strong> {draftLine(d, v.exemptions)}</Text>
                      <Text>"{d.quote}" {DRAFT_FOUND}</Text>
                      <Text>{d.explanation}</Text>
                      <Button appearance="primary" isDisabled={!!busy || !!drafting || !!acceptingAri} onClick={() => agree(a)}>Open and agree</Button>
                    </Stack>
                  );
                })}
              </SectionMessage>
            );
          })()}
          {recs.length > 0 && <Text>{sharesWordsLine(split.shares.length, recs.length)}</Text>}
          {!busy && allRecs.length === 0 && (v.ledger.runs.length > 0 || !!v.ledger.keywordRun) && <Text>{ZERO_RESULTS_LINE}</Text>}
          {busy !== KEYWORD_BUSY && <CompareSearches c={v.compare} />}
          {recs.length > 0 && <Text>Sorted so records whose title, linked work item or keyword hit share words with the request come first. The order is a reading aid. Every record still needs your decision.</Text>}
          {recs.length > 0 && <PathPicture records={[...split.shares, ...split.rest].map(x => x.rec)} custodians={(v.ledger.scope.custodians || []).map(c => c.name)} />}
          <Stack space="space.100">
            {split.shares.map(x => row([x.ari, x.rec]))}
          </Stack>
          {split.rest.length > 0 && <Text>{otherRecordsLine((v.ledger.scope.custodians || []).map(c => c.name), split.rest.length)}</Text>}
          {split.rest.length > 0 && (
            <Stack space="space.100">
              {split.rest.map(x => row([x.ari, x.rec]))}
            </Stack>
          )}
          {emailRows.length > 0 && <Heading as="h4">{emailsHeading(emailRows.length)}</Heading>}
          {emailRows.length > 0 && <Stack space="space.100">{emailRows.map(row)}</Stack>}
          {workItems.length > 0 && <Heading as="h4">{lawOf(v.ledger).localize(workItemsHeading(workItems.length))}</Heading>}
          {workItemRows.length > 0 && (
            <Stack space="space.100">
              {workItemRows.map(row)}
            </Stack>
          )}
          {workItemCount?.rest > 0 && <Text>{workItemsRestLine(workItemCount.rest, workItems.length)}</Text>}
          <BlindSpot runAt={v.ledger.runs.at(-1)?.at} busy={busy} />
          {!v.ledger.responded && <MarkSelected aris={pickedOpen} call={(n, p) => call(n, p).then(bump(null))} busy={busy} onDone={() => setPicked([])} />}
          <MarkRest recs={allRecs} call={(n, p) => call(n, p).then(bump(null))} busy={busy} />
          <Archive runs={v.ledger.runs} />
          <Heading as="h4">Collection tasks</Heading>
          {v.ledger.collectionTasks.map((t, i) => t.issueKey ? null : (
            <Inline key={t.source} space="space.100" alignBlock="center">
              <Label labelFor={`task-${i}`}>{t.source}</Label>
              <Select id={`task-${i}`} options={STATUSES} value={{ label: t.status, value: t.status }} onChange={o => call('setCollectionTask', { index: i, status: o.value })} />
            </Inline>
          ))}
          <Custodians v={v} call={call} busy={busy} setBusy={setBusy} draft={runDrafts} bump={bump} />
          {isKentucky(jurisdictionOf(v.ledger)) && <Delay v={v} busy={busy} onSave={delay => call('setDelay', { delay })} onNotice={async delay => { setBusy('Sending the delay notice...'); await call('sendDelayNotice', { delay }); setBusy(''); }} onClear={() => call('clearDelayNotice')} />}
          {v.unfinished && (
            <SectionMessage appearance="warning" title="Unfinished send">
              <Text>{v.unfinished}</Text>
              <Text>If the letter is not on the request, clear the unfinished send and press Send again. If it is, attach any missing files by hand.</Text>
              <Button isDisabled={!!busy} onClick={() => call('clearSending')}>Clear the unfinished send</Button>
            </SectionMessage>
          )}
          {v.ledger.responded
            ? <SectionMessage appearance="success" title={`Response sent ${localDate(v.ledger.responded.at)}`}>
                <Text>The letter and the released records were posted as public replies.</Text>
                <Text><Link href={v.ledger.responded.logPageUrl} openNewTab>Production log page in Confluence</Link></Text>
                {v.ledger.responded.declaration?.url && <Text><Link href={v.ledger.responded.declaration.url} openNewTab>Search declaration in Confluence</Link></Text>}
                <Text>Search record {v.hash.slice(0, 16)}</Text>
                {v.snapshot?.ackLine && <Text>{v.snapshot.ackLine}</Text>}
                {!v.ledger.responded.resolved && <Text>The request was not resolved. {v.ledger.responded.resolveNote || ""}</Text>}
                {v.ledger.delay?.availableOn && !v.ledger.delivered && <Text>Records promised for {v.ledger.delay.availableOn}. The request stays on the docket until they are marked delivered.</Text>}
                {v.ledger.delivered && <Text>Delayed records marked delivered {localDate(v.ledger.delivered.at)}.</Text>}
                {busy && <Text>{busy}</Text>}
                {!v.ledger.responded.resolved && <Button isDisabled={!!busy} onClick={async () => { setBusy('Resolving...'); await call('resolve').then(refreshIssue); setBusy(''); }}>Resolve request</Button>}
                {v.ledger.delay?.availableOn && !v.ledger.delivered && <Button isDisabled={!!busy} onClick={async () => { setBusy('Marking the records delivered...'); await call('markDelivered'); setBusy(''); }}>Mark delayed records delivered</Button>}
                {isKentucky(jurisdictionOf(v.ledger)) && <Button isDisabled={!!busy} onClick={async () => { setBusy('Posting the internal note...'); await call('draftAppeal'); setBusy(''); }}>Draft appeal response</Button>}
                {v.notice && <Text>{v.notice}</Text>}
                {error && <Text>{error}</Text>}
              </SectionMessage>
            : <SectionMessage appearance={v.snapshot?.next?.state === 'stopped' ? 'warning' : v.check.ok && attest.confirmed ? 'success' : 'information'} title={gateTitle(v.snapshot?.next, attest.confirmed)}>
                {v.check.reasons.filter(r => r !== gateTitle(v.snapshot?.next, attest.confirmed)).map(r => <Text key={r}>{r}</Text>)}
                {v.graphFailed > 0 && <Text><Strong>{incompleteLine(v.graphFailed)}</Strong></Text>}
                {v.snapshot?.ackLine && <Text><Strong>{INCOMPLETE_ACK_LINE}</Strong></Text>}
                {v.snapshot?.next?.state === 'review-failed' && <Button isDisabled={!!busy} onClick={async () => { setBusy('Recording the acknowledgment...'); await call('acknowledgeIncomplete'); setBusy(''); }}>{ACK_BUTTON}</Button>}
                {v.check.ok && clockLine(v.ledger) && <Text>{clockLine(v.ledger)}</Text>}
                <Text>Search record {v.hash.slice(0, 16)}</Text>
                {busy && <Text>{busy}</Text>}
                {error && <Text>{error}</Text>}
                <PhraseStop stop={v.ledger.phraseStop} busy={busy} onConfirm={async () => { setBusy('Saving...'); await call('confirmPhrases'); setBusy(''); }} />
                {v.check.ok && <Attest attest={attest} setAttest={setAttest} failed={v.graphFailed || 0} focusKey={target?.at === 'attest' ? focusKey : undefined} />}
                <Button appearance="primary" isDisabled={!v.check.ok || !!busy || !attest.confirmed} onClick={async () => { if (sendingRef.current) return; sendingRef.current = true; setBusy('Sending the response...'); try { await call('respond', { attest: { ...attest, graphFailed: v.graphFailed || 0 } }).then(refreshIssue); } finally { sendingRef.current = false; setBusy(''); } }}>Send response and resolve</Button>
              </SectionMessage>}
          {v.ledger.responded && letterInGraphLine(letterInGraph) && <Text>{letterInGraphLine(letterInGraph)}</Text>}
          {v.ledger.responded && <CheckRecord />}
          {v.ledger.responded && <Rerun />}
        </Stack>
      )}
    </Stack>
  );
};

// Custodians answer for email, shared drives and paper (src/ledger/collect.js). Opt-in: until the
// clerk presses Ask custodians nothing here changes the response.
function Custodians({ v, call, busy, setBusy, draft, bump }) {
  const tasks = v.ledger.collectionTasks.filter(t => t.issueKey);
  const sent = !!v.ledger.responded;
  const [sampleError, setSampleError] = useState('');
  const unasked = v.ledger.scope.custodians.filter(c => !tasks.some(t => t.custodian.accountId === c.accountId));
  // done runs before the drafts, which take a while. Returns whether it worked. Emails are drafted like pages.
  const run = async (label, name, payload, done = () => {}) => {
    setBusy(label);
    const r = await call(name, payload), ok = !!r && !r.error;
    setBusy('');
    if (ok) done();
    if (ok && r.mailboxes?.length && !r.ledger?.responded) draft();
    return ok;
  };
  // The sample button goes away once it has worked, so focus moves to the new mailbox's own button (its summary is just above).
  const [had, setHad] = useState(null);
  const trySample = async () => {
    setSampleError('');
    setBusy('Attaching the sample mailbox...');
    const r = await invoke('attachSampleMailbox').catch(e => ({ error: e.message }));
    if (r.error) { setBusy(''); setSampleError(r.error); return; }
    setHad((v.mailboxes || []).map(m => m.id));
    await run('Reading the mailbox...', 'refreshCollection');
  };
  return (
    <Stack space="space.100">
      {!sent && unasked.length > 0 && <Text>{askCustodiansIntro(mailSearchedIn(v.ledger))}</Text>}
      <ButtonGroup>
        {!sent && unasked.length > 0 && <Button isDisabled={!!busy} onClick={() => run('Asking custodians...', 'askCustodians')}>{tasks.length ? `Ask ${unasked.map(c => c.name).join(', ')}` : 'Ask custodians'}</Button>}
        {tasks.length > 0 && <Button appearance="subtle" isDisabled={!!busy} onClick={() => run('Reading the custodians\' answers...', 'refreshCollection')}>Refresh answers</Button>}
      </ButtonGroup>
      {v.lateFiles && <Text>{v.lateFiles}</Text>}
      {v.sampleMailbox && (
        <Stack space="space.050">
          <Text>No mailbox to try? This puts a fictional .mbox export on the custodian's task, the way a custodian would attach their own. Silcrow then reads it and lists the emails that lead back to this request.</Text>
          <Inline><Button isDisabled={!!busy} onClick={trySample}>Try it with a sample mailbox</Button></Inline>
          <Say role="alert">{sampleError && <Text>{sampleError}</Text>}</Say>
        </Stack>
      )}
      {(v.mailboxes || []).map(m => <Mailbox key={m.id} m={m} sent={sent} busy={busy} focus={!!had && !had.includes(m.id)} onAdd={n => run('Adding the email...', 'addEmail', { id: m.id, n }, bump(`file:${m.id}#${n}`))} />)}
      {tasks.map(t => <CustodianRow key={t.issueKey} t={t} sent={sent} onClose={reason => call('closeCollection', { issueKey: t.issueKey, reason })} />)}
    </Stack>
  );
}

// A custodian's mailbox: how many emails were read, how the listed ones were found, and the ones not listed, on request.
function Mailbox({ m, sent, busy, focus, onAdd }) {
  const [rest, setRest] = useState(null);
  const load = async () => { setRest({ note: 'Reading the mailbox...' }); setRest(await invoke('mailboxRest', { id: m.id }).catch(e => ({ error: e.message }))); };
  return (
    <Box padding="space.100" backgroundColor="color.background.neutral.subtle">
      <Stack space="space.050">
        <Text>{m.text}</Text>
        {m.rest > 0 && <Inline><Button appearance="subtle" autoFocus={focus} onClick={() => (rest ? setRest(null) : load())}>{rest ? 'Hide the emails not listed' : `Show the ${m.rest === 1 ? '1 email' : `${m.rest} emails`} not listed`}</Button></Inline>}
        <Say>{rest && <Text>{rest.note || rest.error || `${rest.emails.length === 1 ? '1 email' : `${rest.emails.length} emails`} shown below.`}</Text>}</Say>
        {(rest?.emails || []).map(e => (
          <Inline key={e.n} space="space.100" alignBlock="center" shouldWrap>
            <Text>{`${e.date}, ${e.from}: ${e.subject}`}</Text>
            {!sent && <Button appearance="subtle" isDisabled={!!busy} onClick={async () => { if (await onAdd(e.n)) setRest(null); }}>{`Add as a record: ${emailLabel(e.subject, e.from)}`}</Button>}
          </Inline>
        ))}
      </Stack>
    </Box>
  );
}

// The email as a release would send it, read from the mailbox when the clerk asks.
// label: the subject and sender, so each email's button has its own name (UI Kit's Button takes no aria-label).
function EmailText({ ari, label }) {
  const [mail, setMail] = useState(null);
  const read = async () => { setMail({ note: 'Reading the email...' }); setMail(await invoke('readEmail', { pageAri: ari }).catch(e => ({ error: e.message }))); };
  return (
    <Stack space="space.050">
      <Inline><Button appearance="subtle" onClick={() => (mail ? setMail(null) : read())}>{`${mail ? 'Hide' : 'Read'} the email: ${label}`}</Button></Inline>
      <Say>{mail && <Text>{mail.note || mail.error || 'Email shown below.'}</Text>}</Say>
      {mail?.body && <CodeBlock text={mail.body} shouldWrapLongLines showLineNumbers={false} />}
    </Stack>
  );
}

function CustodianRow({ t, sent, onClose }) {
  const [reason, setReason] = useState('');
  const state = t.closed ? `Closed ${t.closed.at}. Your note: ${t.closed.reason}`
    : t.status === 'asked' ? 'Waiting for an answer.'
    : t.answer === 'nothing further' ? `Answered ${t.answeredAt}: nothing further.`
    : `Answered ${t.answeredAt}. Read the answer, then close the task with what the agency did.`;
  const lozenge = t.closed ? ['default', 'Closed'] : t.status === 'asked' ? ['inprogress', 'Waiting'] : t.answer === 'nothing further' ? ['success', 'Answered'] : ['moved', 'Needs you'];
  return (
    <Box padding="space.100">
      <Stack space="space.050">
        <Box><Lozenge appearance={lozenge[0]}>{lozenge[1]}</Lozenge></Box>
        <Text>{`${t.custodian.name}, ${t.issueKey}: asked ${t.askedAt}, due ${t.due}. ${state}`}</Text>
        {t.note && <Text>{`Their comment: "${t.note}"`}</Text>}
        {!sent && !t.closed && !(t.status === 'answered' && t.answer === 'nothing further') && (
          <Inline space="space.100" alignBlock="center">
            <Textfield placeholder="Note for the letter: what the agency did instead" defaultValue={reason} onChange={e => setReason(e.target.value)} />
            <Button appearance="subtle" isDisabled={!reason.trim()} onClick={() => onClose(reason)}>Close with this note</Button>
          </Inline>
        )}
      </Stack>
    </Box>
  );
}

// "Who worked on this?": people connected to the keyword hits through work items they are assigned or
// reported (src/retrieval/people.js). Each is named with the work item that connects them.
// The search lead ledger (src/ledger/leads.js): each person or space the graph surfaced that the scope doesn't cover.
// The clerk records what was done about each; until then Send and Jira's Resolve refuse. Agents can list leads, never
// dispose of them. Labels match DISPOSITIONS in leads.js, which the panel can't import (it reads node:crypto).
const LEAD_KINDS = [['searched', 'Searched'], ['out-of-scope', 'Out of scope'], ['inaccessible', 'Inaccessible'], ['unavailable', 'Unavailable']];
const leadLabel = k => LEAD_KINDS.find(([id]) => id === k)?.[1] || k;
function Leads({ leads, call, busy, sealed, focusId, focusKey }) {
  const [notes, setNotes] = useState({});
  const [bulk, setBulk] = useState('');
  if (!leads?.length) return null;
  const open = leads.filter(l => !l.disposition);
  return (
    <SectionMessage appearance={open.length ? 'warning' : 'success'} title={open.length ? `Leads to follow: ${open.length} of ${leads.length} open` : `Leads to follow: all ${leads.length} recorded`}>
      <Text>The graph surfaced these and the scope doesn't cover them. Add a person to the scope, or record what you did about each one. The search declaration lists every lead and what you recorded.</Text>
      {leads.map(l => (
        <Stack key={l.id} space="space.050">
          <Text><Strong>{l.label}</Strong>{`: ${l.via}.`}</Text>
          {l.disposition
            ? <Inline space="space.100" alignBlock="center">
                <Lozenge appearance={l.disposition.kind === 'searched' ? 'success' : 'default'}>{leadLabel(l.disposition.kind)}</Lozenge>
                {l.disposition.note && <Text>{l.disposition.note}</Text>}
                {!sealed && <Button appearance="subtle" isDisabled={!!busy} onClick={() => call('clearLead', { id: l.id })}>Change</Button>}
              </Inline>
            : !sealed && <Stack space="space.050">
                <Textfield key={l.id === focusId ? focusKey : undefined} autoFocus={l.id === focusId} id={`lead-${l.id}`} placeholder="Note (required for Out of scope)" defaultValue={notes[l.id] || ''} onChange={e => setNotes(n => ({ ...n, [l.id]: e.target.value }))} />
                <ButtonGroup>
                  {LEAD_KINDS.map(([kind, label]) => (
                    <Button key={kind} isDisabled={!!busy || (kind === 'out-of-scope' && !(notes[l.id] || '').trim())} onClick={() => call('disposeLead', { id: l.id, kind, note: notes[l.id] || '' })}>{label}</Button>
                  ))}
                </ButtonGroup>
              </Stack>}
        </Stack>
      ))}
      {!sealed && open.length > 1 && <Stack space="space.050">
        <Label labelFor="leads-rest">{`Reason for the ${open.length} open leads`}</Label>
        <Textfield id="leads-rest" defaultValue="" onChange={e => setBulk(e.target.value)} />
        <Inline><Button isDisabled={!!busy || !bulk.trim()} onClick={() => call('markLeadsOutOfScope', { reason: bulk })}>{`Mark the ${open.length} open leads out of scope`}</Button></Inline>
      </Stack>}
    </SectionMessage>
  );
}

// The clerk's attestation, printed on the search declaration with their name (ATTESTATION_STATEMENT in
// src/ledger/declaration.js, held equal by test/declaration-send.test.js). Never an oath; Send waits for it.
const ATTEST_TEXT = 'I ran or directed the searches this page describes, and it describes them accurately to the best of my knowledge. This is the agency\'s record of its search. It is not a sworn statement and not legal advice.';
function Attest({ attest, setAttest, failed = 0, focusKey }) {
  return (
    <Stack space="space.050">
      <Label labelFor="attest-role">Your role, for the search declaration</Label>
      <Textfield key={focusKey} autoFocus={!!focusKey} id="attest-role" defaultValue={attest.role} onChange={e => setAttest(a => ({ ...a, role: e.target.value }))} />
      <Checkbox label={`Search declaration: "${withIncomplete(ATTEST_TEXT, failed)}"`} isChecked={attest.confirmed} onChange={e => setAttest(a => ({ ...a, confirmed: e.target.checked }))} />
    </Stack>
  );
}

function People({ g, saved, draft, onAdd }) {
  // Nothing traced yet (a first run, before the graph has indexed anything): no box, not "Nobody is connected".
  if (!g || !g.traced) return null;
  const has = (list, p) => (list || []).some(c => c.accountId === p.accountId);
  const n = g.traced;
  return (
    <SectionMessage appearance="information" title="People connected to these records">
      {g.people.map(p => (
        <Stack key={p.accountId} space="space.050">
          <Text>{`${p.name} is connected to ${p.hits} of these ${n} record${n === 1 ? '' : 's'} through ${p.workItems.map(w => `${w.key} (${w.relations.join(', ')})`).join(', ')}.`}</Text>
          <Box>
            {has(saved, p) ? <Lozenge appearance="success">In scope</Lozenge>
              : has(draft, p) ? <Lozenge>Added, save the scope</Lozenge>
              : onAdd ? <Button onClick={() => onAdd(p)}>{`Add ${p.name}`}</Button> : null}
          </Box>
        </Stack>
      ))}
      {!g.people.length && <Text>Nobody is connected to these records through a work item you can open.</Text>}
      {g.unlinked.map(t => <Text key={t}>{`${t}: no work item links this record.`}</Text>)}
      {g.untraced.length > 0 && <Text>{`Not traced, a graph query failed: ${g.untraced.join('; ')}.`}</Text>}
      {g.unreadable > 0 && <Text>{`${g.unreadable} linked work item${g.unreadable === 1 ? '' : 's'} you cannot open. The people on ${g.unreadable === 1 ? 'it are' : 'them are'} not named.`}</Text>}
      {g.unnamed > 0 && <Text>{`${g.unnamed} connected account${g.unnamed === 1 ? ' is' : 's are'} not a person you can look up, so not named.`}</Text>}
      {g.hits > n && <Text>{`Traced the first ${n} of ${g.hits} keyword hits.`}</Text>}
      {suggestionNote(saved) && <Text>{suggestionNote(saved)}</Text>}
    </SectionMessage>
  );
}

// After a send: re-reads the stored record, the log page and the files on the request, and says
// whether each still matches what was sent. Reads only (verifyRecord in src/index.js). When the log page was edited,
// it lists the changed lines and offers to restore the page the app wrote, after a second press (restoreLogPage).
function CheckRecord() {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState(false);
  const [restored, setRestored] = useState(null);
  const verify = () => invoke('verifyRecord').catch(e => ({ error: e.message }));
  const check = async () => { setBusy('Checking the record...'); setRestored(null); setSure(false); setR(await verify()); setBusy(''); };
  const restore = async () => {
    if (!sure) { setSure(true); return; }
    setBusy('Restoring the page...'); setSure(false);
    const x = await invoke('restoreLogPage').catch(e => ({ error: e.message }));
    setRestored(x);
    if (!x?.error) setR(await verify());
    setBusy('');
  };
  const wrote = r?.lines?.find(l => l.restore);
  const v = wrote?.diff?.wrote;
  return (
    <Stack space="space.050">
      <Inline><Button isDisabled={!!busy} onClick={check}>{busy === 'Checking the record...' ? busy : 'Check the record'}</Button></Inline>
      {r?.error && <Text>{r.error}</Text>}
      {(r?.lines || []).map(l => (
        <Stack key={l.text} space="space.025">
          <Box><Lozenge appearance={CHECK_SHOWS[l.state].lozenge}>{CHECK_SHOWS[l.state].label}</Lozenge></Box>
          <Text>{l.text}</Text>
          {l.diff && l.diff.changed.length > 0 && (
            <Stack space="space.025">
              <Text><Strong>What changed</Strong></Text>
              {l.diff.changed.map((c, i) => (
                <Stack key={i} space="space.0">
                  <Text>{`Version ${v}: ${c.was ?? '(not there)'}`}</Text>
                  <Text>{`Now: ${c.now ?? '(removed)'}`}</Text>
                </Stack>
              ))}
              {l.diff.more > 0 && <Text>{`and ${l.diff.more} more`}</Text>}
            </Stack>
          )}
        </Stack>
      ))}
      {wrote && (
        <Inline space="space.100" alignBlock="center">
          <Button appearance={sure ? 'warning' : 'default'} isDisabled={!!busy} onClick={restore}>
            {busy === 'Restoring the page...' ? busy : sure ? `Press again to publish version ${v} as a new version` : 'Restore the page the app wrote'}
          </Button>
          {sure && <Button appearance="subtle" onClick={() => setSure(false)}>Cancel</Button>}
        </Inline>
      )}
      {restored && <Text>{restored.error || restored.text}</Text>}
      {r?.checkedAt && <Text>{`Checked ${r.checkedAt.slice(0, 19).replace('T', ' ')} UTC. This check only reads; the page changes only if you press Restore twice.`}</Text>}
    </Stack>
  );
}

// "Rerun the search" after a send (rerun in src/index.js, src/ledger/rerun.js): the same graph search, from this
// browser when the graph refuses the app's server, as Search the graph does. The rerun lists only; a page goes to the
// requester when the clerk marks it Needs follow-up and presses Send to the requester (./findreview.jsx).
function Rerun() {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState({});
  const [done, setDone] = useState(0); // a send or a check takes its own button away, so the focus goes to Rerun (the key, as in focus.js)
  const focusKey = done ? `rerun-${done}` : undefined;
  const apply = x => { setMsg({ error: x?.error, notice: x?.notice }); if (x && 'rerun' in x) setR(x.rerun); return x; };
  useEffect(() => { invoke('rerun', { op: 'read' }).then(apply).catch(() => {}); }, []);
  const rerun = async () => {
    setBusy('Rerunning the search...');
    try {
      let x = await invoke('rerun', { op: 'run', restart: true });
      while (x && !x.done && !x.error && !x.graphRefused) { setBusy(searchProgress('Rerunning the search', x.progress)); x = await invoke('rerun', { op: 'run' }); }
      if (x?.graphRefused) {
        setBusy('The graph refused the app\'s server, so the rerun is running from this browser, as you...');
        const s = await runSearch(x.scope, { tgFn: browserTg, now: Date.now, cloudId: x.cloudId, budgetMs: Infinity, concurrency: 5, exclude: x.exclude });
        x = await invoke('rerun', { op: 'run', browser: { candidates: s.candidates, graphItems: s.graphItems, run: s.run } });
      }
      apply(x);
    } catch (e) { setMsg({ error: `${e.message} Press ${RERUN_BUTTON} to try again.` }); }
    finally { setBusy(''); }
  };
  const note = async () => { setBusy('Posting the internal note...'); await invoke('rerun', { op: 'note' }).then(apply).catch(e => setMsg({ error: e.message })); setBusy(''); };
  const onFind = (name, doing) => async p => {
    setBusy(doing);
    try { return !apply(await invoke(name, p))?.error; } catch (e) { setMsg({ error: e.message }); return false; } finally { setBusy(''); }
  };
  const thenFocus = fn => async p => { if (await fn(p)) setDone(n => n + 1); };
  return (
    <Stack space="space.050">
      <Text>{RERUN_EXPLAIN}</Text>
      <Box><Button key={focusKey} autoFocus={!!focusKey} isDisabled={!!busy} onClick={rerun}>{RERUN_BUTTON}</Button></Box>
      {busy && <Text>{busy}</Text>}
      {msg.error && <Text>{msg.error}</Text>}
      {r && <RerunFinds r={r} busy={busy} onReview={onFind('reviewFind', 'Saving the decision...')} onSend={thenFocus(onFind('sendFind', 'Sending the page...'))} onCheck={thenFocus(onFind('checkFind', 'Checking the request...'))} />}
      {r && r.before.length + r.after.length > 0 && <Box><Button isDisabled={!!busy} onClick={note}>{RERUN_NOTE_BUTTON}</Button></Box>}
      {msg.notice ? <Text>{msg.notice}</Text> : r?.noted && <Text>{`Internal note posted ${localDate(r.noted.at)}.`}</Text>}
    </Stack>
  );
}

// Records found in the older records system through the graph (src/retrieval/run.js). Shown apart from the records.
function Archive({ runs }) {
  const a = lastArchive(runs);
  if (!a.length) return null;
  return (
    <Stack space="space.050">
      <Heading as="h4">{archiveHeading(a)}</Heading>
      <Text>{ARCHIVE_NOTE}</Text>
      {a.map(r => <Text key={`${r.title} ${r.custodian}`}>{r.url ? <Link href={r.url} openNewTab>{r.title}</Link> : r.title}: {archiveLine(r)}</Text>)}
    </Stack>
  );
}

// The Delay form (KRS 61.872(5)). Its notice goes out as its own public reply before the final response
// (src/ledger/delaynotice.js). Once a notice or a response is out, the form is replaced by what was sent.
function Delay({ v, onSave, onNotice, onClear, busy }) {
  const L = lawOf(v.ledger);
  const d = v.ledger.delay;
  const sent = v.ledger.delayNotice;
  const locked = !!sent || !!v.ledger.responded;
  const [ground, setGround] = useState(d?.ground || '');
  const [explanation, setExplanation] = useState(d?.explanation || '');
  const [availableOn, setAvailableOn] = useState(d?.availableOn || '');
  const ready = !!(ground && explanation.trim() && availableOn);
  return (
    <Stack space="space.050">
      <Heading as="h4">{`Delay${L.delayCite ? ` (${L.delayCite})` : ''}`}</Heading>
      <Text>Only if records are in active use, in storage or not otherwise available. Give a detailed explanation and the earliest date they will be available.</Text>
      {sent && <Text>{`Delay notice sent ${localDate(sent.at)}. Records promised for ${sent.availableOn}.`}</Text>}
      {v.delayUnfinished && (
        <SectionMessage appearance="warning" title="Unfinished delay notice">
          <Text>{v.delayUnfinished}</Text>
          <Button isDisabled={!!busy} onClick={onClear}>Clear the unfinished delay notice</Button>
        </SectionMessage>
      )}
      {!locked && <Text><Strong>Ground</Strong></Text>}
      {!locked && <RadioGroup name="delay-ground" options={GROUNDS.map(g => ({ name: 'delay-ground', label: g.label, value: g.value }))} defaultValue={ground} onChange={e => setGround(e.target.value)} />}
      {!locked && <Label labelFor="delay-explanation">Explanation</Label>}
      {!locked && <TextArea id="delay-explanation" defaultValue={explanation} onChange={e => setExplanation(e.target.value)} />}
      {!locked && isWeakExplanation(explanation) && <Text>{WEAK_WARNING}</Text>}
      {!locked && <Label labelFor="delay-available">Earliest date records are available</Label>}
      {!locked && <DatePicker id="delay-available" value={availableOn} placeholder="Earliest date available" onChange={setAvailableOn} />}
      {!locked && (
        <ButtonGroup>
          <Button isDisabled={!ground} onClick={() => onSave({ ground, explanation, availableOn: availableOn || null })}>Save delay</Button>
          {d && <Button onClick={() => onSave(null)}>Remove delay</Button>}
          {v.ledger.runs.length > 0 && <Button appearance="primary" isDisabled={!!busy || !ready} onClick={() => onNotice({ ground, explanation, availableOn: availableOn || null })}>{`Send delay notice${L.delayCite ? ` (${L.delayCite})` : ''}`}</Button>}
        </ButtonGroup>
      )}
    </Stack>
  );
}

// V19E split review host. The site setting picks classic or split; split shows the one Frame (static/review) and a
// Return to classic that is always there. If the Frame hasn't said it's ready for this request within BOOT_MS, the
// classic panel shows with a retry. Nothing is replayed: the Frame's writes went through the same resolvers.
// Frame events are broadcast to every instance of the app, so both events carry the request key and only this
// request's count. Strings below go to src/ledger/copy.js (CODE).
// Size: width="100%" and an explicit height. Left to size itself, a Frame takes its content's natural width (FrameProps:
// "By default the Frame resizes according to the size of its contents; setting this disables auto-resize"); on REC-70
// that laid the review out at 1080px in a 540px panel. The Frame reports its content height (silcrow-review:height).
const BOOT_MS = 12000;
const Host = () => {
  const [site, setSite] = useState(null); // the site setting: 'classic' | 'split', null until read
  // Classic shows at once, as before this change; a site set to split switches once the setting is read.
  const [mode, setMode] = useState('classic'); // what this panel shows: 'classic' | 'split' | 'fallback'
  const [key, setKey] = useState(null);
  const [height, setHeight] = useState('480px'); // until the Frame reports its own
  useEffect(() => {
    Promise.all([invoke('reviewMode'), view.getContext()])
      .then(([m, c]) => { const s = m?.mode === 'split' ? 'split' : 'classic'; setKey(c?.extension?.issue?.key || null); setSite(s); if (s === 'split') setMode('split'); })
      .catch(() => setSite('classic'));
  }, []);
  useEffect(() => {
    if (mode !== 'split' || !key) return undefined;
    let ready = false;
    const mine = p => p?.issueKey === key;
    const subs = [
      events.on('silcrow-review:ready', p => { if (mine(p)) ready = true; }),
      events.on('silcrow-review:classic', p => { if (mine(p)) setMode('classic'); }),
      events.on('silcrow-review:height', p => { if (mine(p) && Number.isFinite(p.px) && p.px > 0) setHeight(`${Math.ceil(p.px)}px`); }),
    ];
    const t = setTimeout(() => { if (!ready) setMode('fallback'); }, BOOT_MS);
    return () => { clearTimeout(t); subs.forEach(s => s.then(x => x.unsubscribe()).catch(() => {})); };
  }, [mode, key]);
  if (mode === 'split') {
    return (
      <Stack space="space.100">
        <Inline><Button onClick={() => setMode('classic')}>{SPLIT.returnToClassic}</Button></Inline>
        <Frame resource="review" width="100%" height={height} />
      </Stack>
    );
  }
  return (
    <Stack space="space.100">
      {mode === 'fallback' && (
        <SectionMessage appearance="warning">
          <Text>{SPLIT.fellBack}</Text>
          <Button onClick={() => setMode('split')}>{SPLIT.retry}</Button>
        </SectionMessage>
      )}
      {mode === 'classic' && site === 'split' && <Inline><Button onClick={() => setMode('split')}>{SPLIT.open}</Button></Inline>}
      <App />
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><Host /></React.StrictMode>);
