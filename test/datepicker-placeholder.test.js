import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Atlaskit's DatePicker shows an example date (2/18/1993) as its placeholder, which reads as a prefilled date on an
// empty field (the clock box's "Add a day the count should skip", Dec 16). Every picker names its own placeholder.
test('every DatePicker in the frontend has its own placeholder, so an empty field never shows a date', () => {
  const dir = new URL('../src/frontend/', import.meta.url);
  let n = 0;
  for (const f of readdirSync(dir).filter(f => f.endsWith('.jsx'))) {
    for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/<DatePicker\b[^>]*>/g)) {
      n++;
      assert.match(m[0], /placeholder="[^"\d]*"/, `${f}: ${m[0]}`);
    }
  }
  assert.ok(n >= 7, 'the pickers were found');
});
