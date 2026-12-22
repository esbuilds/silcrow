import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requesterView } from '../src/ledger/requester.js';
import { createdLine } from '../src/ledger/copy.js';
import { jurisdiction } from '../src/clock/engine.js';

// JUDGE-RUN-1217 on a test site: REC-21 filed through the portal at 8:27 PM ET on Dec 17, before the clerk logged anything.
const REC21 = { ok: true, json: { issueKey: 'REC-21', createdDate: { epochMillis: Date.parse('2026-12-18T01:27:00Z') } } };

test('before the clerk logs a request, the portal shows its due date and the after-hours date; the panel shows when the ticket was created', () => {
  const v = requesterView(REC21, null);
  assert.equal(v.status.state, 'not-started');
  assert.deepEqual([v.received, v.due, v.dueIfAfterHours], ['2026-12-17', '2026-12-28', '2026-12-29']);
  assert.equal(requesterView(REC21, null, true, null, jurisdiction('ny')).jurisdiction, 'ny', 'the setup page jurisdiction counts');
  const jsx = readFileSync(new URL('../src/frontend/requester.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /v\.dueIfAfterHours && <Text>/);
  assert.equal(createdLine('2026-12-18T01:27:00Z'), "This ticket was created Dec 17, 8:27 PM EST. If that was after the agency's business hours, tick Arrived after business hours.");
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /!v\.ledger && v\.createdAt && <Text>\{createdLine\(v\.createdAt\)\}<\/Text>/);
  assert.doesNotMatch(panel, /useState\(!!v\.ledger\?\.receivedAfterHours \|\|/, 'never ticked for the clerk');
});
