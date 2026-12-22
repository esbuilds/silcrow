// Cookbook 7A spot checks beyond axe: 200% zoom and what a screen reader is given (accessibility tree, names, live
// lines). Not a real screen reader: the tree is what VoiceOver and NVDA read from.
// node test/review/build.mjs && node --test test/review/a11y-extra.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { REFUSED_LINE } from '../../src/authz.js';

const url = q => new URL('harness/index.html?' + new URLSearchParams(q), import.meta.url).href;
const out = process.env.SR_OUT; // optional: where to write the accessibility tree for STATUS
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(() => browser?.close());

// 200% zoom = the same panel laid out in half the CSS pixels at twice the pixel density.
for (const [panel, css] of [[1280, 640], [720, 360], [560, 280]]) {
  test(`200% zoom, panel ${panel}px (${css} CSS px): keyboard decisions, nothing cut off, axe clean`, async () => {
    const ctx = await browser.newContext({ viewport: { width: css, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(url({ n: 14 }));
    await page.getByRole('option').first().waitFor();
    for (let i = 0; i < 3; i++) {
      await page.getByRole('option').nth(i).focus();
      await page.keyboard.press('Enter');
      await page.getByLabel(i === 1 ? 'Not responsive' : 'Responsive', { exact: true }).check();
      await page.getByLabel('Reason').fill('Zoom reason ' + i);
      await page.getByRole('button', { name: 'Save decision' }).press('Enter');
      if (i !== 1) await page.getByRole('button', { name: 'Release', exact: true }).press('Enter');
      await page.waitForFunction(n => document.querySelectorAll('.records .state').length && [...document.querySelectorAll('.records .state')].filter(s => !/Needs/.test(s.innerText)).length === n, i + 1);
    }
    await page.getByRole('option').nth(3).focus();
    await page.keyboard.press('Enter');
    await page.getByLabel('Responsive', { exact: true }).check();
    await page.getByLabel('Reason').fill('Open the withhold controls at zoom');
    await page.getByRole('button', { name: 'Save decision' }).press('Enter');
    await page.getByRole('button', { name: 'Withhold or redact...' }).press('Enter');
    const m = await page.evaluate(() => ({
      hScroll: document.documentElement.scrollWidth > innerWidth,
      cut: [...document.querySelectorAll('button, a, select, textarea, input, li, .next, label')]
        .filter(e => e.offsetParent && (e.getBoundingClientRect().right > innerWidth + 0.5 || (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1)))
        .map(e => e.innerText || e.id || e.tagName),
      smallest: Math.min(...[...document.querySelectorAll('body *')].filter(e => e.offsetParent && e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => parseFloat(getComputedStyle(e).fontSize))),
    }));
    assert.equal(m.hScroll, false, 'no sideways scroll');
    assert.deepEqual(m.cut, [], 'nothing cut off');
    assert.ok(m.smallest >= 14, 'text at least 14 CSS px, got ' + m.smallest);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(axe.violations.map(v => v.id), []);
    await ctx.close();
  });
}

test('screen reader: names, roles, states and the live lines a clerk hears', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  await page.goto(url({ n: 14 }));
  await page.getByRole('option').first().waitFor();
  const status = page.locator('[role="status"]');
  // The list: a named listbox of named options, one selected.
  await assert.doesNotReject(page.getByRole('listbox', { name: 'Records' }).waitFor());
  assert.equal(await page.getByRole('option', { selected: true }).count(), 1);
  assert.equal(await page.getByRole('option', { name: /Signal timing record 1 Needs a decision/ }).count(), 1);
  // What Tab reaches from the first record, in order, by accessible name.
  await page.getByRole('option').first().focus();
  const heard = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    heard.push(await page.evaluate(() => { const a = document.activeElement; return (a.labels?.[0]?.innerText || a.getAttribute('aria-label') || a.innerText || '').trim() + ' (' + (a.type || a.getAttribute('role') || a.tagName.toLowerCase()) + ')'; }));
  }
  assert.deepEqual(heard, ['Responsive (radio)', 'Reason (textarea)', 'Save decision (button)']);
  // Relevance saved as responsive: the live line says what's next, even though the count didn't move.
  await page.getByLabel('Responsive', { exact: true }).check();
  await page.getByLabel('Reason').fill('Named in the request.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  await assert.doesNotReject(status.filter({ hasText: 'Marked responsive. Release or withhold next. 14 remaining.' }).waitFor());
  // The withhold controls: a button that says whether it's expanded, then labelled fields.
  const toggle = page.getByRole('button', { name: 'Withhold or redact...' });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  for (const name of ['Exemption', 'How the exemption applies (sent to the requester)', 'Phrases to redact, one per line (only for Release with redactions)']) {
    assert.equal(await page.getByLabel(name, { exact: true }).count(), 1, name);
  }
  assert.equal(await page.getByRole('group', { name: 'Release or withhold' }).count(), 1);
  const tree = await page.locator('main').ariaSnapshot();
  await toggle.press('Escape');
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await assert.doesNotReject(status.filter({ hasText: 'Decision saved. 13 remaining.' }).waitFor());
  // A refusal is an alert, read out at once, with the server's words.
  await page.evaluate(() => { window.__stub.mode = 'refuse'; });
  await page.getByLabel('Not responsive').check();
  await page.getByLabel('Reason').fill('Unrelated.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  assert.equal(await page.getByRole('alert').innerText(), REFUSED_LINE);
  if (out) { mkdirSync(out, { recursive: true }); writeFileSync(out + '/aria-tree-withhold-open.yml', tree); }
  await page.close();
});
