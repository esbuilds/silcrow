import { chromium } from 'playwright';
export const SITE = 'https://one-atlas-zize.atlassian.net';
export async function open() {
  const ctx = await chromium.launchPersistentContext('<profile-dir>/profile', { headless: true, viewport: { width: 1440, height: 1000 }, args: ['--remote-debugging-port=9555'] });
  return { ctx, page: ctx.pages()[0] || await ctx.newPage() };
}
// The focused element across frames: the deepest frame whose document has focus.
export async function focused(page) {
  for (const f of page.frames().slice().reverse()) {
    const r = await f.evaluate(() => {
      if (!document.hasFocus()) return null;
      const a = document.activeElement;
      if (!a || a === document.body || a.tagName === 'IFRAME') return null;
      const name = (a.getAttribute('aria-label') || a.innerText || a.value || a.getAttribute('placeholder') || a.id || '').trim().replace(/\s+/g, ' ').slice(0, 70);
      const r = a.getBoundingClientRect();
      const inPanel = !!a.closest('[data-testid="issue-view-ecosystem.forge.issue-panel"]');
      const cs = getComputedStyle(a);
      const snap = () => { const out = []; let e = a; for (let k = 0; k < 4 && e; k++, e = e.parentElement) { const s = getComputedStyle(e); out.push([s.outlineStyle, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join('/')); } return out.join('|'); };
      const on = snap(); a.blur(); const off = snap(); a.focus({ preventScroll: true });
      const ring = on !== off;
      return { ring, id: a.id || '', ph: a.getAttribute('placeholder') || '', inPanel, tag: a.tagName.toLowerCase(), role: a.getAttribute('role') || '', name, disabled: a.disabled || a.getAttribute('aria-disabled') === 'true', visible: r.width > 0 && r.height > 0, outline: cs.outlineStyle !== 'none' || cs.boxShadow !== 'none' };
    }).catch(() => null);
    if (r) return { frame: f === page.mainFrame() ? 'main' : 'app', ...r };
  }
  return null;
}
