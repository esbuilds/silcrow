// Every name used in src is defined (N1's request, Dec 15). 10.22.0 shipped with lawOf called in src/index.js and never
// imported, so every panel with a search record errored; node can't import index.js and forge lint doesn't check
// undefined names, so no other test saw it. ESLint 8's no-undef rule, nothing else, over every .js and .jsx in src.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESLint } from 'eslint';

test('no undefined names anywhere in src (eslint no-undef)', async () => {
  const eslint = new ESLint({
    useEslintrc: false,
    cwd: new URL('..', import.meta.url).pathname,
    overrideConfig: {
      env: { es2022: true, node: true, browser: true },
      parserOptions: { sourceType: 'module', ecmaVersion: 'latest', ecmaFeatures: { jsx: true } },
      rules: { 'no-undef': 'error' },
    },
    extensions: ['.js', '.jsx'],
  });
  const results = await eslint.lintFiles(['src']);
  const found = results.flatMap(r => r.messages.map(m => `${r.filePath.split('/src/')[1]}:${m.line} ${m.message}`));
  assert.ok(results.length > 50, `linted ${results.length} files`);
  assert.deepEqual(found, []);
});
