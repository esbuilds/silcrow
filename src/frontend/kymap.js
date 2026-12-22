// The county map (N2): Kentucky's 120 counties shaded by how many 2026 Attorney General timeliness rulings name an
// agency in that county. Counts by county only; state agencies get their own box and rulings with no county show in a
// visible "County not placed" line, never guessed. Pure SVG string, like stripsvg.js. No Forge, no KV.

import { COUNTIES, VIEWBOX } from '../statewide/counties.js';

const W = 920, H = 372, MAPH = 320;
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif`;
const INK = '#172b4d', SUBTLE = '#44546f', BORDER = '#8590a2';

// One sequential blue ramp, darkest for 4 or more. Each step carries its legend text so color is never alone.
const STEPS = [
  { fill: '#f4f5f7', text: INK, label: '0 rulings' },
  { fill: '#cce0ff', text: INK, label: '1 ruling' },
  { fill: '#579dff', text: INK, label: '2 to 3 rulings' },
  { fill: '#0055cc', text: '#ffffff', label: '4 or more rulings' },
];
const stepOf = n => (n >= 4 ? 3 : n >= 2 ? 2 : n >= 1 ? 1 : 0);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (x, y, s, { size = 12, fill = INK, bold = false, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${bold ? ' font-weight="600"' : ''}${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;

// Splits the 146 rulings: placed in a county, state agencies, and not placed (county null). Each ruling lands once.
export function countByCounty(rulings) {
  const counties = new Map(), state = [], unplaced = [];
  for (const r of rulings) {
    if (r.county === 'state') state.push(r);
    else if (!r.county) unplaced.push(r);
    else { if (!counties.has(r.county)) counties.set(r.county, []); counties.get(r.county).push(r); }
  }
  return { counties, state, unplaced };
}

// Bounding-box center of a path's points (the paths are absolute "x,y x,y ... Z" lists).
const centerOf = d => {
  const n = d.match(/-?\d+\.?\d*/g).map(Number);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
};

// Kenton and Campbell are narrow and side by side, and Franklin sits next to Shelby; push the names apart so none covers another.
const NUDGE = { Kenton: [-4, 'end'], Campbell: [4, 'start'], Franklin: [-2, 'start'], Jefferson: [4, 'end'], Shelby: [-4, 'end'] };

const ranked = count => [...count.counties.entries()].map(([name, l]) => [name, l.length]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

export function mapSvg(count) {
  const out = [`<g stroke="${BORDER}" stroke-width="0.6" stroke-linejoin="round">`];
  const labels = [];
  for (const c of COUNTIES) {
    const n = count.counties.get(c.name)?.length || 0, st = STEPS[stepOf(n)];
    out.push(`<path d="${c.d}" fill="${st.fill}"/>`);
    if (n >= 2) { const [x, y] = centerOf(c.d); const [dx, anchor] = NUDGE[c.name] || [0, 'middle']; labels.push(`<text x="${(x + dx).toFixed(1)}" y="${(y + 3).toFixed(1)}" font-size="10.5" font-weight="600" fill="${st.text}" text-anchor="${anchor}" stroke="${st.fill}" stroke-width="2.5" paint-order="stroke">${esc(c.name)}</text>`); }
  }
  out.push('</g>', `<g>${labels.join('')}</g>`);

  // Legend under the map: four swatches, each with its count range in text.
  let lx = 10;
  const leg = [text(lx, MAPH + 22, 'Rulings per county:', { size: 12, fill: SUBTLE, bold: true })];
  lx += 128;
  STEPS.forEach(st => {
    leg.push(`<rect x="${lx}" y="${MAPH + 10}" width="16" height="16" rx="2" fill="${st.fill}" stroke="${BORDER}"/>`);
    leg.push(text(lx + 22, MAPH + 22, st.label, { size: 12 }));
    lx += 22 + st.label.length * 6.6 + 18;
  });
  leg.push(text(10, MAPH + 46, 'Counted by the county of the agency named in each ruling. Each ruling counts once.', { size: 11, fill: SUBTLE }));

  // Right of the map: state agencies box, then the unplaced line.
  const bx = 712;
  const box = [
    `<rect x="${bx}" y="14" width="204" height="80" rx="6" fill="#ffffff" stroke="${BORDER}"/>`,
    text(bx + 12, 40, `State agencies: ${count.state.length}`, { size: 15, bold: true }),
    text(bx + 12, 62, 'Rulings about agencies that', { size: 12.5, fill: SUBTLE }),
    text(bx + 12, 79, 'serve the whole state', { size: 12.5, fill: SUBTLE }),
    text(bx, 120, `County not placed: ${count.unplaced.length}`, { size: 14, bold: true }),
    text(bx, 139, 'No county could be named for', { size: 12.5, fill: SUBTLE }),
    text(bx, 156, 'these, so none is guessed.', { size: 12.5, fill: SUBTLE }),
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${esc(FONT)}">` +
    `<rect width="${W}" height="${H}" fill="#ffffff"/><svg x="0" y="0" width="700" height="${MAPH}" viewBox="${VIEWBOX}">${out.join('')}</svg>${leg.join('')}${box.join('')}</svg>`;
}

export const mapSvgUri = count => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mapSvg(count))}`;

export function mapAlt(count) {
  const r = ranked(count), placed = r.reduce((a, [, n]) => a + n, 0);
  const top = r.slice(0, 3).map(([name, n]) => `${name} ${n}`).join(', ');
  const s = count.state.length, u = count.unplaced.length;
  return `Map of Kentucky counties shaded by the number of 2026 Attorney General timeliness rulings. ${placed} rulings are placed in ${r.length} counties; the most are in ${top}. ` +
    `${s} ${s === 1 ? 'ruling concerns a state agency' : 'rulings concern state agencies'} and are not drawn on a county. County not placed: ${u}, ${u === 1 ? 'ruling' : 'rulings'} not placed in any county.`;
}
