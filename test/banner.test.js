import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logPageIssueKey, logPageTitle } from '../src/ledger/copy.js';

test('the banner finds the request only on a log page title', () => {
  assert.equal(logPageIssueKey(logPageTitle('REC-6', '2026-11-27T14:46:52.000Z')), 'REC-6');
  assert.equal(logPageIssueKey('Search record PWIT2-12, 2026-11-27 14:46:52'), 'PWIT2-12');
  assert.equal(logPageIssueKey('Main Street signal timing plan'), null);
  assert.equal(logPageIssueKey('Search record REC-6, copied'), null);
  assert.equal(logPageIssueKey(undefined), null);
});
