import { open, SITE } from './lib.mjs';
const { ctx, page } = await open();
await page.goto(SITE + '/jira');
await page.waitForTimeout(4000);
const out = await page.evaluate(async () => {
  const sd = await (await fetch('/rest/servicedeskapi/servicedesk')).json();
  const desk = sd.values.find(v => v.projectKey === 'REC');
  const types = await (await fetch('/rest/servicedeskapi/servicedesk/' + desk.id + '/requesttype')).json();
  const t = types.values.find(v => /public records/i.test(v.name));
  const r = await fetch('/rest/servicedeskapi/request', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlassian-Token': 'no-check' },
    body: JSON.stringify({ serviceDeskId: desk.id, requestTypeId: t.id, requestFieldValues: { summary: 'Keyboard-only test request (lane Q): Main Street signal timing' } }) });
  const j = await r.json();
  return { desk: desk.id, type: t.id + ' ' + t.name, status: r.status, key: j.issueKey, err: j.errorMessage };
});
console.log(JSON.stringify(out));
await ctx.close();