// Precedent lines for the clock panel. Pure: no Forge imports, so node --test can run it.
//
// Scope: these quotes come from Attorney General appeal decisions about the KRS 61.880(1) five-day clock.
// They do not cover exemptions, redaction or any other part of the Open Records Act.

import { AG_DECISIONS } from './precedent-data.js';
import { dueDate } from '../clock/kentucky.js';
import { KY_HOLIDAYS } from '../clock/ky-holidays.js';

const HOLIDAYS = new Set(KY_HOLIDAYS.dates);
const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);
const addDay = d => iso(Date.parse(`${d}T00:00:00Z`) + DAY);
const isWeekend = d => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w === 0 || w === 6; };

// A row may be quoted only when the clock counts its window the way the Attorney General did for that row.
// Rows the clock would count differently (24-ORD-058, 25-ORD-082 as submitted) stay out, so a line never cites
// a decision the clock does not follow.
export const QUOTABLE = AG_DECISIONS.filter(r =>
  dueDate(r.received, HOLIDAYS, !!r.afterHours) === r.due);

// Words must all appear in the sentence (case-insensitive). Returns plain rows, no internal notes.
export function searchPrecedents(phrase, { rows = QUOTABLE, limit = 5 } = {}) {
  const words = String(phrase || '').toLowerCase().match(/[a-z]+/g) || [];
  if (!words.length) return [];
  return rows
    .filter(r => { const s = r.sentence.toLowerCase(); return words.every(w => s.includes(w)); })
    .slice(0, limit)
    .map(({ ord, received, due, sentence, url }) => ({ ord, received, due, sentence, url }));
}

// The situations a clock window can contain, each with the phrase that finds a precedent for it.
const SITUATIONS = [
  { situation: 'after-hours', phrase: 'business hours', present: (received, due, afterHours) => afterHours },
  // Kept simple: no "the window has a weekend" line; nearly every five-day window has one, so it said nothing.
  { situation: 'closed-receipt', phrase: 'saturday deemed', present: (received, due, afterHours, holidays) => isWeekend(received) || holidays.has(received) },
  { situation: 'holiday', phrase: 'holiday', present: (received, due, afterHours, holidays) => windowDays(received, due).some(d => holidays.has(d)) },
];

// Days after receipt up to and including the due date (the receipt day itself is not counted, KRS 446.030(1)(a)).
function windowDays(received, due) {
  const out = [];
  for (let d = addDay(received); d <= due; d = addDay(d)) out.push(d);
  return out;
}

// One line per situation that appears in this request's window, at most one decision each.
// Returns [] when nothing in the window needs a precedent.
export function windowPrecedents({ received, due, afterHours = false, holidays = HOLIDAYS, rows = QUOTABLE }) {
  if (!received || !due) return [];
  const out = [];
  for (const { situation, phrase, present } of SITUATIONS) {
    if (!present(received, due, afterHours, holidays)) continue;
    const [hit] = searchPrecedents(phrase, { rows, limit: 1 });
    if (hit) out.push({ situation, ...hit });
  }
  return out;
}
