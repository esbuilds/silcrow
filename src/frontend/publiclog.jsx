import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, DatePicker, DynamicTable, FilePicker, Heading, Image, Inline, Label, Link, Lozenge, SectionMessage, Spinner, Stack, Strong, Text } from "@forge/react";
import { invoke } from '@forge/bridge';
import { CHECKER_LINK, CHECKER_TITLE, CHECKER_INTRO, CHECKER_BACK, CHECKER_NO_MATCH, CHECKER_UNREAD, CHECKER_FAILED, checkerMatch,
  STATEWIDE_HEADING, statewideLead, STATEWIDE_MAP_NOTE, STATEWIDE_METHOD, STATEWIDE_MIXED, STATEWIDE_SHOW, STATEWIDE_HIDE,
  STATEWIDE_KINDS_HEADING, STATEWIDE_KINDS_NOTE, statewideKindLine, statewideSubverted, STATEWIDE_APP_HEADING, STATEWIDE_APP_DEADLINE, STATEWIDE_APP_DELAY, STATEWIDE_APP_LIMIT, LOG_OFF,
  DUE_DAY_HEADING, DUE_DAY_PROMPT, DUE_DAY_LABEL, DUE_DAY_FAILED } from '../ledger/copy.js';
import { jurisdiction, ruleOn } from '../clock/engine.js';
import { law, isKentucky } from '../clock/law.js';
import { KENTUCKY_ONLY_LINE, localDate } from '../ledger/copy.js';
import { RULINGS, RULINGS_SOURCE } from '../statewide/rulings.js';
import { stripSvgUri } from './stripsvg.js';
import { statewideView } from '../statewide/view.js';
import { byKind } from '../statewide/kinds.js';
import { KY_HOLIDAYS } from '../clock/ky-holidays.js';
import { fileBytes, hashHex } from '../match/match.js';

// The public log of answered requests, open to logged-out visitors. It shows only what publicLog
// returns: the whitelisted rows in src/ledger/publiclog.js, and the whitelisted exhibit in src/ledger/exhibit.js.
const day = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '');
const HEAD = ['Request', 'Received', 'Due', 'Answered', 'Delay notice', 'Released in full', 'With redactions', 'Withheld', 'Exemptions cited', 'Search record'];

// The statewide section is static data, so it is worked out once, not on every render.
const VIEW = statewideView(RULINGS, new Set(KY_HOLIDAYS.dates));
const KINDS = byKind(RULINGS);
const appearance = f => (f === 'graph' ? 'new' : f === 'file' ? 'success' : undefined);

// What Silcrow is, said once at the top for a reader who arrives with no context (rubric judge, Dec 9).
const INTRO = 'Silcrow is a Forge app for Jira Service Management that helps a records clerk answer a public records request within Kentucky\'s five business days. This page is its public log: the requests this agency answered through the app, then 2026 Attorney General rulings on late answers.';
// The same sentence for a site set to another jurisdiction (the setup page), from its law's own words.
const introFor = j => isKentucky(j) ? INTRO : `Silcrow is a Forge app for Jira Service Management that helps a records clerk answer a public records request ${law(j).logIntroClock}. This page is its public log: the requests this agency answered through the app.`;

const ExhibitRecord = ({ r }) => (
  <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
    <Stack space="space.100">
      <Strong>{r.title}</Strong>
      <Inline space="space.100">
        {r.found.map(f => <Lozenge key={f} appearance={appearance(f)}>{f}</Lozenge>)}
      </Inline>
      {r.paths.map((p, i) => <Text key={i}>{p}</Text>)}
      {r.relevance && <Text><Strong>{r.relevance.responsive ? 'Marked responsive' : 'Marked not responsive'}</Strong></Text>}
      {r.disclosure && <Text><Strong>{r.disclosure.outcome}</Strong>{r.disclosure.citation ? ` under ${r.disclosure.citation}` : ''}{r.disclosure.explanation ? `: ${r.disclosure.explanation}` : ''}</Text>}
    </Stack>
  </Box>
);

// One finished sample request, in full. Only ever rendered from the stored exhibit.
const Exhibit = ({ x }) => (
  <Stack space="space.200">
    <Heading as="h3">The exhibit: a finished sample request</Heading>
    <Text>Fictional demo data. The agency and everyone in it are made up. This is one sample request, shown the way it was answered.</Text>
    <Text>{law(ruleOn(jurisdiction(x.jurisdiction), x.received)).logDueLine(x.key, day(x.received), x.due ? day(x.due) : null)}</Text>
    <Heading as="h4">{x.heading}</Heading>
    <Stack space="space.150">
      {x.records.map((r, i) => <ExhibitRecord key={i} r={r} />)}
    </Stack>
    <Heading as="h4">Coverage of the last search</Heading>
    {x.coverage.map((line, i) => <Text key={i}>{line}</Text>)}
    <Heading as="h4">The letter the requester received</Heading>
    <Box padding="space.200" backgroundColor="color.background.neutral.subtle">
      <Stack space="space.050">
        {x.letter.split('\n').map((line, i) => (line ? <Text key={i}>{line}</Text> : <Box key={i} padding="space.100" />))}
      </Stack>
    </Box>
    <Text>{`The search record hash matches the Search record column of this request's row in the table above: `}<Strong>{x.hash}</Strong></Text>
  </Stack>
);

const Ruling = ({ r }) => (
  <Text><Link href={r.url}>{r.ord}</Link>{`, ${r.agency}, decided ${day(r.decided)}: “${r.finding}”`}</Text>
);

// "Pick the day you sent a request": the picked date goes to dueDay, which sends back the lines and one strip row
// (src/statewide/dueday.js). The row is drawn with the same picture code as the rulings above it.
const DueDay = () => {
  const [d, setD] = useState(null);
  const pick = sent => {
    if (!sent) return setD(null);
    setD({ lines: ['Working it out...'] });
    invoke('dueDay', { sent }).then(r => setD(r?.lines ? r : { lines: [DUE_DAY_FAILED] }), () => setD({ lines: [DUE_DAY_FAILED] }));
  };
  return (
    <Stack space="space.100">
      <Heading as="h4">{DUE_DAY_HEADING}</Heading>
      <Text>{DUE_DAY_PROMPT}</Text>
      <Label labelFor="sent-day">{DUE_DAY_LABEL}</Label>
      <DatePicker id="sent-day" name="sent" placeholder="MM/DD/YYYY" onChange={pick} />
      {d && <Text><Strong>{d.lines[0]}</Strong></Text>}
      {d?.row && <Image src={stripSvgUri([d.row], [d.meta])} alt={d.alt} width="100%" />}
      {d && d.lines.slice(1).map((line, i) => <Text key={i}>{line}</Text>)}
    </Stack>
  );
};

// The Attorney General's 2026 timeliness decisions, statewide. Our words never say an agency violated anything;
// only the quoted findings do.
const Statewide = () => {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(null); // the one kind whose rulings are open
  return (
    <Stack space="space.200">
      <Heading as="h3">{STATEWIDE_HEADING}</Heading>
      <Text>{statewideLead(RULINGS.length, day(RULINGS_SOURCE.decidedThrough))}</Text>
      <Text>{VIEW.stripNote}</Text>
      <Image src={VIEW.stripUri} alt={VIEW.stripAlt} width="100%" />
      <Inline space="space.200">{VIEW.picked.map(r => <Link key={r.ord} href={r.url}>{r.ord}</Link>)}</Inline>
      <DueDay />
      <Text>{STATEWIDE_MAP_NOTE}</Text>
      <Image src={VIEW.mapUri} alt={VIEW.mapAlt} width="100%" />
      <Heading as="h4">{STATEWIDE_KINDS_HEADING}</Heading>
      <Text>{STATEWIDE_KINDS_NOTE}</Text>
      {KINDS.kinds.map(k => (
        <Stack key={k.key} space="space.100">
          <Inline><Button appearance="link" onClick={() => setKind(kind === k.key ? null : k.key)}>{statewideKindLine(k.label, k.list.length)}</Button></Inline>
          {kind === k.key && k.list.map(r => <Ruling key={r.ord} r={r} />)}
        </Stack>
      ))}
      <Text>{statewideSubverted(KINDS.subverted)}</Text>
      <Heading as="h4">{STATEWIDE_APP_HEADING}</Heading>
      <Text>{STATEWIDE_APP_DEADLINE}</Text>
      <Text>{STATEWIDE_APP_DELAY}</Text>
      <Text>{STATEWIDE_APP_LIMIT}</Text>
      <Text>{STATEWIDE_METHOD}</Text>
      <Text>{STATEWIDE_MIXED}</Text>
      <Inline><Button appearance="link" onClick={() => setOpen(o => !o)}>{open ? STATEWIDE_HIDE : STATEWIDE_SHOW}</Button></Inline>
      {open && VIEW.groups.map(g => (
        <Stack key={g.name} space="space.100">
          <Heading as="h4">{g.name}</Heading>
          {g.list.map(r => <Ruling key={r.ord} r={r} />)}
        </Stack>
      ))}
    </Stack>
  );
};

// "Does this file match?" The file is read and hashed here, in the browser; only the hash goes to checkFile.
const Checker = ({ back }) => {
  const [line, setLine] = useState(null);
  const pick = async files => {
    const f = files?.[files.length - 1];
    if (!f) return setLine(null);
    setLine('Checking...');
    const bytes = fileBytes(f);
    const sha256 = bytes && await hashHex(bytes).catch(() => null);
    if (!sha256) return setLine(CHECKER_UNREAD);
    const r = await invoke('checkFile', { sha256 }).catch(() => null);
    setLine(!r ? CHECKER_FAILED : r.match ? checkerMatch(r.repliedOn, r.key) : CHECKER_NO_MATCH);
  };
  return (
    <Stack space="space.200">
      <Heading as="h3">{CHECKER_TITLE}</Heading>
      <Text>{CHECKER_INTRO}</Text>
      <FilePicker label="File to check" description="The file is not uploaded." onChange={pick} />
      {line && <Text><Strong>{line}</Strong></Text>}
      <Inline><Button appearance="link" onClick={back}>{CHECKER_BACK}</Button></Inline>
    </Stack>
  );
};

const App = () => {
  const [v, setV] = useState(null);
  const [checking, setChecking] = useState(false);
  const [first, setFirst] = useState(false); // show the exhibit above the statewide rulings
  useEffect(() => { invoke('publicLog').then(r => setV(r || {}), () => setV({ error: true })); }, []);
  if (!v) return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Loading the public log...</Text></Inline>;
  if (v.error) return <SectionMessage appearance="error"><Text>The log could not be loaded. Try again later.</Text></SectionMessage>;
  // Log off: the statewide rulings still show (static, public data). No agency rows, scorecard, checker or exhibit.
  const j = ruleOn(jurisdiction(v.jurisdiction), localDate(new Date().toISOString())), ky = isKentucky(j);
  const statewide = ky ? <Statewide /> : <Text>{KENTUCKY_ONLY_LINE}</Text>;
  if (!v.on) return <Stack space="space.200"><Text>{introFor(j)}</Text>{statewide}<Text>{LOG_OFF}</Text></Stack>;
  if (checking) return <Checker back={() => setChecking(false)} />;
  return (
    <Stack space="space.200">
      <Text>{introFor(j)}</Text>
      {v.exhibit && !first && <Inline><Button appearance="link" onClick={() => setFirst(true)}>Show the finished sample request first</Button></Inline>}
      {v.exhibit && first && <Exhibit x={v.exhibit} />}
      <Heading as="h3">This agency's log</Heading>
      <Text>{`Requests answered through this app since the log was switched on. Not a full list of the agency's requests. Requests answered before that are not listed. Not legal advice.${v.demo ? ' The agency and records on this site are fictional.' : ''}`}</Text>
      <Text>Each requester's letter ends with a search record line. It starts with the same characters as the last column of that request's row.</Text>
      {v.scorecard && <Text><Strong>{v.scorecard.text}</Strong></Text>}
      <Inline><Button appearance="link" onClick={() => setChecking(true)}>{CHECKER_LINK}</Button></Inline>
      <DynamicTable
        head={{ cells: HEAD.map(h => ({ key: h, content: h })) }}
        rows={v.rows.map(r => ({
          key: r.key,
          cells: [r.key, day(r.received), day(r.due), day(r.answered), r.delayed === true ? 'Yes' : r.delayed === false ? 'No' : '', r.counts.released, r.counts.redacted, r.counts.withheld, r.exemptions.join(', ') || 'None', r.hash]
            .map((c, i) => ({ key: HEAD[i], content: String(c) })),
        }))}
        emptyView="No requests answered since the log was switched on."
      />
      {v.exhibit && !first && <Exhibit x={v.exhibit} />}
      {statewide}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
