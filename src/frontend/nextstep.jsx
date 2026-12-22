// The box at the top of the panel (src/ledger/nextstep.js): what's left before Send, and one button for it.
import React from 'react';
import { Button, Inline, SectionMessage, Text } from '@forge/react';

// on: what each action does, by id. busy: a search or a save is running. drafting: drafts are being written, which holds
// a search but not a move to the next record.
export function NextStep({ step, on, busy, drafting }) {
  if (!step) return null;
  return (
    <SectionMessage appearance={step.tone} title={step.title}>
      {step.text && <Text>{step.text}</Text>}
      {step.action && <Inline><Button appearance="primary" isDisabled={busy || (!!drafting && step.action.id !== 'go')} onClick={() => on[step.action.id]()}>{step.action.label}</Button></Inline>}
    </SectionMessage>
  );
}
