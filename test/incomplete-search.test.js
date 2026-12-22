import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paginate, TRANSIENT_WAITS } from '../src/graph/client.js';
import { graphFailedCount, incompleteLine, withIncomplete } from '../src/ledger/copy.js';
import { ATTESTATION_STATEMENT, limitationLines } from '../src/ledger/declaration.js';

const RATE = { message: 'Permission checks are temporarily unavailable. Please retry after a short delay.', extensions: { code: 'PERMISSION_RATE_LIMITED', statusCode: 503, retryable: true } };
const ok = { data: { f: { edges: [{ node: { id: 1 } }], pageInfo: { hasNextPage: false } } } };

test('a rate-limited graph query (PERMISSION_RATE_LIMITED) waits 1 s, then 3 s, and rides out a short throttle', async () => {
  assert.deepEqual(TRANSIENT_WAITS, [1000, 3000]);
  let n = 0; const waited = [];
  const r = await paginate(async () => (++n < 3 ? { errors: [RATE] } : ok), 'q', 'query', {}, 'f', 40, async ms => { waited.push(ms); });
  assert.deepEqual([n, waited, r.rows.length, r.errors], [3, [1000, 3000], 1, []]);
  n = 0; waited.length = 0;
  const still = await paginate(async () => { n++; return { errors: [RATE] }; }, 'q', 'query', {}, 'f', 40, async ms => { waited.push(ms); });
  assert.deepEqual([n, waited, still.errors], [3, [1000, 3000], ['PERMISSION_RATE_LIMITED']], 'three tries, then it counts as failed');
});

test('an incomplete graph search is counted as the declaration counts it, said plainly, and named in the attestation', () => {
  const run = { queries: [{ opName: 'a', errors: ['PERMISSION_RATE_LIMITED'] }, { opName: 'b', errors: [] }, { opName: 'c', errors: ['x'] }], coverage: { partial: [{ query: 'd' }] } };
  assert.equal(graphFailedCount(run), 3);
  assert.equal(graphFailedCount({ queries: [{ errors: [] }], coverage: {} }), 0);
  assert.equal(graphFailedCount(undefined), 0, 'no graph run (keyword only) is not an incomplete graph search');
  assert.match(limitationLines({ runs: [run], records: {}, scope: { custodians: [], from: '2026-01-01', to: '2026-12-01' } })[0], /^3 graph queries failed or returned only part/, 'same count as the declaration');
  assert.equal(incompleteLine(1), 'This search is incomplete: 1 graph query failed. Press Search the graph again.');
  assert.equal(incompleteLine(3), 'This search is incomplete: 3 graph queries failed. Press Search the graph again.');
  assert.equal(withIncomplete(ATTESTATION_STATEMENT, 0), ATTESTATION_STATEMENT);
  assert.equal(withIncomplete(ATTESTATION_STATEMENT, 3), `${ATTESTATION_STATEMENT} I am sending it knowing the search is incomplete: 3 graph queries failed, as this declaration lists.`);
});

test('the panel: amber coverage box and gate line, attestation names it, a new count clears the tick; the send checks the count', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const decl = readFileSync(new URL('../src/ledger/declaration.js', import.meta.url), 'utf8');
  assert.match(panel, /appearance=\{v\.graphFailed \? 'warning' : coverageTone\(v\.coverage\)\} title="What this search covered">\n\s+\{v\.graphFailed > 0 && <Text><Strong>\{incompleteLine\(v\.graphFailed\)\}<\/Strong><\/Text>\}/);
  // The title is the first 'other' reason when one blocks (the send limit, the delay form), so the list leaves it out (QA-FRESH 10.48.0: it printed twice).
  assert.match(panel, /\{v\.check\.reasons\.filter\(r => r !== gateTitle\(v\.snapshot\?\.next, attest\.confirmed\)\)\.map\(r => <Text key=\{r\}>\{r\}<\/Text>\)\}\n\s+\{v\.graphFailed > 0 && <Text><Strong>\{incompleteLine\(v\.graphFailed\)\}/, 'the gate box before Send says it too');
  assert.ok(panel.includes('<Checkbox label={`Search declaration: "${withIncomplete(ATTEST_TEXT, failed)}"`}'));
  assert.ok(panel.includes("useEffect(() => { setAttest(a => (a.confirmed ? { ...a, confirmed: false } : a)); }, [failedNow]);"));
  assert.ok(panel.includes("call('respond', { attest: { ...attest, graphFailed: v.graphFailed || 0 } })"));
  assert.match(panel, /isDisabled=\{!v\.check\.ok \|\| !!busy \|\| !attest\.confirmed\}/, 'Send is not blocked by it');
  assert.ok(index.includes('graphFailed: graphFailedCount(ledger.runs?.at(-1)), check, leads, coverage,'));
  assert.match(index, /if \(Number\(payload\.attest\.graphFailed \|\| 0\) !== graphFailed\) return/);
  assert.ok(index.includes('statement: withIncomplete(ATTESTATION_STATEMENT, graphFailed) };'));
  assert.ok(index.includes('at: attestation.at, statement: attestation.statement } });'), 'the declaration prints the statement as ticked');
  assert.ok(decl.includes('statement: attestation.statement || ATTESTATION_STATEMENT }'), 'a declaration sent before this keeps its statement');
});
