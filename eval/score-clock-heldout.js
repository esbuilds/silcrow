// Scores the clock on eval/clock-heldout-ag.json, or on another file with the same rows.
// Usage: node --no-warnings eval/score-clock-heldout.js [path/to/rows.json]
// "due" rows check dueDate; "count" rows check the AG's own business-day count between two dates.
// A miss is "later" when the clock gives the clerk more time than the AG did (the unsafe direction).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dueDate, businessDaysLeft } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';

const H = new Set(KY_HOLIDAYS.dates);
const file = process.argv[2] ? resolve(process.argv[2]) : new URL('./clock-heldout-ag.json', import.meta.url);
const rows = JSON.parse(readFileSync(file));
const res = rows.map(r => r.kind === 'due'
  ? { ord: r.ord, want: r.due, got: dueDate(r.received, H, r.afterHours), later: (w, g) => g > w }
  : { ord: r.ord, want: r.n, got: businessDaysLeft(r.received, r.date, H), later: (w, g) => g < w });
const misses = res.filter(x => x.got !== x.want);
const later = misses.filter(m => m.later(m.want, m.got));
console.log(`${res.length - misses.length} of ${res.length} match (${later.length} later than the AG)`);
for (const m of misses) console.log(`MISS ${m.ord}: AG ${m.want}, clock ${m.got}${m.later(m.want, m.got) ? ' (later)' : ''}`);
