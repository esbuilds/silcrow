import { open, SITE } from './lib.mjs';
const { ctx, page } = await open();
const APP = 'a0699bfb-8fb1-490e-a831-baca3c72cc20', ENV = '887a8d59-ed1a-42ed-9f87-790a144ce928';
const shots = [['panel-top', '/browse/REC-48', 0], ['panel-records', '/browse/REC-48', 1400], ['docket', '/jira/servicedesk/projects/REC/queues/apps/' + APP + '/' + ENV, 0]];
for (const [name, url, y] of shots) {
  await page.goto(SITE + url); await page.waitForTimeout(16000);
  await page.addStyleTag({ content: 'html { filter: grayscale(1) !important; }' });
  if (y) await page.evaluate(y => { const p = document.querySelector('[data-testid="issue-view-ecosystem.forge.issue-panel"]'); (p || document.body).scrollIntoView(); window.scrollBy(0, y); document.querySelectorAll('*').forEach(e => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop += y; }); }, y);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '<profile-dir>/gray-' + name + '.png' });
}
await ctx.close();