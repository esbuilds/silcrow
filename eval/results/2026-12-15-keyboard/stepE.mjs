import { open, focused, SITE, tabTo, log } from './kb.mjs';
const key = process.argv[2];
const { ctx, page } = await open();
try {
  await page.goto(SITE + '/browse/' + key);
  await page.waitForTimeout(16000);
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  await tabTo(page, f => f.inPanel && /-attest-role$/.test(f.id), { max: 900, label: 'Your role, for the search declaration' });
  await page.keyboard.press('Meta+A');
  await page.keyboard.type('Records clerk');
  await page.waitForTimeout(1500);
  const box = await tabTo(page, f => f.inPanel && f.tag === 'input' && !f.id, { max: 3, label: 'declaration checkbox' }).catch(async () => { const f = await focused(page); log({ step: 'declaration checkbox: focused instead', at: f }); throw new Error('checkbox not next: ' + JSON.stringify(f)); });
  await page.keyboard.press('Space');
  const checked = await page.evaluate(() => document.activeElement?.type === 'checkbox' && document.activeElement.checked);
  log({ step: 'declaration checkbox checked by Space', checked });
  await page.waitForTimeout(2000);
  const send = await tabTo(page, f => f.inPanel && f.name === 'Send response and resolve' && !f.disabled, { max: 4, label: 'Send response and resolve, enabled (not pressed)' });
  await page.screenshot({ path: '<profile-dir>/' + key + '-E.png' });
  log({ step: 'summary E', sendReachable: true, sendEnabled: !send.disabled, ring: send.ring });
  console.log(JSON.stringify({ box, send }));
} catch (e) { console.log('STOPPED', e.message); await page.screenshot({ path: '<profile-dir>/' + key + '-failE.png' }); }
await ctx.close();