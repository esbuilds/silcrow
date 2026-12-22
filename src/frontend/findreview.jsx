// What a rerun found (src/ledger/rerun.js), under the Rerun button: how many pages first, then each page, its path and
// the clerk's decision on it, and for one that needs follow-up, sending it (src/ledger/rerunreview.js). r comes from the
// server, which leaves out every page the person looking can't open.
import React, { useState } from 'react';
import { Button, Checkbox, Heading, Inline, Label, Link, Stack, Strong, Text, Textfield } from '@forge/react';
import { LATE_CHECK_BUTTON, LATE_EXPLAIN, LATE_SEND_BUTTON, lateStatement, RERUN_NONE, rerunDeniedLine, rerunFailedLine, rerunIntro, rerunUnreadLine, shortDate } from '../ledger/copy.js';

const STATUS = { 'follow-up': 'Needs follow-up', outside: 'Outside this request' };
const NOTHING_CHANGES = `Deciding here doesn't change the response that was sent, reopen the request or send anything. Only "${LATE_SEND_BUTTON}" sends a page, and the first response stays as it was.`;
const countLine = n => (n === 1 ? "1 page turned up that wasn't in the original search" : `${n} pages turned up that weren't in the original search`);
const hiddenLine = list => `Decided on pages not named here: ${Object.entries(STATUS).map(([id, label]) => [list.filter(s => s === id).length, label]).filter(([n]) => n).map(([n, label]) => `${label} ${n}`).join(', ')}.`;

function Find({ c, lines, can, busy, saved, onDecide, onSend, onCheck }) {
  const d = c.review, changed = !!d && d.version !== c.version, held = !!(d?.sent || d?.unfinished); // sent, or maybe sent: no new decision
  const [read, setRead] = useState(false);
  const [reason, setReason] = useState('');
  const [editing, setEditing] = useState(false);
  const id = `find-reason-${c.pageId}`;
  return (
    <Stack space="space.050">
      {c.webUrl ? <Link href={c.webUrl} openNewTab>{c.title}</Link> : <Text>{c.title}</Text>}
      {lines.map(l => <Text key={l}>{l}</Text>)}
      {d && <Text><Strong>{STATUS[d.status]}</Strong>: {d.reason}</Text>}
      {d && <Text>{`${d.byName ? `${d.byName}, ` : ''}${shortDate(d.at)}, page version ${d.version}.`}</Text>}
      {d?.sent && <Text>{`Sent to the requester${d.sent.byName ? ` by ${d.sent.byName}` : ''}, ${shortDate(d.sent.at)}, page version ${d.sent.version}. SHA-256 ${d.sent.sha256}.`}</Text>}
      {d?.sent && changed && <Text>{`The page changed after it was sent (version ${d.sent.version} to ${c.version}). If the requester should have the new version, write a reply on the request.`}</Text>}
      {d?.unfinished && <Text>{d.unfinished}</Text>}
      {can && d?.unfinished && <Inline><Button isDisabled={!!busy} onClick={() => onCheck({ pageId: c.pageId })}>{LATE_CHECK_BUTTON}</Button></Inline>}
      {changed && !held && <Text>{`The page changed after this decision (version ${d.version} to ${c.version}). Decide again.`}</Text>}
      {can && d?.status === 'follow-up' && !changed && !editing && !held && (
        <Stack space="space.050">
          <Text>{LATE_EXPLAIN}</Text>
          <Checkbox label={lateStatement(d.version)} isChecked={read} onChange={e => setRead(e.target.checked)} />
          <Inline><Button isDisabled={!!busy || !read} onClick={() => onSend({ pageId: c.pageId, version: d.version, confirmed: read })}>{LATE_SEND_BUTTON}</Button></Inline>
        </Stack>
      )}
      {can && d && !changed && !editing && !held && <Inline><Button key={saved ? 'saved' : 'kept'} appearance="subtle" autoFocus={saved} isDisabled={!!busy} onClick={() => setEditing(true)}>Change</Button></Inline>}
      {can && !held && (!d || changed || editing) && (
        <Stack space="space.050">
          <Label labelFor={id}>Reason (the requester doesn't see it)</Label>
          <Textfield id={id} autoFocus={editing} defaultValue={reason} onChange={e => setReason(e.target.value)} />
          <Inline space="space.100" shouldWrap>
            {Object.entries(STATUS).map(([status, label]) => <Button key={status} isDisabled={!!busy || !reason.trim()} onClick={() => onDecide({ pageId: c.pageId, version: c.version, status, reason })}>{label}</Button>)}
            {editing && <Button appearance="subtle" onClick={() => setEditing(false)}>Cancel</Button>}
          </Inline>
        </Stack>
      )}
    </Stack>
  );
}

// onReview(payload) calls reviewFind and answers true when it saved. onSend calls sendFind, onCheck checkFind.
export function RerunFinds({ r, busy, onReview, onSend, onCheck }) {
  const [saved, setSaved] = useState(null); // the page just decided: its Change button mounts again with the focus (the key, as in focus.js)
  const total = r.before.length + r.after.length + r.denied + r.unread;
  const { rev, ledgerRev, off, canResolve } = r.deciding;
  const onDecide = async p => { setSaved(null); if (await onReview({ ...p, rev: ledgerRev, reviewRev: rev })) setSaved(p.pageId); };
  // The key changes with each decision, so a saved row starts clean and a refused one keeps what the clerk typed.
  const row = (c, lines) => <Find key={`${c.pageId}-${c.review?.at || ''}`} c={c} lines={lines} can={canResolve && !off} busy={busy} saved={saved === c.pageId} onDecide={onDecide} onSend={p => onSend({ ...p, rev: ledgerRev, reviewRev: rev })} onCheck={onCheck} />;
  const found = (list, when) => list.map(c => row(c, [...(r.paths[c.pageAri] || []), `Last changed ${when} the day this request was received.`]));
  return (
    <Stack space="space.100">
      {total ? <Heading as="h4">{countLine(total)}</Heading> : <Text>{RERUN_NONE}</Text>}
      {r.failed > 0 && <Text>{rerunFailedLine(r.failed)}</Text>}
      {found(r.before, 'before')}
      {found(r.after, 'on or after')}
      {r.denied > 0 && <Text>{rerunDeniedLine(r.denied)}</Text>}
      {r.unread > 0 && <Text>{rerunUnreadLine(r.unread)}</Text>}
      {r.earlier.length > 0 && <Text><Strong>Decided earlier and not reached by this rerun</Strong></Text>}
      {r.earlier.map(c => row(c, []))}
      {r.hiddenReviews.length > 0 && <Text>{hiddenLine(r.hiddenReviews)}</Text>}
      {off ? <Text>{off}</Text> : canResolve && (total > 0 || r.earlier.length > 0) && <Text>{NOTHING_CHANGES}</Text>}
      <Text>{rerunIntro(r.at, r.sealedAt)}</Text>
    </Stack>
  );
}
