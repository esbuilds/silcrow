import { test } from 'node:test';
import assert from 'node:assert/strict';
import { declarationTitle } from '../src/ledger/declaration.js';
import { isLogPageTitle, logPageIssueKey, logPageTitle } from '../src/ledger/copy.js';
import { logPageIdsIn } from '../src/retrieval/candidates.js';
import { renderLetter } from '../src/ledger/letter.js';
import { newLedger } from '../src/ledger/state.js';

test('a search declaration page is the app\'s own output: the keyword filter and the graph filter both drop it', async () => {
  const t = declarationTitle('CLSD-1', '2026-11-14T15:02:03.000Z');
  assert.ok(isLogPageTitle(t));
  assert.equal(logPageIssueKey(t), 'CLSD-1');
  assert.equal(logPageIssueKey(logPageTitle('CLSD-1', '2026-11-14T15:02:03.000Z')), 'CLSD-1');
  assert.equal(logPageIssueKey('Search declaration of my own'), null);
  const page = (id, title) => ({ pageAri: `ari:cloud:confluence:c:page/${id}`, title });
  const ledger = { responded: { logPageId: '10', declaration: { pageId: '11' } } };
  const ids = await logPageIdsIn([page('10', logPageTitle('CLSD-1', '2026-11-14T15:02:03Z')), page('11', t), page('12', t)], () => ledger);
  assert.deepEqual([...ids].sort(), ['10', '11']); // 12 only looks like one, so it stays a record
});

test('the letter links the declaration above its search record line, and leaves the line out without one', () => {
  const l = newLedger({ requestKey: 'CLSD-1', received: '2026-11-10', scope: { custodians: [], from: '2026-09-01', to: '2026-11-10', keywordPhrase: 'x' } });
  const lines = renderLetter(l, { agency: 'A', today: '2026-11-14', declarationUrl: 'https://x/wiki/d' }).split('\n');
  assert.equal(lines.at(-2), 'How the agency searched (search declaration): https://x/wiki/d');
  assert.match(lines.at(-1), /^Search record [0-9a-f]{64}$/);
  assert.ok(!renderLetter(l, { agency: 'A', today: '2026-11-14' }).includes('search declaration'));
});

import { readFileSync } from 'node:fs';
import { ATTESTATION_STATEMENT } from '../src/ledger/declaration.js';
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('one gate: the panel footer, the send, the issue property and Jira\'s resolve validator all hold for open leads', () => {
  const index = src('src/index.js');
  assert.equal((index.match(/canRespond\(/g) || []).length, 1); // only inside gateOf
  assert.match(index, /async function gateOf\(issueKey, ledger, toSend = true\) \{\n  const cap = [^\n]+\n  const check = canRespond\(ledger\), more = \[\.\.\.leadReasons\(ledger, await blindFor\(issueKey, ledger\)\), \.\.\.\(cap \? \[cap\] : \[\]\)\];/);
  assert.match(index, /export async function validator[\s\S]*?const check = ledger && await gateOf\(key, ledger, false\);/);
  assert.match(index, /resolver\.define\('respond'[\s\S]*?const check = await gateOf\(issueKey, ledger\);/);
  assert.ok(index.includes('const [check, blind, refusal] = await Promise.all([gateOf(issueKey, ledger), blindFor(issueKey, ledger), ') && index.includes('const leads = leadsOf(ledger, blind);'), 'the view reads the one gate and its leads');
  // No agent action disposes of a lead.
  assert.doesNotMatch(src('src/rovo.js') + src('src/agents/automation.js'), /disposeLead|setDisposition|markOpenLeads/);
});

test('the send needs the clerk\'s confirmation, and the panel shows the exact statement the declaration prints', () => {
  const index = src('src/index.js'), panel = src('src/frontend/panel.jsx');
  assert.match(index, /if \(payload\?\.attest\?\.confirmed !== true\) return/);
  const shown = panel.match(/const ATTEST_TEXT = '((?:[^'\\]|\\.)*)';/)[1].replace(/\\'/g, "'");
  assert.equal(shown, ATTESTATION_STATEMENT);
  assert.match(panel, /isDisabled=\{!v\.check\.ok \|\| !!busy \|\| !attest\.confirmed\}/);
});
