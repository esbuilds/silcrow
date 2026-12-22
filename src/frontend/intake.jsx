import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Stack, Text } from '@forge/react';
import { invoke, view } from '@forge/bridge';
import { jurisdiction, ruleOn } from '../clock/engine.js';
import { law } from '../clock/law.js';

// The clock on the portal's request form, before the requester files. Dates only (src/ledger/requester.js
// intakeDue). It also stores what it showed on the new request as an issue property.
const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

const App = () => {
  const [v, setV] = useState(null);
  useEffect(() => {
    invoke('intakeClock').then(r => setV(r || { show: false }), () => setV({ show: false }));
  }, []);
  // Never hold up the form: report valid whatever this panel shows.
  useEffect(() => {
    if (v) view.submit({ fields: [{ key: 'intake', value: v.show ? { shownOn: v.today, due: v.due, dueIfAfterHours: v.dueIfAfterHours } : { shown: false } }], isValid: true }).catch(() => {});
  }, [v]);
  if (!v?.show) return null;
  const L = law(ruleOn(jurisdiction(v.jurisdiction), v.today));
  return (
    <Stack space="space.050">
      <Text>{L.intakeLine(v.due ? day(v.due) : null)}</Text>
      {v.dueIfAfterHours && <Text>{`If it arrives after the agency's business hours, the deadline is ${day(v.dueIfAfterHours)}.`}</Text>}
      <Text>Not legal advice.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
