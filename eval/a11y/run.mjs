// axe-core on every Silcrow screen on the video site, at 280, 375, 768, 1024 and 1440 px, in Jira's light
// and dark themes. Scoped to Silcrow's own UI (Forge's #forge-ui-height-observer-wrapper), so Jira's own markup isn't
// counted. Signed-in screens reuse the judge browser's session over CDP (tools/judge-browser, port 9333, the account's
// Jira theme set to "Match browser"); the public log is also run signed out, in a fresh browser with no cookies.
// node eval/a11y/run.mjs <outDir> [screen:theme:width ...]   -> <outDir>/results.json and one element screenshot per run.
// With cases listed, only those run, and their rows replace the same rows in an existing results.json (a rerun of a
// run that glitched: a navigation mid-scan, or a page that didn't switch theme).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const SITE = 'https://one-atlas-zize.atlassian.net', APP = 'a0699bfb-8fb1-490e-a831-baca3c72cc20', ENV = '887a8d59-ed1a-42ed-9f87-790a144ce928';
const [out, ...only] = process.argv.slice(2);
if (!out) { console.error('usage: node eval/a11y/run.mjs <outDir>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const WRAP = '#forge-ui-height-observer-wrapper';
const PANEL = '[data-testid="issue-view-ecosystem.forge.issue-panel"]';
const SCREENS = [
  { name: 'panel-before-search', url: '/browse/REC-2', scope: PANEL },
  { name: 'panel-after-search', url: '/browse/REC-29', scope: PANEL },
  { name: 'panel-with-drafts', url: '/browse/REC-24', scope: PANEL },
  { name: 'panel-after-send', url: '/browse/REC-31', scope: PANEL },
  { name: 'setup', url: `/jira/settings/apps/${APP}/${ENV}`, scope: WRAP },
  { name: 'docket', url: `/jira/servicedesk/projects/REC/queues/apps/${APP}/${ENV}`, scope: WRAP },
  { name: 'intake', url: '/servicedesk/customer/portal/14/create/336', scope: WRAP },
  { name: 'requester-status', url: '/servicedesk/customer/portal/14/REC-31', scope: WRAP },
  { name: 'public-log-signed-in', url: `/jira/apps/${APP}/${ENV}`, scope: WRAP },
  { name: 'public-log-signed-out', url: `/jira/apps/${APP}/${ENV}`, scope: WRAP, signedOut: true },
];
const WIDTHS = [280, 375, 768, 1024, 1440];
const THEMES = ['light', 'dark'];

// The judge browser's sign-in is copied once, then every run happens in a headless browser, so nothing opens or
// moves on screen.
const judge = await chromium.connectOverCDP('http://127.0.0.1:9333');
const state = await judge.contexts()[0].storageState();
await judge.close(); // over CDP this disconnects; the judge browser keeps running
const fresh = await chromium.launch();
const signedIn = await fresh.newContext({ storageState: state });
const anon = await fresh.newContext();
const results = [];
for (const s of SCREENS) for (const theme of THEMES) for (const width of WIDTHS) {
  if (only.length && !only.includes(`${s.name}:${theme}:${width}`)) continue;
  const page = await (s.signedOut ? anon : signedIn).newPage();
  const row = { screen: s.name, theme, width, url: s.url, found: false, violations: [], error: null };
  try {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(SITE + s.url, { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 40 && !row.found; i++) {
      await page.waitForTimeout(1000);
      row.found = await page.evaluate(sel => (document.querySelector(sel)?.innerText || '').trim().length > 80, s.scope);
      if (!row.found && i === 10 && s.scope === PANEL) { const b = page.getByRole('button', { name: /^Silcrow$/ }); if (await b.count()) await b.first().click().catch(() => {}); }
    }
    await page.waitForTimeout(1500);
    row.colorMode = await page.evaluate(() => document.documentElement.getAttribute('data-color-mode'));
    if (row.found) {
      const r = await new AxeBuilder({ page }).include(s.scope).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      row.violations = r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 5).map(n => n.target.join(' ')), summary: v.nodes[0]?.failureSummary?.slice(0, 300) }));
      row.passes = r.passes.length;
      const el = page.locator(s.scope).first();
      await el.screenshot({ path: `${out}/${s.name}-${theme}-${width}.png` }).catch(e => { row.shotError = e.message.slice(0, 80); });
    } else await page.screenshot({ path: `${out}/${s.name}-${theme}-${width}-notfound.png` });
  } catch (e) { row.error = e.message.split('\n')[0].slice(0, 200); }
  results.push(row);
  console.log(`${s.name} ${theme} ${width}: ${row.found ? `${row.violations.length} rules violated (${row.violations.reduce((n, v) => n + v.nodes, 0)} nodes)` : 'NOT FOUND'}${row.colorMode && row.colorMode !== theme ? ` (page in ${row.colorMode})` : ''}${row.error ? ` ERROR ${row.error}` : ''}`);
  await page.close();
}
const key = r => `${r.screen}:${r.theme}:${r.width}`;
const prior = only.length && existsSync(`${out}/results.json`) ? JSON.parse(readFileSync(`${out}/results.json`)) : null;
const merged = prior ? prior.results.map(r => results.find(x => key(x) === key(r)) ? { ...results.find(x => key(x) === key(r)), rerun: true } : r) : results;
writeFileSync(`${out}/results.json`, JSON.stringify({ at: prior?.at || new Date().toISOString(), rerunAt: prior ? new Date().toISOString() : undefined, site: SITE, widths: WIDTHS, themes: THEMES, results: merged }, null, 1));
await fresh.close();
