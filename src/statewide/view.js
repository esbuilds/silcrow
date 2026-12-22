// Everything the public log's statewide section needs, worked out once from the static rulings. Pure: no Forge, no KV.
import { pickStrip, stripDays } from './strip.js';
import { stripSvgUri, stripAlt } from '../frontend/stripsvg.js';
import { countByCounty, mapSvgUri, mapAlt } from '../frontend/kymap.js';
import { statewideStripNote } from '../ledger/copy.js';

const newestFirst = l => [...l].sort((a, b) => b.decided.localeCompare(a.decided) || a.ord.localeCompare(b.ord));

export function statewideView(rulings, holidays) {
  const picked = pickStrip(rulings, holidays);
  const rows = picked.map(r => stripDays(r, holidays));
  const count = countByCounty(rulings);
  const groups = [
    ...(count.state.length ? [{ name: 'State agencies', list: newestFirst(count.state) }] : []),
    ...[...count.counties.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, l]) => ({ name: `${name} County (${l.length})`, list: newestFirst(l) })),
    ...(count.unplaced.length ? [{ name: 'County not placed', list: newestFirst(count.unplaced) }] : []),
  ];
  return {
    picked, rows, count, groups,
    stripUri: stripSvgUri(rows, picked), stripAlt: stripAlt(rows, picked), stripNote: statewideStripNote(picked.length),
    mapUri: mapSvgUri(count), mapAlt: mapAlt(count),
  };
}
