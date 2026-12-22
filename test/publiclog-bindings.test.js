import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

// publiclog.jsx can't render without Forge, so at least check that it parses and every identifier it uses is bound.
test('publiclog.jsx parses and has no unbound identifiers', () => {
  const ast = parse(readFileSync(new URL('../src/frontend/publiclog.jsx', import.meta.url), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  const unbound = new Set();
  traverse(ast, { ReferencedIdentifier(path) { if (!path.scope.hasBinding(path.node.name, true) && path.node.type === 'Identifier') unbound.add(path.node.name); } });
  const allowed = new Set(['Promise', 'Date', 'Math', 'Number', 'String', 'Object', 'Array', 'Set', 'Map', 'JSON', 'Uint8Array', 'undefined', 'console', 'Error', 'parseInt', 'isNaN']);
  assert.deepEqual([...unbound].filter(n => !allowed.has(n)), []);
});
