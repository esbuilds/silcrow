import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULINGS } from '../src/statewide/rulings.js';
import { KY_HOLIDAYS } from '../src/clock/ky-holidays.js';
import { statewideView } from '../src/statewide/view.js';
import { STATEWIDE_STRIP_NOTE, statewideStripNote } from '../src/ledger/copy.js';

const H = new Set(KY_HOLIDAYS.dates);

test('statewideView over the real rulings: strip rows, counts add up, note matches the row count', () => {
  const v = statewideView(RULINGS, H);
  assert.ok([2, 3].includes(v.picked.length));
  assert.equal(v.rows.length, v.picked.length);
  assert.match(v.stripUri, /^data:image\/svg\+xml/);
  assert.ok(v.stripAlt.length > 0);
  const inCounties = [...v.count.counties.values()].reduce((n, l) => n + l.length, 0);
  assert.equal(inCounties + v.count.state.length + (v.count.unplaced?.length ?? 0), RULINGS.length);
  assert.equal(RULINGS.length, 146);
  assert.match(v.stripNote, new RegExp(`^${v.picked.length === 3 ? 'Three' : 'Two'} decisions from 2026`));
  assert.ok(v.groups.length > 0);
});

test('the strip note: exact copy for three and for two rows', () => {
  assert.equal(STATEWIDE_STRIP_NOTE, statewideStripNote(3));
  assert.equal(statewideStripNote(3), "Three decisions from 2026, drawn day by day. Grey days don't count. Day five is the due date, worked out by Silcrow's clock from the request date the Attorney General gives.");
  assert.equal(statewideStripNote(2), "Two decisions from 2026, drawn day by day. Grey days don't count. Day five is the due date, worked out by Silcrow's clock from the request date the Attorney General gives.");
});
