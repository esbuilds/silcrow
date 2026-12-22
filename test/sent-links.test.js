import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// d7/d8 S25: a Stack inside the sent SectionMessage still ran the two links together; each sits in its own Text.
test('sent box links are separate paragraphs', () => {
  const panel = readFileSync(new URL('../src/frontend/panel.jsx', import.meta.url), 'utf8');
  for (const label of ['Production log page in Confluence', 'Search declaration in Confluence'])
    assert.match(panel, new RegExp(`<Text><Link [^>]*>${label}</Link></Text>`), label);
});
