// Shown after Send stopped because a redacted phrase can still be read somewhere else (src/ledger/phrasestop.js): the
// places, and the clerk's one way through. The server keeps who pressed it, when, and exactly these places.
import React from 'react';
import { Button, SectionMessage, Text } from '@forge/react';

const CHECKED = 'I checked them'; // a button doesn't wrap, and this one sits two boxes deep in a panel 280 px wide

export function PhraseStop({ stop, busy, onConfirm }) {
  if (!stop?.places?.length) return null;
  return (
    <SectionMessage appearance="warning" title="A phrase you redacted can still be read elsewhere">
      {[...new Set(stop.places.map(p => p.name))].map(n => <Text key={n}>{n}</Text>)}
      <Text>If it's exempt there too, redact it, withhold that record or change the wording, then press Send again.</Text>
      <Text>{`If these places can go out as they are, press ${CHECKED}. That doesn't send anything.`}</Text>
      <Button isDisabled={!!busy} onClick={onConfirm}>{CHECKED}</Button>
    </SectionMessage>
  );
}
