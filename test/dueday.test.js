import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueDate } from '../src/clock/kentucky.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';
import { dueDay, disputedDays } from '../src/statewide/dueday.js';
import { stripSvg } from '../src/frontend/stripsvg.js';
import { OVERDUE_NEXT_STEP, DUE_DAY_RANGE, DUE_DAY_DELAY_NOTE } from '../src/ledger/copy.js';

const H = new Set(KY_HOLIDAYS.dates);

test('a plain week: the card\'s own example, and the date is the clock\'s date', () => {
  const r = dueDay('2026-12-04', '2026-12-09');
  assert.equal(r.lines[0], 'Due Friday, Dec 11, 2026: five business days under KRS 61.880(1). Today is business day 3.');
  assert.equal(r.due, dueDate('2026-12-04', H));
  assert.equal(r.early, null);
  assert.equal(r.overdue, false);
  assert.ok(!r.lines.includes(OVERDUE_NEXT_STEP));
  assert.equal(r.lines.at(-1), DUE_DAY_DELAY_NOTE);
  assert.match(DUE_DAY_DELAY_NOTE, /Not legal advice\.$/);
});

test('where no disputed day is in the count, the due date never differs from the clock', () => {
  for (const sent of ['2026-12-01', '2026-11-20', '2026-09-01', '2026-07-01', '2026-11-25']) {
    const r = dueDay(sent, '2026-12-07');
    assert.equal(r.due, dueDate(sent, H), sent);
    assert.equal(r.early, null, sent);
  }
});

test('sent on a weekend: received the next business day, which is day zero', () => {
  const r = dueDay('2026-12-05', '2026-12-07'); // Saturday, read on Monday
  assert.equal(r.due, '2026-12-14');
  assert.equal(r.lines[0], 'Due Monday, Dec 14, 2026: five business days under KRS 61.880(1). Today counts as the day it was received. The count starts on the next business day.');
  assert.equal(r.afterHours, null); // after hours on a Saturday still lands on Monday
  assert.equal(dueDay('2026-12-05', '2026-12-06').lines[0], 'Due Monday, Dec 14, 2026: five business days under KRS 61.880(1). Today is not a business day, so it is not counted.');
});

test('sent on a holiday: Thanksgiving and the day after are skipped (26-ORD-479 footnote 1)', () => {
  const r = dueDay('2026-11-26', '2026-12-07'); // Thursday, Thanksgiving; Friday is the extra day
  assert.equal(r.due, '2026-12-07');
  assert.equal(r.lines[0], 'Due Monday, Dec 7, 2026: five business days under KRS 61.880(1). Today is business day 5, the last day.');
  assert.deepEqual(r.row.days.slice(0, 5).map(d => d.kind), ['holiday', 'holiday', 'weekend', 'weekend', 'business']);
  assert.equal(r.row.days[4].n, 0);
});

test('after hours moves the date by a business day, and the page says so', () => {
  const r = dueDay('2026-12-02', '2026-12-07');
  assert.equal(r.afterHours, '2026-12-10');
  assert.ok(r.lines.includes('If it arrived after the agency closed for the day, the count starts a business day later: due Thursday, Dec 10, 2026.'));
});

test('past due: the next step is the portal panel\'s own text, citing KRS 61.880(4)', () => {
  const r = dueDay('2026-11-16', '2026-12-07');
  assert.equal(r.lines[0], 'Due Monday, Nov 23, 2026: five business days under KRS 61.880(1). That was 8 business days ago.');
  assert.equal(r.overdue, true);
  assert.ok(r.lines.includes(OVERDUE_NEXT_STEP));
  assert.match(OVERDUE_NEXT_STEP, /KRS 61\.880\(4\)/);
  assert.match(readFileSync(new URL('../src/frontend/requester.jsx', import.meta.url), 'utf8'), /s === 'overdue' && isKentucky\(j\) && <Text>\{OVERDUE_NEXT_STEP\}<\/Text>/);
  assert.equal(dueDay('2026-11-27', '2026-12-08').lines[0], 'Due Monday, Dec 7, 2026: five business days under KRS 61.880(1). That was 1 business day ago.');
});

test('the weekend right after the due date is not overdue yet', () => {
  const w = dueDay('2026-12-04', '2026-12-12'); // due Friday Dec 11, read on Saturday
  assert.equal(w.due, '2026-12-11');
  assert.equal(w.overdue, false);
  assert.equal(w.lines[0], 'Due Friday, Dec 11, 2026: five business days under KRS 61.880(1). That day has passed, and no business day has gone by since.');
  assert.ok(!w.lines.includes(OVERDUE_NEXT_STEP));
});

test('Good Friday 2026: both dates shown, the later one is the due date, the clock keeps the earlier', () => {
  const r = dueDay('2026-03-30', '2026-04-02');
  assert.equal(r.early, dueDate('2026-03-30', H));
  assert.equal(r.early, '2026-04-06');
  assert.equal(r.due, '2026-04-07');
  assert.equal(r.lines[0], 'Due Tuesday, Apr 7, 2026: five business days under KRS 61.880(1), taking the later of two dates. Today is business day 3.');
  assert.match(r.lines[1], /^Friday, Apr 3, 2026 is Good Friday\. .*24-ORD-109.*26-ORD-214/);
  assert.equal(r.lines[2], 'With that day counted as a business day, the due date is Monday, Apr 6, 2026. Counted as a holiday, it is Tuesday, Apr 7, 2026. This page uses the later date.');
  assert.equal(r.row.due, '2026-04-07');
  assert.equal(r.row.days.find(d => d.date === '2026-04-03').kind, 'holiday');
});

test('where decisions disagree, overdue waits for the later date', () => {
  assert.equal(dueDay('2026-03-30', '2026-04-07').overdue, false); // a business day past the clock's date, not past the later one
  assert.ok(!dueDay('2026-03-30', '2026-04-07').lines.includes(OVERDUE_NEXT_STEP));
  assert.equal(dueDay('2026-03-30', '2026-04-08').overdue, false); // Apr 8 is the after-hours due date
  assert.equal(dueDay('2026-03-30', '2026-04-09').overdue, true);
});

test('two disputed days in one count: Lincoln and Washington, February 2026', () => {
  const r = dueDay('2026-02-10', '2026-02-11');
  assert.equal(r.early, '2026-02-17');
  assert.equal(r.due, '2026-02-19');
  assert.match(r.lines[1], /^Thursday, Feb 12, 2026 is Lincoln's Birthday\./);
  assert.match(r.lines[2], /^Monday, Feb 16, 2026 is Washington's Birthday\./);
  assert.equal(r.lines[3], 'With those days counted as business days, the due date is Tuesday, Feb 17, 2026. Counted as holidays, it is Thursday, Feb 19, 2026. This page uses the later date.');
});

test('the disputed days are the ones ky-holidays.js says it leaves out, and none is in the clock', () => {
  const d26 = disputedDays(2026);
  assert.deepEqual([...d26.keys()].sort(), ['2026-01-19', '2026-01-30', '2026-02-12', '2026-02-16', '2026-04-03', '2026-06-03', '2026-06-19', '2026-10-12']);
  assert.equal([...disputedDays(2024).entries()].find(([, v]) => v.name === 'Good Friday')[0], '2024-03-29'); // 24-ORD-109
  assert.equal([...disputedDays(2025).entries()].find(([, v]) => v.name === 'Good Friday')[0], '2025-04-18');
  const src = readFileSync(new URL('../src/clock/ky-holidays.js', import.meta.url), 'utf8');
  for (const ord of ['24-ORD-058', '25-ORD-082', '26-ORD-173', '25-ORD-059', '24-ORD-109', '24-ORD-256', '26-ORD-214', '25-ORD-181']) assert.ok(src.includes(ord), ord);
  // Jan 19, 2026 is also the third Monday in January, a state holiday, so it is never named as disputed.
  assert.ok(!dueDay('2026-01-14', '2026-01-15').lines.some(l => l.startsWith('Monday, Jan 19')));
});

test('anything but a real date in the last year gets the range line and nothing else', () => {
  for (const bad of [undefined, null, '', 'x', 20261201, '2026-02-30', '2026-12-08', '2025-12-01', '2026-12-01T00:00:00Z', { toString: () => '2026-12-01' }]) {
    assert.deepEqual(dueDay(bad, '2026-12-07'), { ok: false, lines: [DUE_DAY_RANGE] });
  }
  assert.equal(dueDay('2025-12-08', '2026-12-07').ok, true);
});

test('the strip row draws with its own labels, and an old request runs off the strip', () => {
  const r = dueDay('2026-12-02', '2026-12-07');
  const svg = stripSvg([r.row], [r.meta]);
  assert.match(svg, /Your request, sent Dec 2</);
  assert.match(svg, /Due \(day 5\), Dec 9</);
  assert.match(svg, /Today, Dec 7</);
  assert.ok(!svg.includes('per the decision') && !svg.includes('Responsive'));
  const old = dueDay('2026-02-10', '2026-12-07');
  const oldSvg = stripSvg([old.row], [old.meta]);
  assert.match(oldSvg, /Due \(day 5\), Feb 19, the later date</);
  assert.match(oldSvg, /Today, Dec 7, off the strip</);
  assert.equal(old.lines[0], 'Due Thursday, Feb 19, 2026: five business days under KRS 61.880(1), taking the later of two dates. That was 197 business days ago.');
});

test('this card leaves the clock files alone', () => {
  const src = readFileSync(new URL('../src/statewide/dueday.js', import.meta.url), 'utf8');
  assert.match(src, /from '\.\.\/clock\/kentucky\.js'/);
  assert.ok(!/KY_HOLIDAYS\.dates\.(push|splice)|KY_HOLIDAYS\.dates\s*=/.test(src));
  assert.equal(dueDate('2026-03-30', new Set(KY_HOLIDAYS.dates)), '2026-04-06'); // unchanged after dueDay ran above
});

test('the KRS 61.880(4) step waits for the after-hours due date, since the page cannot know when the request arrived', () => {
  // Sent Wed Dec 2, 2026: due Wed Dec 9, or Thu Dec 10 if it arrived after closing.
  const onAfterHours = dueDay('2026-12-02', '2026-12-10');
  assert.equal(onAfterHours.due, '2026-12-09');
  assert.equal(onAfterHours.afterHours, '2026-12-10');
  assert.equal(onAfterHours.overdue, false);
  assert.ok(!onAfterHours.lines.includes(OVERDUE_NEXT_STEP));
  const dayAfter = dueDay('2026-12-02', '2026-12-11');
  assert.equal(dayAfter.overdue, true);
  assert.ok(dayAfter.lines.includes(OVERDUE_NEXT_STEP));
});
