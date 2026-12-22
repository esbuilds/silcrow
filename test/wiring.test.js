// Wiring: a renamed resolver or handler shows only as a blank panel on a live site, so check every
// link from the manifest to the code, and from each frontend to the function its module points at.
// Kept simple: the manifest is read with regexes (no YAML dependency); fine while it stays this flat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const manifest = read('manifest.yml');
const [modulesPart, rest] = manifest.split(/^  function:$/m);
const byKey = (text, field) => Object.fromEntries([...text.matchAll(new RegExp(`- key: (\\S+)\\n\\s+${field}: (\\S+)`, 'g'))].map(m => [m[1], m[2]]));
const functions = byKey(rest, 'handler');
const resources = byKey(rest.split(/^resources:$/m)[1], 'path');

// Every name a frontend file asks its resolver for, through invoke, call or run.
const asked = src => [...new Set([
  ...[...src.matchAll(/\b(?:invoke|call)\('([^']+)'/g)].map(m => m[1]),
  ...[...src.matchAll(/\brun\('(?:[^'\\]|\\.)*',\s*'([^']+)'/g)].map(m => m[1]),
])];

test('every function handler and resource path in the manifest exists', () => {
  assert.ok(Object.keys(functions).length >= 6 && Object.keys(resources).length >= 4, 'the manifest was parsed');
  for (const [key, handler] of Object.entries(functions)) {
    const [file, name] = handler.split('.');
    assert.match(read(`src/${file}.js`), new RegExp(`export (const|async function|function) ${name}\\b`), `function ${key}: src/${file}.js exports ${name}`);
  }
  for (const [key, path] of Object.entries(resources)) assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `resource ${key}: ${path}`);
  for (const f of modulesPart.matchAll(/function: (\S+)/g)) assert.ok(functions[f[1]], `module function ${f[1]} is defined`);
  for (const r of modulesPart.matchAll(/resource: (\S+)/g)) assert.ok(resources[r[1]], `module resource ${r[1]} is defined`);
});

test('every resolver a frontend calls is defined in the function its module points at', () => {
  const pairs = [...modulesPart.matchAll(/resource: (\S+)\n\s+resolver:\n\s+function: (\S+)/g)];
  assert.equal(pairs.length, 7, 'panel, requester, intake, public log, docket, setup and get started');
  for (const [, resource, fn] of pairs) {
    const ui = read(resources[resource]);
    const backend = read(`src/${functions[fn].split('.')[0]}.js`);
    const names = asked(ui);
    assert.ok(names.length > 0, `${resource} calls something`);
    for (const name of names) assert.ok(backend.includes(`resolver.define('${name}'`), `${resource} calls '${name}', which ${functions[fn]} does not define`);
  }
});

test('the portal panel reaches only the requester function, never the clerk resolver', () => {
  assert.deepEqual(asked(read('src/frontend/requester.jsx')), ['requesterView']);
  assert.ok(!read('src/requester.js').includes("resolver.define('respond'"));
});

test('the public log page reaches only its own three-definition function: publicLog, checkFile and dueDay', () => {
  assert.deepEqual(asked(read('src/frontend/publiclog.jsx')).sort(), ['checkFile', 'dueDay', 'publicLog']);
  assert.deepEqual([...read('src/publiclog.js').matchAll(/resolver\.define\('([^']+)'/g)].map(m => m[1]), ['publicLog', 'checkFile', 'dueDay']);
  assert.match(modulesPart, /resource: publiclog\n\s+resolver:\n\s+function: public-resolver\n/);
});


test('rovo:mcp exposes only declared actions, and app.rovo stays within its documented limits', () => {
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  const tools = m.match(/rovo:mcp:[\s\S]*?tools:\n((?:\s+- .+\n)+)/)[1].match(/- (\S+)/g).map(t => t.slice(2));
  const actions = [...m.matchAll(/^    - key: (\S+)\n\s+name: .+\n\s+function:/gm)].map(x => x[1]);
  for (const t of tools) assert.ok(actions.includes(t), `${t} is a declared action`);
  const rovo = m.match(/^  rovo:\n    tag: (\S+)\n    description: (.+)\n    keywords:\n((?:      - .+\n)+)/m);
  assert.ok(rovo[1].length <= 8 && rovo[2].length <= 100);
  assert.ok(rovo[3].match(/- (\S+)/g).map(k => k.slice(2)).join('').length <= 50);
});

test('the intake panel reaches only its own one-definition function, which returns dates and no request data', () => {
  assert.deepEqual(asked(read('src/frontend/intake.jsx')), ['intakeClock']);
  const src = read('src/intake.js');
  assert.equal(src.match(/resolver\.define\(/g).length, 1);
  assert.ok(!/asUser|payload|\/request\b|ledger:/.test(src), 'intake.js reads no request, ledger or input');
  assert.match(modulesPart, /resource: intake\n\s+resolver:\n\s+function: intake-resolver\n/);
});

// KVS reads are billed by size and the ledger is the large value (Dec 7 storage audit). These
// reads were dropped; the checks are on the source because neither file loads outside Forge.
test('the draft resolver and the log page banner read the ledger once, and the panel does not ask pageVersions on a sent request', () => {
  const index = read('src/index.js'), panel = read('src/frontend/panel.jsx');
  const draft = index.slice(index.indexOf("resolver.define('draft',"), index.indexOf("resolver.define('acceptDraft',"));
  assert.equal(draft.match(/kv\.get\(ledgerKey\(/g).length, 1);
  assert.ok(draft.indexOf('draftStep(') < draft.indexOf('kv.get(ledgerKey('), 'read after drafting, for decisions made meanwhile');
  assert.match(draft, /if \(!ledger\) return \{ error: 'Start the search first\.' \}/);
  const accept = index.slice(index.indexOf("resolver.define('acceptDraft',"), index.indexOf("resolver.define('suggestRedactions',"));
  assert.ok(!accept.includes('kv.get(draftsKey('), 'acceptDraft uses the drafts recheckForAccept read');
  assert.match(index, /\.\.\.\(await verifyFor\(issueKey, ledger\)\)/, 'the banner hands its ledger to the check');
  assert.match(panel, /if \(recordSet && !v\.ledger\.responded && !v\.ledger\.sending\) invoke\('pageVersions'\)/);
});
