import { open, focused, SITE, tabTo, log } from './kb.mjs';
const key = process.argv[2];
const { ctx, page } = await open();
const top = async () => { await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); }); };
const text = () => page.locator('[data-testid="issue-view-ecosystem.forge.issue-panel"]').innerText().catch(() => '');
const after = async (label, ms) => { await page.waitForTimeout(ms); const f = await focused(page); log({ step: label + ': focus after the action', at: f, lost: !f }); return f; };
try {
  await page.goto(SITE + '/browse/' + key);
  await page.waitForTimeout(16000);
  // Record 1: responsive, then release.
  await top();
  await tabTo(page, f => f.inPanel && f.ph === 'Reason (required)', { label: 'record 1 reason' });
  await page.keyboard.type('Names the signal timing on Main Street.');
  await page.waitForTimeout(1500); // the button enables after UI Kit re-renders
  await tabTo(page, f => f.inPanel && f.name === 'Responsive' && !f.disabled, { max: 2, label: 'record 1 Responsive' });
  await page.keyboard.press('Enter');
  await after('record 1 relevance', 9000);
  await top();
  await tabTo(page, f => f.inPanel && f.name === 'Release' && !f.disabled, { label: 'record 1 Release' });
  await page.keyboard.press('Enter');
  await after('record 1 Release', 9000);
  // The rest: one reason, a press to arm, a second press to decide.
  await top();
  await tabTo(page, f => f.inPanel && /-mark-rest$/.test(f.id), { label: 'reason for the rest' });
  await page.keyboard.type('Not about Main Street signal timing.');
  await page.waitForTimeout(1500);
  await tabTo(page, f => f.inPanel && /^Mark the \d+ undecided not responsive$/.test(f.name) && !f.disabled, { max: 2, label: 'Mark the rest (arm)' });
  await page.keyboard.press('Enter');
  const armed = await after('Mark the rest (armed)', 1500);
  if (!armed || !/^Press again to mark \d+ records? not responsive$/.test(armed.name)) throw new Error('the armed button did not keep focus: ' + JSON.stringify(armed));
  await page.keyboard.press('Enter');
  await after('Mark the rest (decided)', 20000);
  // The gate, and Send reachable and enabled. Not pressed.
  const t = await text();
  const ready = /Ready to respond/.test(t);
  await top();
  const send = await tabTo(page, f => f.inPanel && f.name === 'Send response and resolve', { label: 'Send response and resolve (not pressed)' }).catch(() => null);
  await page.screenshot({ path: '<profile-dir>/' + key + '-C.png' });
  log({ step: 'summary', ready, sendReachable: !!send, sendEnabled: send ? !send.disabled : null });
  console.log(JSON.stringify({ ready, send }));
} catch (e) { console.log('STOPPED', e.message); await page.screenshot({ path: '<profile-dir>/' + key + '-fail.png' }); }
await ctx.close();