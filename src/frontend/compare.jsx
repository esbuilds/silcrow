// The "Compare searches" table above the records (V20). c comes from the server (src/ledger/compare.js) and is shown as
// it is: { rows, notes }, or { reason } when the two searches can't be compared, or null when no page is listed.
import React, { useState } from 'react';
import { Button, DynamicTable, Heading, Inline, Link, Stack, Strong, Text } from '@forge/react';

// The words live here: src/ledger/compare.js reaches node:crypto through snapshot.js, so the panel must not import it.
const TITLE = 'Compare searches';
const PAGES_ONLY = "Confluence pages only. Work items, files, whiteboards, databases, email and the older records system aren't counted here.";
const HEAD = [['pages', 'Pages found'], ['released', 'Released'], ['withheld', 'Withheld'], ['notResponsive', 'Not responsive'], ['open', 'Still to decide']];
const KEY_HEAD = ['key', 'On our answer key'];

export function CompareSearches({ c }) {
  const [open, setOpen] = useState(false);
  if (!c) return null;
  if (c.reason) return <Stack space="space.050"><Heading as="h5">{TITLE}</Heading><Text>{c.reason}</Text></Stack>;
  const head = [...HEAD, ...(c.rows.some(r => 'key' in r) ? [KEY_HEAD] : [])];
  const cells = (first, value) => [{ key: 'by', content: first }, ...head.map(([id]) => ({ key: id, content: value(id) }))];
  // Under an open row, each page says Yes in the column that counts it.
  const pageRow = p => ({ key: p.ari, cells: cells(p.url ? <Link href={p.url} openNewTab>{p.title}</Link> : <Text>{p.title}</Text>, id => (id === p.outcome || (id === 'key' && p.key) ? 'Yes' : '')) });
  return (
    <Stack space="space.100">
      <Heading as="h5">{TITLE}</Heading>
      <DynamicTable
        label={TITLE}
        head={{ cells: [{ key: 'by', content: 'Found by' }, ...head.map(([key, content]) => ({ key, content }))] }}
        rows={c.rows.flatMap(r => [{ key: r.id, cells: cells(<Strong>{r.label}</Strong>, id => String(r[id])) }, ...(open ? r.list.map(pageRow) : [])])}
      />
      {c.notes.map(n => <Text key={n}>{n}</Text>)}
      <Text>{PAGES_ONLY}</Text>
      {c.rows.some(r => r.pages) && <Inline><Button appearance="subtle" onClick={() => setOpen(!open)}>{open ? 'Hide the pages' : 'Show the pages'}</Button></Inline>}
    </Stack>
  );
}
