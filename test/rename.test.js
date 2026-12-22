// Guards for the rename from Responsive to Silcrow (Dec 10). The product name changes where people
// read it; identifiers, the legal term "responsive", verbatim quotes, scopes and pages already written stay as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { newLedger, mergeRun, setRelevance, setDisclosure, ledgerHash } from '../src/ledger/state.js';
import { checkRecord, sha256 } from '../src/ledger/verify.js';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const manifest = read('manifest.yml');

// The permissions block, from "permissions:" to the next top-level key or the end of the file.
const permissionsBlock = m => { const s = m.slice(m.indexOf('\npermissions:') + 1); const next = s.slice(1).search(/\n[a-z]/); return next < 0 ? s : s.slice(0, next + 2); };

test('the permissions block is byte-identical to main e656582 (the rename adds no scope, egress or module)', () => {
  // `awk '/^permissions:/{f=1} f&&/^[a-z]/&&!/^permissions:/{exit} f' manifest.yml | shasum -a 256` on main e656582.
  assert.equal(createHash('sha256').update(permissionsBlock(manifest)).digest('hex'), 'dbbd4ab23c6a6654f2fc62b20bc76b2c9e736fc601aa94acc743a6456101cfae');
});

// Where "Responsive" may still appear with a capital R in code and the manifest: the legal decision label, the
// drafting prompt's first question, and identifiers. Anything else capitalized is the old product name.
const LEGAL = [
  /'Responsive' : 'Not responsive'/,            // the decision on the log page, the agent's view and the panel
  />Responsive<\/Button>/,                       // the decision button
  /'1\. Responsive: does the record fall within/, // the drafting prompt, frozen with the drafts eval
  /Draft: Responsive/,
];
const isCode = f => /\.(js|jsx|mjs)$/.test(f);
const walk = dir => readdirSync(new URL(dir, root)).flatMap(n => {
  const p = `${dir}${n}`;
  return statSync(new URL(p, root)).isDirectory() ? walk(`${p}/`) : [p];
});

test('no user-facing string in src/ or the manifest uses Responsive as the product name', () => {
  const hits = [];
  for (const f of [...walk('src/').filter(isCode), 'manifest.yml']) {
    read(f).split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|#)/.test(line)) return; // comments are for us, not for the clerk
      for (const m of line.matchAll(/(?<![A-Za-z0-9_])Responsive(?![A-Za-z0-9_])/g)) {
        const around = line.slice(Math.max(0, m.index - 40), m.index + 60);
        if (!LEGAL.some(r => r.test(around))) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
      }
    });
  }
  assert.deepEqual(hits, []);
});

test('every skill name meets the Rovo skill rules and names the job, not the product', () => {
  const dirs = readdirSync(new URL('skills/', root));
  assert.ok(dirs.length > 0);
  for (const d of dirs) {
    assert.match(d, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${d}: lowercase letters, digits and single hyphens`);
    assert.ok(d.length >= 1 && d.length <= 55, `${d}: 1 to 55 characters`);
    assert.doesNotMatch(d, /responsive|silcrow/, `${d}: describe the job, so a rename never touches it`);
    const skill = read(`skills/${d}/SKILL.md`);
    assert.equal((skill.match(/^name:\s*(.+)$/m) || [])[1]?.trim(), d, `${d}: frontmatter name matches the folder`);
    for (const f of walk(`skills/${d}/`)) {
      assert.equal(statSync(new URL(f, root)).mode & 0o111, 0, `${f}: no executable files`);
      assert.doesNotMatch(f, /\.(sh|js|mjs|py|rb|exe)$/, `${f}: no scripts`);
    }
  }
});

test('app.rovo stays within the manifest limits: tag 8, description 100, keywords 50 combined', () => {
  const rovo = manifest.slice(manifest.indexOf('\n  rovo:\n'));
  const tag = rovo.match(/\n    tag: (.+)/)[1].trim();
  const description = rovo.match(/\n    description: (.+)/)[1].trim();
  const keywords = [...rovo.slice(rovo.indexOf('keywords:')).matchAll(/\n      - (.+)/g)].map(m => m[1].trim());
  assert.ok(tag.length <= 8, `tag "${tag}" is ${tag.length}`);
  assert.ok(description.length <= 100, `description is ${description.length}`);
  assert.ok(keywords.join('').length <= 50, `keywords are ${keywords.join('').length} combined`);
});

test('a log page written before the rename, naming Responsive, still passes Check the record', () => {
  const ari = id => `ari:cloud:confluence:c:page/${id}`;
  let l = newLedger({ requestKey: 'REC-4', received: '2026-12-01', scope: { custodians: [{ name: 'Cassi Owens', accountId: 'u4' }], from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing' } });
  l = mergeRun(l, { at: '2026-12-01T15:00:00.000Z', ms: 900, queries: [], coverage: { workItems: 3, unreadable: [], unresolvedLinks: 0, outOfWindow: 0, notSearched: [] } },
    [{ pageAri: ari('1'), pageId: '1', title: 'Corridor retiming field notes', webUrl: 'https://x/wiki/pages/1', lastUpdatedAt: '2026-11-13T22:38:20Z', paths: [] }]);
  l = setDisclosure(setRelevance(l, ari('1'), true, 'Field notes on the corridor'), ari('1'), true);
  // The page body as the old template wrote it: it stays as written, and the check compares it byte for byte.
  const old = `<h1>Production log, REC-4</h1><p>Written by Responsive. Search record ${ledgerHash(l)}.</p>`;
  const ledger = { ...l, collectionTasks: [], responded: { at: '2026-12-02T15:00:00Z', logPageId: '900', logPageVersion: 1, logPageSha256: sha256(old), ledgerHash: ledgerHash(l), files: [] } };
  const r = checkRecord(ledger, { page: { body: old, version: 1, editor: null }, attachments: [] });
  assert.equal(r.lines[1].ok, true, JSON.stringify(r.lines));
});
