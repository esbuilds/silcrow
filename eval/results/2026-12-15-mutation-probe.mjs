// Calls the engine on a few inputs; prints ok when every call returns. A mutant that loops never prints.
const e = await import(process.cwd() + '/src/clock/engine.js');
const ids = ['ky', 'us-federal', 'pa', 'de', 'in', 'nj'];
for (const id of ids) { const j = e.jurisdiction(id);
  for (const d of ['2026-12-01', '2026-12-05', '2027-03-26', '2029-03-29']) for (const ah of [false, true]) {
    const closed = ['2026-12-03', '2027-03-29'];
    const due = e.dueDate(j, d, ah, closed); e.extendedDue(j, d, ah, closed); e.dueTrace(j, d, ah, closed); e.dayZero(j, d, ah, closed);
    if (due) { e.daysLeft(j, d, due, closed); e.daysLeft(j, '2027-12-31', due, closed); }
  }
  e.holidayName(j, '2026-12-25'); e.holidayName(j, '2027-12-31'); e.holidaysFor(j, 2026); e.holidaysFor(j, 2029);
}
e.easter(2029); e.jurisdictionList(); e.isBuilt(null);
console.log('ok');
