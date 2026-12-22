import React, { useEffect, useState } from 'react';
import ForgeReconciler, { SectionMessage, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { CHECK_SHOWS } from '../ledger/copy.js';

// On the production log page the app wrote, the same three checks as "Check the record" on the request.
// Everywhere else it renders nothing, so no banner shows.
const App = () => {
  const [v, setV] = useState(null);
  useEffect(() => { invoke('logBanner').then(setV, () => setV({ show: false })); }, []);
  if (!v?.show || v.error) return null;
  return (
    <SectionMessage appearance={CHECK_SHOWS[v.state].banner} title={CHECK_SHOWS[v.state].title(v.issueKey)}>
      {v.lines.map(l => <Text key={l.text}>{l.text}</Text>)}
      <Text>{`Checked ${v.checkedAt.slice(0, 19).replace('T', ' ')} UTC, when this page opened. This check only reads; it changes nothing.`}</Text>
    </SectionMessage>
  );
};
ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
