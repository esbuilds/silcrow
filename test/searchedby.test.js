// Who ran each search (Weisberg's "by whom"): both clerk search paths store the account on the run, and the send names
// them in the search declaration. Read from the source, as test/wiring.test.js does, since the resolvers need Forge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');

test('the graph search and the keyword search store who ran them, and the declaration is given their names', () => {
  assert.match(index, /mergeRun\(ledger, \{ \.\.\.r\.run, \.\.\.ranBy\(context\) \}/);
  assert.match(index, /keywordRun: \{ cql, at: [^\n]*\.\.\.ranBy\(context\) \}/);
  assert.match(index, /searcherNames\(ledger, \[attestation\?\.accountId\]\)/);
  assert.match(index, /declarationFacts\(ledger, \{[^\n]*exemptions: exemptionsFor\(j\), people,/);
});
