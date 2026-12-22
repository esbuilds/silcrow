import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { draftForRule, draftForRuleWith, ruleResult } from '../src/agents/automation.js';

test('an Automation rule gets the drafting report, or an error its audit log can show', async () => {
  const ok = 'Drafted 3 of 5 records. The clerk reviews them in the Silcrow panel; nothing is decided until the clerk agrees. Run this again to draft the rest.';
  assert.deepEqual(ruleResult(ok), { message: ok });
  assert.deepEqual(ruleResult('No search has run on this request yet. The clerk starts it in the Silcrow panel.').errors.length, 1);
  let asked;
  assert.deepEqual(await draftForRuleWith({ requestKey: ' REC-2 ' }, p => { asked = p; return ok; }), { message: ok });
  assert.deepEqual(asked, { requestKey: 'REC-2' });
  assert.match((await draftForRule({})).errors[0].message, /issue\.key/);
  assert.match((await draftForRuleWith({ requestKey: 'REC-2' }, () => { throw new Error('LLM busy'); })).errors[0].message, /LLM busy/);
});

test('the Rovo skill follows the Forge rules: name matches its folder, its tools are all reads, and it never decides', () => {
  const md = readFileSync(new URL('../skills/search-adequacy-review/SKILL.md', import.meta.url), 'utf8');
  const fm = Object.fromEntries(md.split('---')[1].trim().split('\n').map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  assert.equal(fm.name, 'search-adequacy-review');
  assert.match(fm.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(fm.name.length <= 55 && fm.description.length >= 50 && fm.description.length <= 1024);
  assert.deepEqual(fm['allowed-tools'].split(' '), ['get-request', 'get-search-evidence', 'get-decision-coverage', 'list-unresolved-leads', 'get-request-clock', 'explain-record', 'list-open-requests', 'verify-search-record']);
  assert.ok(md.split('\n').length < 500);
  assert.match(md, /Never decides, approves, resolves or sends\./);
  assert.match(md, /Never report it as empty/);
  assert.doesNotMatch(md, /—/);
});
