// Keyboard-only review of 14 and 47 records against the stub bridge (cookbook 7A keyboard contract).
// node test/review/build.mjs && node --test test/review/keyboard.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = q => new URL('harness/index.html?' + new URLSearchParams(q), import.meta.url).href;
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(() => browser?.close());

const active = page => page.evaluate(() => {
  const a = document.activeElement;
  return { tag: a?.tagName, role: a?.getAttribute('role'), id: a?.id, text: (a?.innerText || a?.value || '').slice(0, 60), type: a?.type };
});

// Tab until a control matching want() has focus; returns how many Tabs it took. Fails past max.
async function tabTo(page, want, max) {
  for (let n = 1; n <= max; n++) {
    await page.keyboard.press('Tab');
    if (want(await active(page))) return n;
  }
  assert.fail('not reached in ' + max + ' Tabs: ' + JSON.stringify(await active(page)));
}

for (const [n, width] of [[14, 1024], [47, 1440], [14, 360]]) {
  test(`${n} records at ${width}px, keyboard only, no lost decisions, no focus reset`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 700 } });
    await page.goto(url({ n }));
    await page.getByRole('option').first().waitFor();
    // From the top of the page into the list.
    await tabTo(page, a => a.role === 'option', 6);
    let maxTabs = 0, withheld = 0, released = 0;
    for (let i = 1; i <= n; i++) {
      const at = await active(page);
      assert.equal(at.role, 'option', 'record ' + i + ' starts on its title, got ' + JSON.stringify(at));
      await page.keyboard.press('Enter');
      if (width < 600) await page.waitForFunction(() => document.activeElement?.id === 'decision-h', null, { timeout: 2000 });
      const responsive = i % 3 !== 0;
      // Radio group: Tab lands on it; Space picks Responsive, ArrowDown picks Not responsive.
      maxTabs = Math.max(maxTabs, await tabTo(page, a => a.type === 'radio', 3));
      await page.keyboard.press(responsive ? 'Space' : 'ArrowDown');
      await tabTo(page, a => a.tag === 'TEXTAREA', 1);
      await page.keyboard.type('Keyboard reason ' + i);
      await tabTo(page, a => a.text === 'Save decision', 1);
      const y = await page.evaluate(() => scrollY);
      await page.keyboard.press('Enter');
      if (responsive) {
        await page.waitForFunction(() => document.activeElement?.innerText === 'Release', null, { timeout: 3000 });
        if (i % 5 === 0) {
          // Withhold: open the closed controls, pick an exemption, explain, Withhold. Escape is tried first.
          await tabTo(page, a => a.text.startsWith('Withhold or redact'), 1);
          await page.keyboard.press('Enter');
          await tabTo(page, a => a.tag === 'SELECT', 1);
          await page.keyboard.press('Escape');
          assert.match((await active(page)).text, /^Withhold or redact/, 'Escape closes and returns focus to the toggle');
          await page.keyboard.press('Enter');
          await tabTo(page, a => a.tag === 'SELECT', 1);
          await page.keyboard.type('K'); // type-ahead on a closed native select (ArrowDown opens the menu on macOS)
          assert.notEqual(await page.evaluate(() => document.activeElement.value), '', 'exemption picked by keyboard');
          await tabTo(page, a => a.tag === 'TEXTAREA', 1);
          await page.keyboard.type('Fictional personal details of a resident.');
          await tabTo(page, a => a.text === 'Withhold', 2);
          await page.keyboard.press('Enter');
          withheld++;
        } else { await page.keyboard.press('Enter'); released++; }
      }
      if (i < n) {
        await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option', null, { timeout: 3000 });
        const y2 = await page.evaluate(() => scrollY);
        assert.ok(!(y > 200 && y2 === 0), `scroll reset after record ${i}: ${y} -> ${y2}`);
      }
    }
    // Last decision: focus on the header's next step, never a Send, never body.
    await page.waitForFunction(() => document.activeElement?.classList.contains('next'), null, { timeout: 3000 });
    await page.getByText('Decision saved. 0 remaining.').waitFor();
    const states = await page.locator('.records .state').allInnerTexts();
    assert.equal(states.filter(s => /Needs/.test(s)).length, 0, 'every record decided');
    assert.equal(states.filter(s => s === 'Withhold').length, withheld);
    assert.equal(states.filter(s => s === 'Release').length, released);
    assert.ok(maxTabs <= 3, 'decision controls within 3 Tabs, took ' + maxTabs);
    const calls = await page.evaluate(() => window.__stub.calls.filter(c => c[0] === 'decide').length);
    assert.equal(calls, n + released + withheld, 'one call per decision, no repeats');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal scroll');
    await page.close();
  });
}
