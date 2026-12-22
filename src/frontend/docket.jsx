import React, { useEffect, useState } from 'react';
import ForgeReconciler, { DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text } from "@forge/react";
import { invoke } from '@forge/bridge';
import { jurisdiction, ruleOn } from '../clock/engine.js';
import { law, isKentucky } from '../clock/law.js';
import { localDate } from '../ledger/copy.js';

// Records docket: open records requests by statutory due date (src/ledger/docket.js). Reads only.
const STATE = {
  overdue: ['removed', 'Overdue'], 'due-soon': ['moved', 'Due soon'], 'on-track': ['success', 'On track'],
  'promise-missed': ['removed', 'Promised date missed'], 'promise-soon': ['moved', 'Promise due soon'], promised: ['inprogress', 'Records promised'],
  'no-clock': ['default', 'No clock'],
};
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const left = n => n == null ? 'No due date counted' : n < 0 ? `${-n} late` : n === 0 ? 'Due today' : `${n} left`;

const App = () => {
  const [d, setD] = useState(null);
  useEffect(() => { invoke('docket').then(setD, e => setD({ error: e.message })); }, []);
  if (!d) return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Loading the docket...</Text></Inline>;
  if (d.error) return <SectionMessage appearance="error"><Text>{d.error}</Text></SectionMessage>;
  // The docket's words are the site's law (the setup page's jurisdiction); each row's dates count under its request's own.
  // Where the law changed on a date the rows can be under either rule, so the two headings name neither.
  const j = ruleOn(jurisdiction(d.jurisdiction), localDate(new Date().toISOString())), L = law(j);
  const rows = d.rows.map(r => ({
    key: r.key,
    cells: [
      { key: 'req', content: <Link href={`/browse/${r.key}`}>{r.key}</Link> },
      { key: 'sum', content: r.summary },
      { key: 'rec', content: r.estimate ? `${r.received} (ticket date)` : r.received },
      { key: 'due', content: r.delayed ? `${r.due}, promised${L.delayCite ? ` under ${L.delayCite}` : ''}` : r.due == null ? 'Not counted' : r.estimate ? `${r.due}, estimate` : r.due },
      { key: 'left', content: left(r.daysLeft) },
      { key: 'und', content: r.delayed?.noticed ? `Delay notice sent ${r.delayed.noticed}${r.delayed.late ? `, late (due ${r.delayed.due})` : ''}` : r.delayed ? `Answered ${r.delayed.answered} with a delay` : r.estimate ? 'No search record yet' : !r.searched ? 'No search yet' : r.undecided ? `${r.undecided} undecided` : 'All decided' },
      { key: 'state', content: <Lozenge appearance={STATE[r.state][0]}>{STATE[r.state][1]}</Lozenge> },
    ],
  }));
  return (
    <Stack space="space.200">
      {d.fictional && <Text>Sample requests are fictional.</Text>}
      <Heading as="h3">{`Open records requests: ${d.rows.length}`}</Heading>
      <DynamicTable
        head={{ cells: ['Request', 'Summary', 'Received', j.versions ? 'Due' : L.docketDueHead, isKentucky(j) ? 'Business days' : j.versions ? 'Days' : cap(L.unitDays), 'Decisions', 'State'].map(c => ({ key: c, content: c })) }}
        rows={rows}
        emptyView="No open records requests."
      />
      {isKentucky(j) && d.rows.filter(r => r.delayed?.missed).map(r => <Text key={r.key}>{`${r.key}: promised date missed. See 25-ORD-262 (Kentucky State Police, Sep 18, 2025), where the agency missed the date it had set for its own records.`}</Text>)}
      <Text>{`Answered inside the deadline in the last ${d.answered.days} days: ${d.answered.onTime} of ${d.answered.total}. Counts only requests answered through Silcrow.`}</Text>
      <Text>A request nobody has started is counted from its ticket date and marked as an estimate, because the day it arrived may be earlier. Not legal advice.</Text>
      {d.capped && <Text>Showing the first 100 requests of each kind.</Text>}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
