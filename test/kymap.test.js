import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULINGS } from '../src/statewide/rulings.js';
import { COUNTIES, VIEWBOX } from '../src/statewide/counties.js';
import { countByCounty, mapSvg, mapSvgUri, mapAlt } from '../src/frontend/kymap.js';

test('120 counties', () => { assert.equal(COUNTIES.length, 120); assert.equal(VIEWBOX, '0 0 700 320'); });
test('counts add up', () => { const c = countByCounty(RULINGS); const n = [...c.counties.values()].reduce((a, l) => a + l.length, 0) + c.state.length + c.unplaced.length; assert.equal(n, RULINGS.length); });
test('same county, many decisions, each once', () => { const b = countByCounty(RULINGS).counties.get('Bullitt'); assert.equal(new Set(b.map(r => r.ord)).size, b.length); assert.ok(b.length >= 11); });
test('map under 100 KB and escaped', () => { const s = mapSvg(countByCounty(RULINGS)); assert.ok(s.length < 100_000); assert.doesNotMatch(s, /<script/); });
test('alt names the top counties and the state and unplaced counts', () => { const a = mapAlt(countByCounty(RULINGS)); assert.match(a, /Bullitt/); assert.match(a, /state agenc/); assert.match(a, /not placed/); });
test('map shows state box, unplaced line and legend ranges; never says violated', () => {
  const c = countByCounty(RULINGS), s = mapSvg(c);
  assert.match(s, new RegExp(`State agencies: ${c.state.length}<`));
  assert.match(s, new RegExp(`County not placed: ${c.unplaced.length}<`));
  assert.match(s, /4 or more/);
  assert.doesNotMatch(s + mapAlt(c), /violat/i);
  assert.match(mapSvgUri(c), /^data:image\/svg\+xml/);
});
