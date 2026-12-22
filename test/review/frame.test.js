// Browser checks of the split review against the stub bridge. Not in npm test (top-level only, and CI has no browser).
// node test/review/build.mjs && node --test test/review/frame.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { REFUSED_LINE } from '../../src/authz.js';

const url = q => new URL('harness/index.html?' + new URLSearchParams(q), import.meta.url).href;
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(() => browser?.close());

test('an account without Resolve issues: the refusal shows inline, takes focus, keeps the reason, changes nothing', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  await page.goto(url({ n: 14 }));
  await page.getByRole('option').first().waitFor();
  const before = await page.locator('.records').innerText();
  await page.evaluate(() => { window.__stub.mode = 'refuse'; });
  await page.getByLabel('Responsive', { exact: true }).check();
  await page.getByLabel('Reason').fill('The request names this study.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  const alert = page.getByRole('alert');
  await alert.waitFor();
  assert.equal(await alert.innerText(), REFUSED_LINE);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'alert');
  assert.equal(await page.getByLabel('Reason').inputValue(), 'The request names this study.');
  assert.equal(await page.locator('.records').innerText(), before);
  assert.deepEqual(await page.evaluate(() => window.__stub.calls.filter(c => c[0] === 'decide').length), 1);
  await page.close();
});

test('an accepted decision: one save, status says how many remain, focus on the next undecided record', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  await page.goto(url({ n: 14 }));
  await page.getByRole('option').first().waitFor();
  await page.getByLabel('Not responsive').check();
  await page.getByLabel('Reason').fill('Unrelated staffing note.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  await page.getByText('Decision saved. 13 remaining.').waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'rec-1', null, { timeout: 2000 }).catch(() => {});
  assert.equal(await page.evaluate(() => document.activeElement?.id + '|' + document.activeElement?.tagName), 'rec-1|LI');
  await page.close();
});

test('a stale write: another clerk saved first, so nothing saves, the server data shows and the reason stays', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  await page.goto(url({ n: 14 }));
  await page.getByRole('option').first().waitFor();
  await page.evaluate(() => window.__stub.otherClerk(2));
  await page.getByLabel('Responsive', { exact: true }).check();
  await page.getByLabel('Reason').fill('The request names this study.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  const alert = page.getByRole('alert');
  await alert.waitFor();
  assert.match(await alert.innerText(), /changed since you opened it/);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'alert');
  assert.equal(await page.getByLabel('Reason').inputValue(), 'The request names this study.');
  assert.equal(await page.locator('#rec-1 .state').innerText(), 'Not responsive', "the other clerk's decision shows");
  assert.equal(await page.locator('#rec-0 .state').innerText(), 'Needs a decision', 'this decision did not save');
  // Decide again on the fresh data: it saves.
  await page.getByRole('button', { name: 'Save decision' }).click();
  await page.getByText(/Marked responsive\. Release or withhold next\./).waitFor();
  const sent = await page.evaluate(() => window.__stub.calls.filter(c => c[0] === 'decide').map(c => c[1].rev));
  assert.deepEqual(sent, [1, 2], 'the retry was the clerk clicking again with the fresh rev, not an automatic replay');
  await page.close();
});
