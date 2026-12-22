// The Frame sized the way host.patch sizes it (width 100% of the panel, height from silcrow-review:height), at panel
// widths 280/360/600/1024: the review lays out at the panel's width, nothing is cut off or scrolls sideways, and the
// height follows the content both ways. Live REC-70 on 15.69.0 laid out at 1080 inside 540 before this.
// node test/review/build.mjs && node --test test/review/width.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = q => new URL('harness/host.html?' + new URLSearchParams(q), import.meta.url).href;
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(() => browser?.close());

for (const panel of [280, 360, 600, 1024]) {
  test(`panel ${panel}px: laid out at the panel's width, nothing cut off, height follows content`, async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url({ panel, n: 19, state: 'proposed-draft' }));
    const frame = page.frameLocator('#frame');
    await frame.getByRole('listbox').waitFor();
    const f = page.frames().find(x => x !== page.mainFrame());
    const inner = await f.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    assert.equal(inner.client, panel - 2, 'Frame document width = panel width (minus the 1px test border)');
    assert.equal(inner.scroll, inner.client, 'no sideways overflow');
    const cut = await f.evaluate(() => [...document.querySelectorAll('li, button, a, .next, select, textarea')]
      .filter(e => e.offsetParent && e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5)
      .map(e => e.innerText || e.tagName));
    assert.deepEqual(cut, [], 'nothing past the right edge');
    // Height: the Frame settles at its content's height, so nothing is hidden below.
    const settle = async () => {
      let last;
      for (let i = 0; i < 30; i++) {
        last = {
          frame: await page.evaluate(() => Math.round(document.getElementById('frame').getBoundingClientRect().height)),
          content: await f.evaluate(() => Math.ceil(document.getElementById('root').getBoundingClientRect().height)),
        };
        if (Math.abs(last.frame - last.content) <= 1) return last;
        await page.waitForTimeout(100);
      }
      assert.fail('Frame height never matched its content: ' + JSON.stringify(last));
    };
    const before = await settle();
    if (panel - 2 < 600) await frame.getByRole('option').first().click(); // one pane at a time: show the decision
    await frame.getByRole('button', { name: 'Withhold or redact...' }).click();
    const open = await settle();
    await frame.getByRole('button', { name: 'Withhold or redact...' }).press('Escape');
    const closed = await settle();
    if (panel < 900) assert.ok(open.frame > closed.frame, `grows with the withhold controls and shrinks back: ${open.frame} then ${closed.frame}`);
    else assert.equal(open.frame, before.frame, 'side by side, the 19-record list sets the height');
    await page.close();
  });
}
