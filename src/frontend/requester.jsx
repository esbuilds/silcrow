import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Spinner, Stack, Text } from "@forge/react";
import { invoke } from '@forge/bridge';
import { OVERDUE_NEXT_STEP } from '../ledger/copy.js';
import { jurisdiction, ruleOn } from '../clock/engine.js';
import { law, isKentucky } from '../clock/law.js';

// The requester's view in the customer portal. It shows only what requesterView returns: received,
// due, status, counts, the hash prefix and the delay notice dates (src/ledger/requester.js).
const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const n = (k, word) => `${k} record${k === 1 ? '' : 's'} ${word}`;

const App = () => {
  const [v, setV] = useState(null);
  useEffect(() => { invoke('requesterView').then(r => setV(r || {}), () => setV({})); }, []);
  if (!v) return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Loading...</Text></Inline>;
  const s = v.status?.state;
  if (!s) return <Text>No status to show for this request.</Text>;
  const c = v.counts;
  const j = ruleOn(jurisdiction(v.jurisdiction), v.received), L = law(j);
  if (s === 'not-started' && !v.received) return <Text>Received with this request. The agency has not logged a search yet.</Text>;
  return (
    <Stack space="space.100">
      <Text>{`Received ${day(v.received)}. ${L.lawGivesUntil(v.due ? day(v.due) : null)}`}</Text>
      {v.dueIfAfterHours && <Text>{`If it arrived after the agency's business hours, the deadline is ${day(v.dueIfAfterHours)}.`}</Text>}
      {s === 'not-started' && <Text>The agency has not logged a search yet.</Text>}
      {v.notice && <Text>{`Delay notice ${day(v.notice.on)}. Records promised by ${day(v.notice.promised)}.`}</Text>}
      {s === 'answered' && <Text>{`Answered ${day(v.status.on)}: ${[n(c.released, 'released'), c.redacted && n(c.redacted, 'released with redactions'), n(c.withheld, 'withheld')].filter(Boolean).join(', ')}.`}</Text>}
      {s === 'answered' && <Text>{`Search record ${v.hash}. The search record line at the end of the agency's letter starts with the same characters.`}</Text>}
      {s === 'in-progress' && <Text>The agency has logged the search and is working on the answer.</Text>}
      {s === 'overdue' && <Text>{`Not answered by the ${v.notice ? 'promised' : 'due'} date, ${day(v.status.by)}.`}</Text>}
      {s === 'overdue' && isKentucky(j) && <Text>{OVERDUE_NEXT_STEP}</Text>}
      <Text>{L.requesterNote}</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
