// Keyboard-only drive of the Silcrow decision flow. Only Tab, Shift+Tab, Enter, Space, arrows and typing; no clicks.
import { open, focused, SITE } from './lib.mjs';
import { writeFileSync, appendFileSync } from 'node:fs';
const LOG = '<profile-dir>/kb-log.jsonl';
export const log = o => appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), ...o }) + '\n');
// Tab (or Shift+Tab) until want(focused) or max presses. Every stop is logged. Returns the element or throws.
export async function tabTo(page, want, { max = 250, back = false, label = '' } = {}) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    const f = await focused(page);
    if (f && want(f)) { log({ step: label, presses: i + 1, at: f }); return f; }
  }
  log({ step: label, failed: true });
  throw new Error('not reached by keyboard: ' + label);
}
export { open, focused, SITE };
