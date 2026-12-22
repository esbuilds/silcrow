import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rerunIntro, logPageTitle, isLogPageTitle, logPageIssueKey, localDay } from '../src/ledger/copy.js';
import { declarationTitle } from '../src/ledger/declaration.js';

// JUDGE-RUN-1217 on a test site: at 8:29 PM eastern on Dec 17 the rerun line and the declaration title said 2026-12-18 (UTC).
test('shown dates and page titles are in the site time zone, and old UTC titles still parse', () => {
  assert.ok(rerunIntro('2026-12-18T01:37:54Z', '2026-12-18T01:30:46Z').startsWith('Rerun 2026-12-17. '));
  assert.match(rerunIntro('2026-12-18T01:37:54Z', '2026-12-18T01:30:46Z'), /ran 2026-12-17\./);
  const t = declarationTitle('REC-21', '2026-12-18T01:29:00.000Z');
  assert.equal(t, 'Search declaration REC-21, 2026-12-17 20:29:00');
  assert.equal(logPageTitle('REC-21', '2026-12-18T01:29:00.000Z'), 'Search record REC-21, 2026-12-17 20:29:00');
  for (const old of [t, 'Search declaration REC-21, 2026-12-18 01:29:00', 'Search record REC-6, 2026-11-27 14:46:52'])
    assert.ok(isLogPageTitle(old) && logPageIssueKey(old).startsWith('REC-'), old);
  assert.equal(localDay('2026-12-17'), '2026-12-17', 'a bare day is not shifted');
  assert.equal(localDay(''), '');
  const decl = readFileSync(new URL('../src/ledger/declaration.js', import.meta.url), 'utf8');
  assert.match(decl, /const day = at => localDay\(/);
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(panel, /Internal note posted \$\{[^}]*slice\(0, 10\)/);
});
