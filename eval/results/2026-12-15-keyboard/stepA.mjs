import { open, focused, SITE, tabTo, log } from './kb.mjs';
const key = process.argv[2];
const { ctx, page } = await open();
await page.goto(SITE + '/browse/' + key);
await page.waitForTimeout(10000);
const tb = await page.evaluate(() => [...document.querySelectorAll('button,[role=button],a')].map(b => (b.getAttribute('aria-label') || b.innerText || '').trim()).filter(s => /silcrow/i.test(s)).slice(0, 5));
console.log('toolbar candidates', JSON.stringify(tb));
await tabTo(page, f => /silcrow/i.test(f.name) && !f.inPanel, { label: 'Silcrow panel button' });
await page.keyboard.press('Enter');
await page.waitForTimeout(14000);
await page.screenshot({ path: '<profile-dir>/' + key + '-A.png' });
// dump the panel's order from the top of the page
await page.evaluate(() => document.activeElement && document.activeElement.blur());
const seen = [];
for (let i = 0; i < 400; i++) { await page.keyboard.press('Tab'); const f = await focused(page); if (f && f.inPanel) seen.push([f.tag, f.role, f.name, f.id, f.ph, f.disabled ? 'disabled' : ''].filter(Boolean).join(' | ')); else if (seen.length) break; }
console.log(JSON.stringify(seen, null, 1));
await ctx.close();