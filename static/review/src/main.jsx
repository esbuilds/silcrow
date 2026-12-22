import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, view, events } from '@forge/bridge';
import { makeAdapter } from './adapter.js';
import { afterDecide } from './decide.js';
import * as P from './payloads.js';

// Frame <-> host events. Events are broadcast to every instance of the app, so each carries the request key and the
// host acts only on its own (host.patch).
export const READY = 'silcrow-review:ready', CLASSIC = 'silcrow-review:classic', HEIGHT = 'silcrow-review:height';

// The host gives the Frame width="100%" and the height sent here (host.patch). Left to size itself, a Frame takes its
// content's natural width (Forge FrameProps: "By default the Frame resizes according to the size of its contents"),
// which on REC-70 laid the review out at 1080px inside a 540px panel. Content height, not scrollHeight: scrollHeight
// never drops below the Frame's current height, so the Frame could only grow.
function reportHeight(issueKey) {
  const root = document.getElementById('root');
  let last = 0;
  const send = () => {
    const px = Math.ceil(root.getBoundingClientRect().height);
    if (px > 0 && px !== last) { last = px; events.emit(HEIGHT, { issueKey, px }); }
  };
  const ro = new ResizeObserver(send);
  ro.observe(root);
  send();
  return () => ro.disconnect();
}

// Navigation only: which record to go to next. Every count on screen comes from the server's snapshot.
const outstanding = r => !r.relevance || (r.relevance.responsive && !r.disclosure);
const stateLine = r => (!r.relevance ? 'Needs a decision' : !r.relevance.responsive ? 'Not responsive'
  : !r.disclosure ? 'Needs release or withhold' : r.disclosure.release ? (r.disclosure.redactions?.length ? 'Release with redactions' : 'Release') : 'Withhold');
const titleOf = r => r.candidate?.title || 'Untitled record';

function Records({ ids, recs, active, onPick }) {
  const [focus, setFocus] = useState(active);
  const move = (e, i) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(ids[i]); return; }
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(ids.length - 1, to));
    setFocus(ids[j]);
    const el = document.getElementById('rec-' + j);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
  };
  const tabStop = ids.includes(focus) ? focus : active ?? ids[0];
  return (
    <ul role="listbox" aria-label="Records" className="records">
      {ids.map((id, i) => (
        <li key={id} id={'rec-' + i} role="option" aria-selected={id === active} tabIndex={id === tabStop ? 0 : -1}
          onKeyDown={e => move(e, i)} onClick={() => onPick(id)} onFocus={() => setFocus(id)}>
          <span className="title">{titleOf(recs[id])}</span>
          <span className="state">{stateLine(recs[id])}</span>
        </li>
      ))}
    </ul>
  );
}

function Decision({ v, id, call, draft, setDraft, onView, onSaved, focusDisclosure }) {
  const r = v.ledger.records[id];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false); // withhold and redaction controls stay closed until opened
  const errRef = useRef(null), releaseRef = useRef(null), toggleRef = useRef(null);
  useEffect(() => { setError(''); setEditing(false); setOpen(false); }, [id]);
  useEffect(() => { if (error) errRef.current?.focus(); }, [error]);
  useEffect(() => { if (focusDisclosure) releaseRef.current?.focus({ preventScroll: true }); }, [focusDisclosure]);
  if (!r) return <p>Pick a record.</p>;
  const sent = !!v.ledger.responded;
  const d = draft || {};
  const set = patch => setDraft({ ...d, ...patch });
  const exemptions = v.exemptions || [];
  const citeOf = x => exemptions.find(e => e.id === x)?.citation || x;
  const phrases = (d.phrases || '').split('\n').map(s => s.trim()).filter(Boolean);

  const submit = async (payload, clears) => {
    setBusy(true);
    try {
      const res = await call('decide', payload);
      const after = afterDecide(v, d, res);
      if (after.view !== v) onView(after.view);
      if (after.error) { setError(after.error); return; } // the draft stays as typed
      setDraft(Object.fromEntries(Object.entries(d).filter(([k]) => !clears.includes(k))));
      setEditing(false); setOpen(false); setError('');
      onSaved(after.view, id);
    } catch (e) { setError(e.message || String(e)); }
    finally { setBusy(false); }
  };
  // Submit buttons stay in the Tab order while incomplete (aria-disabled, not disabled), so a screen reader user meets
  // them; pressing one early says what's missing and sends nothing.
  const [hint, setHint] = useState('');
  useEffect(() => { setHint(''); }, [id, d.responsive, d.reason, d.exemptionId, d.explanation, d.phrases]);
  const gate = (ok, why, run) => ({ 'aria-disabled': ok ? undefined : 'true', onClick: () => (ok ? run() : setHint(why)) });
  const closeOnEscape = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); toggleRef.current?.focus(); } };

  const relevanceForm = (
    <fieldset className="decide" disabled={busy}>
      <legend>Is this record responsive?</legend>
      <label><input type="radio" name={'resp-' + id} checked={d.responsive === true} onChange={() => set({ responsive: true })} /> Responsive</label>
      <label><input type="radio" name={'resp-' + id} checked={d.responsive === false} onChange={() => set({ responsive: false })} /> Not responsive</label>
      <label htmlFor={'reason-' + id}>Reason</label>
      <textarea id={'reason-' + id} rows={3} value={d.reason || ''} onChange={e => set({ reason: e.target.value })} />
      <div className="row">
        <button type="button" className="primary" {...gate(d.responsive !== undefined && !!(d.reason || '').trim(), 'Pick Responsive or Not responsive and give a reason first.',
          () => submit(P.relevance(id, d.responsive, d.reason || ''), ['responsive', 'reason']))}>{busy ? 'Saving...' : 'Save decision'}</button>
        {editing && <button type="button" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
    </fieldset>
  );

  const disclosureForm = (
    <fieldset className="decide" disabled={busy}>
      <legend>Release or withhold</legend>
      <p className="note">Release sends the whole record to the requester as a file.</p>
      <div className="row">
        <button type="button" className="primary" ref={releaseRef} onClick={() => submit(P.release(id), [])}>{busy ? 'Saving...' : 'Release'}</button>
        <button type="button" ref={toggleRef} aria-expanded={open} aria-controls={'withhold-' + id} onClick={() => setOpen(o => !o)}
          onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>Withhold or redact...</button>
      </div>
      {open && (
        <div id={'withhold-' + id} className="withhold" onKeyDown={closeOnEscape}>
          <label htmlFor={'ex-' + id}>Exemption</label>
          <select id={'ex-' + id} value={d.exemptionId || ''} onChange={e => set({ exemptionId: e.target.value || undefined })}>
            <option value="">Pick an exemption</option>
            {exemptions.map(e => <option key={e.id} value={e.id}>{e.citation}</option>)}
          </select>
          <label htmlFor={'why-' + id}>How the exemption applies (sent to the requester)</label>
          <textarea id={'why-' + id} rows={3} value={d.explanation || ''} onChange={e => set({ explanation: e.target.value })} />
          {!r.candidate?.file && <>
            <label htmlFor={'ph-' + id}>Phrases to redact, one per line (only for Release with redactions)</label>
            <textarea id={'ph-' + id} rows={3} value={d.phrases || ''} onChange={e => set({ phrases: e.target.value })} />
          </>}
          <div className="row">
            <button type="button" {...gate(!!d.exemptionId && !!(d.explanation || '').trim(), 'To withhold, pick an exemption and say how it applies.',
              () => submit(P.withhold(id, d.exemptionId, d.explanation), ['exemptionId', 'explanation', 'phrases']))}>Withhold</button>
            {!r.candidate?.file && <button type="button" {...gate(phrases.length > 0 && !!d.exemptionId && !!(d.explanation || '').trim(), 'To release with redactions, list the phrases, pick an exemption and say how it applies.',
              () => submit(P.redact(id, phrases, d.exemptionId, d.explanation), ['exemptionId', 'explanation', 'phrases']))}>Release with redactions</button>}
          </div>
          {(!d.exemptionId || !(d.explanation || '').trim()) && <p className="note">To withhold or redact, pick an exemption and say how it applies.</p>}
        </div>
      )}
    </fieldset>
  );

  const disc = r.disclosure;
  return (
    <section aria-labelledby="decision-h">
      <h2 id="decision-h" tabIndex={-1}>{titleOf(r)}</h2>
      <ul className="paths">{(v.paths?.[id] || []).map((p, i) => <li key={i}>{p}</li>)}</ul>
      {error && <p className="error" role="alert" tabIndex={-1} ref={errRef}>{error}</p>}
      <p className="note" aria-live="polite">{hint}</p>
      {r.candidate?.form ? <p className="note">Whiteboards, databases and emails are decided in the classic panel.</p>
        : sent ? null
          : !r.relevance || editing ? relevanceForm
            : r.relevance.responsive && !disc ? disclosureForm : null}
      <dl>
        <dt>Responsive</dt><dd>{r.relevance ? (r.relevance.responsive ? 'Yes' : 'No') + ': ' + r.relevance.reason : 'Not decided'}</dd>
        <dt>Release</dt><dd>{!disc ? 'Not decided' : disc.byHand ? 'Provided by hand'
          : disc.redactions?.length ? 'Release with ' + disc.redactions.length + (disc.redactions.length === 1 ? ' phrase' : ' phrases') + ' redacted under ' + citeOf(disc.exemptionId) + ': ' + disc.explanation
            : disc.release ? 'Release' : 'Withhold under ' + citeOf(disc.exemptionId) + ': ' + disc.explanation}</dd>
      </dl>
      {!sent && !r.candidate?.form && r.relevance && !editing && (
        <div className="row">
          <button type="button" onClick={() => { setDraft({ ...d, responsive: r.relevance.responsive, reason: d.reason ?? r.relevance.reason }); setEditing(true); }}>Change responsive decision</button>
          {disc && <button type="button" disabled={busy} onClick={() => submit(P.clearRelease(id), [])}>Change release decision</button>}
        </div>
      )}
    </section>
  );
}

function App() {
  const [s, setS] = useState({ phase: 'loading' });
  const [active, setActive] = useState(null);
  const [pane, setPane] = useState('record'); // narrow widths: one pane at a time, active record kept
  const [said, setSaid] = useState('');
  const [drafts, setDrafts] = useState({}); // unsent text per record, in memory only, kept through refusals
  const [focusReq, setFocusReq] = useState(null); // { to: 'record', id } | { to: 'heading', n } | { to: 'disclosure', n } | { to: 'next' }
  const key = s.issueKey;
  const classic = () => events.emit(CLASSIC, { issueKey: key });

  useEffect(() => {
    (async () => {
      await view.theme.enable();
      const ctx = await view.getContext();
      const issueKey = ctx?.extension?.issue?.key;
      const call = makeAdapter(invoke, { issueKey });
      const v = await call('loadReview');
      if (v?.error && !v.issueKey) throw new Error(v.error);
      setS({ phase: 'ready', issueKey, v, call });
      events.emit(READY, { issueKey });
      reportHeight(issueKey);
    })().catch(e => setS(x => ({ ...x, phase: 'error', error: e.message || String(e) })));
  }, []);

  const ids = s.v?.ledger ? (s.v.order || Object.keys(s.v.ledger.records)).filter(id => s.v.ledger.records[id]) : [];
  // Focus moves after the screen has the new data, never on load: opening the review moves no focus.
  useEffect(() => {
    if (!focusReq || focusReq.to === 'disclosure') return;
    const el = focusReq.to === 'record' ? document.getElementById('rec-' + ids.indexOf(focusReq.id))
      : focusReq.to === 'heading' ? document.getElementById('decision-h') : document.querySelector('.next');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [focusReq]);

  if (s.phase !== 'ready') {
    return (
      <main className="boot">
        <p role="status">{s.phase === 'loading' ? 'Loading the review...' : 'The split review could not load: ' + s.error}</p>
        {s.phase === 'error' && <button type="button" onClick={classic}>Return to classic</button>}
      </main>
    );
  }
  const { v } = s;
  if (!v.ledger) return <main className="boot"><p role="status">No search has run on {key} yet. Start it in the classic panel.</p><button type="button" onClick={classic}>Return to classic</button></main>;
  const recs = v.ledger.records;
  const cur = active && recs[active] ? active : ids[0];
  const nextLine = v.snapshot?.next?.line || v.check?.reasons?.[0] || '';
  const nextAfter = (order, from, rs) => { const at = order.indexOf(from); return [...order.slice(at + 1), ...order.slice(0, at)].find(x => outstanding(rs[x])); };
  const jumpNext = () => { const n = nextAfter(ids, cur, recs); if (n) { setActive(n); setPane('decision'); setFocusReq({ to: 'record', id: n }); } };
  const onSaved = (res, id) => {
    const rs = res.ledger.records, order = (res.order || Object.keys(rs)).filter(x => rs[x]);
    const left = res.snapshot?.counts?.decisions?.undecided;
    const rest = Number.isInteger(left) ? ' ' + left + ' remaining.' : '';
    // A responsive mark leaves the count where it was, and a live region doesn't repeat identical text, so it says so.
    if (outstanding(rs[id])) { setSaid('Marked responsive. Release or withhold next.' + rest); setFocusReq({ to: 'disclosure', n: Date.now() }); return; }
    setSaid('Decision saved.' + rest);
    const n = nextAfter(order, id, rs);
    if (n) { setActive(n); setPane('record'); setFocusReq({ to: 'record', id: n }); }
    else setFocusReq({ to: 'next' }); // nothing left here: the header says what's next (leads, declaration), never auto-submits
  };
  return (
    <main className={'review pane-' + pane}>
      <header className="head">
        <strong>{key}</strong>
        {v.due && <span>Decision due {v.due}</span>}
        {nextLine && <span className="next" tabIndex={-1}>{nextLine}</span>}
        <a href="#decision-h" className="skip" onClick={e => { e.preventDefault(); setPane('decision'); requestAnimationFrame(() => document.getElementById('decision-h')?.focus()); }}>Skip to current decision</a>
        {ids.some(x => outstanding(recs[x])) && <button type="button" className="link" onClick={jumpNext}>Next record that needs a decision</button>}
      </header>
      <nav className="switch" aria-label="Pane">
        <button type="button" aria-pressed={pane === 'record'} onClick={() => setPane('record')}>Records</button>
        <button type="button" aria-pressed={pane === 'decision'} onClick={() => setPane('decision')}>Decision</button>
      </nav>
      <div className="split">
        <div className="left"><Records ids={ids} recs={recs} active={cur} onPick={id => {
          setActive(id); setPane('decision');
          // Under 600px the list hides when the decision shows, so focus follows to the record's heading.
          if (matchMedia('(max-width: 599px)').matches) setFocusReq({ to: 'heading', n: Date.now() });
        }} /></div>
        <div className="right">
          <Decision v={v} id={cur} call={s.call} draft={drafts[cur]} setDraft={d => setDrafts(x => ({ ...x, [cur]: d }))}
            onView={nv => setS(x => ({ ...x, v: nv }))} onSaved={onSaved} focusDisclosure={focusReq?.to === 'disclosure' ? focusReq.n : 0} />
        </div>
      </div>
      <p role="status" aria-live="polite" className="sr">{said}</p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
