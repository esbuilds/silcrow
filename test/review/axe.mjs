// 10 states x 5 widths x 2 themes = 100 axe runs of the split review alone, against the stub bridge (cookbook 7A).
// node test/review/build.mjs && node test/review/axe.mjs <outDir>   -> <outDir>/axe-results.json, one screenshot per run
// The live app-wide matrix is eval/a11y/run.mjs, run separately on a deployed build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const out = process.argv[2];
if (!out) { console.error('usage: node test/review/axe.mjs <outDir>'); process.exit(2); }
mkdirSync(out, { recursive: true });
// searching: the Frame's own loading line (searches themselves run in the classic panel). proposed-draft: a record
// marked responsive waiting for release or withhold (drafted decisions stay in classic).
const STATES = ['new-scope', 'searching', 'indexed-results', 'graph-failure', 'proposed-draft', 'manual-withholding', 'redaction', 'open-lead', 'attestation', 'sent'];
const WIDTHS = [280, 360, 768, 1024, 1440], THEMES = ['light', 'dark'];
const url = q => new URL('harness/index.html?' + new URLSearchParams(q), import.meta.url).href;

const browser = await chromium.launch();
const rows = [];
for (const state of STATES) for (const theme of THEMES) for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  await page.emulateMedia({ colorScheme: theme });
  const row = { state, theme, width, violations: [], clipped: [], hScroll: false };
  try {
    await page.goto(url({ n: 14, theme, state }));
    await page.locator(state === 'searching' || state === 'new-scope' ? '[role="status"]' : '[role="listbox"]').first().waitFor();
    if (['proposed-draft', 'manual-withholding', 'redaction'].includes(state) && width < 600) {
      await page.getByRole('option').first().click(); // narrow: show the decision pane
    }
    if (state === 'manual-withholding' || state === 'redaction') {
      await page.getByRole('button', { name: 'Withhold or redact...' }).click();
      await page.getByLabel('Exemption', { exact: true }).selectOption({ index: 1 });
      await page.getByLabel('How the exemption applies (sent to the requester)').fill('Fictional personal details of a resident.');
      if (state === 'redaction') await page.getByLabel(/Phrases to redact/).fill('555-0142');
    }
    await page.waitForTimeout(150);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    row.violations = r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(' ')) }));
    row.passes = r.passes.length;
    row.hScroll = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    row.clipped = await page.evaluate(() => [...document.querySelectorAll('input, textarea, select, button')]
      .filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 0.5).map(e => e.id || e.innerText || e.tagName));
    await page.screenshot({ path: `${out}/${state}-${theme}-${width}.png`, fullPage: true });
  } catch (e) { row.error = e.message.split('\n')[0]; }
  rows.push(row);
  console.log(`${state} ${theme} ${width}: ${row.error ? 'ERROR ' + row.error : row.violations.length + ' violations' + (row.hScroll ? ', horizontal scroll' : '') + (row.clipped.length ? ', clipped ' + row.clipped.join('|') : '')}`);
  await ctx.close();
}
await browser.close();
const bad = rows.filter(r => r.error || r.violations.length || r.hScroll || r.clipped.length);
writeFileSync(out + '/axe-results.json', JSON.stringify({ at: new Date().toISOString(), runs: rows.length, failing: bad.length, rows }, null, 1));
console.log(`${rows.length} runs, ${bad.length} failing`);
process.exit(bad.length ? 1 : 0);
