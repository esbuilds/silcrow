// The few lines that put "Compare searches" in the panel, read from the source because neither file loads outside Forge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the server builds the comparison, the panel only shows it, and the old counts strip is gone', () => {
  const read = p => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
  const index = read('index.js'), panel = read('frontend/panel.jsx');
  assert.match(index, /compare: compareSearches\(ledger, \{ keyed: sampleKey\?\.keyed, index \}\)/);
  assert.match(index, /r\.run\.found = r\.candidates\.map\(c => c\.pageAri\);/);
  assert.ok(index.indexOf('r.candidates = own.kept;') < index.indexOf('r.run.found ='), "after Silcrow's own pages are dropped");
  assert.match(index, /keywordRun: \{ cql, [^\n]*_links\?\.next && \{ more: true \}/);
  assert.match(panel, /<CompareSearches c=\{v\.compare\} \/>/);
  assert.ok(!/SplitView|compareSearches/.test(panel));
});
