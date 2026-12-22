// A scope an agent proposed (src/rovo.js). Nothing runs from here: the clerk loads it into the scope form and saves. The
// view says only that a proposal exists; what it says comes from loadProposal (src/ledger/proposalcheck.js), which reads
// its people and work items as this clerk first, on opening and again on Load. The scope form never waits for it.
import React, { useEffect, useState } from 'react';
import { Button, ButtonGroup, SectionMessage, Stack, Text } from '@forge/react';
import { invoke, rovo } from '@forge/bridge';
import { ROVO_FIRST_HINT, PROPOSAL_UNREAD } from '../ledger/copy.js';
import { proposalBasis } from '../ledger/agent.js';

const check = () => invoke('loadProposal').then(r => (r?.proposal || r?.error ? r : { error: PROPOSAL_UNREAD }), () => ({ error: PROPOSAL_UNREAD }));

export function Proposal({ v, onLoad }) {
  const at = v.proposal?.at;
  const [got, setGot] = useState(null); // { proposal } or { error } from the last check; null while checking
  useEffect(() => {
    let live = true;
    setGot(null);
    if (at) check().then(r => { if (live) setGot(r); });
    return () => { live = false; };
  }, [at]);
  // null while checking; a failed check counts as off, so no button leads nowhere.
  const [on, setOn] = useState(null);
  useEffect(() => { rovo.isEnabled().then(setOn, () => setOn(false)); }, []);
  const ask = () => rovo.open({ type: 'forge', agentKey: 'responsive-agent', agentName: 'Silcrow', prompt: `Propose a search scope for request ${v.issueKey}.` });
  if (!at && on === false) return <Text>Rovo is off on this site, so it can't propose a scope. The scope form works without it.</Text>;
  if (!at) return on ? (
    <Stack space="space.050">
      {!v.ledger?.suggestions?.people?.length && <Text>{ROVO_FIRST_HINT}</Text>}
      <Button appearance="subtle" onClick={ask}>Ask Rovo to propose a scope</Button>
    </Stack>
  ) : null;
  if (!got) return <Text>Checking the scope an agent proposed...</Text>;
  const again = async load => { setGot(null); const r = await check(); setGot(r); if (load && r.proposal) onLoad(r.proposal); };
  const askAgain = on && <Button appearance="subtle" onClick={ask}>Ask Rovo again</Button>;
  const p = got.proposal;
  if (!p) return (
    <SectionMessage appearance="warning" title="Scope proposed by an agent (Rovo or an MCP client), not loaded">
      <Text>{got.error}</Text>
      <ButtonGroup>
        <Button onClick={() => again(false)}>Check again</Button>
        {askAgain}
      </ButtonGroup>
    </SectionMessage>
  );
  return (
    <SectionMessage appearance="discovery" title="Scope proposed by an agent (Rovo or an MCP client), not confirmed">
      <Text>Custodians: {p.scope.custodians.map(c => c.name).join(', ') || 'none'}. From {p.scope.from} to {p.scope.to}. Keyword phrase: {p.scope.keywordPhrase || 'none'}.</Text>
      {p.unknown.length > 0 && <Text>Not found on this site, so left out: {p.unknown.join(', ')}.</Text>}
      {proposalBasis(p) && <Text>{proposalBasis(p)}</Text>}
      {p.rationale && <Text>The agent's reasons: {p.rationale}</Text>}
      <Text>Nothing has been searched. Load it into the scope form, change what you need, then save.</Text>
      <ButtonGroup>
        <Button onClick={() => again(true)}>Load into the scope form</Button>
        {askAgain}
      </ButtonGroup>
    </SectionMessage>
  );
}
