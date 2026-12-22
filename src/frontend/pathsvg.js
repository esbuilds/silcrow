// The request's path through the graph as one picture (card P10, 2026-12-02): custodian, then work item, then
// record, joined by lines. Records only the keyword search found sit in a labeled row under the graph records, not
// joined, because nothing in the graph leads to them. The panel shows it with UI Kit's Image and a data: URI
// (pathSvgUri). Pure: no Forge, no KV. Draws what the path lines in each record row already say in words.

export const PATH_CAP = 15;

// 490 wide: the issue panel shows the image at about 490 px, so 12 px text here stays 12 px on screen.
const W = 490, TOP = 32, SMALL = 26;
const COL = { custodian: [2, 88], item: [102, 146], record: [260, 228] };
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif`;
const GRAPH = '#6e5dc6', GRAY = '#8590a2', INK = '#172b4d', SUBTLE = '#44546f';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Cut before escaping, so an entity is never cut in half.
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s; };

// The clerk's decision as words, so the picture never relies on color alone.
export function markOf(r) {
  if (r.relevance?.responsive === false) return 'not responsive';
  if (r.disclosure) return r.disclosure.release ? 'released' : 'withheld';
  return '';
}

// A custodian file (src/ledger/collect.js) has no graph path; draw it from the custodian who attached it.
// A whiteboard or database (src/retrieval/forms.js) has no work item; its kind stands in the middle column. A message
// (src/retrieval/mail.js) has one: custodian, work item, message, like a page.
const pathsOf = c => c.file ? [{ custodian: c.file.attachedBy, workItemKey: c.file.taskKey }]
  : c.form && c.form !== 'message' ? (c.paths || []).map(p => ({ custodian: p.custodian, workItemKey: c.form }))
  // A page reached from a person (src/retrieval/personpages.js) has no work item either.
  : (c.paths || []).map(p => (p.via === 'person' ? { custodian: p.custodian, workItemKey: p.relation === 'mentioned' ? 'mentioned in page' : 'worked on page' } : p));

const text = (x, y, s, { size = 12, fill = INK, bold = false } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${bold ? ' font-weight="600"' : ''}>${esc(s)}</text>`;
const rect = ([x, w], y, h, stroke, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}" stroke="${stroke}"/>`;
const line = (x1, y1, x2, y2) => {
  const m = (x1 + x2) / 2;
  return `<path d="M${x1} ${y1} C ${m} ${y1}, ${m} ${y2}, ${x2} ${y2}" fill="none" stroke="${GRAPH}" stroke-width="1.5"/>`;
};

// records: ledger records ({ candidate, keyword, relevance, disclosure }) in the panel's order.
// custodians: the scope's custodian names. Returns an SVG string, or null when there is nothing to draw.
export function pathSvg(records, custodians = []) {
  if (!records?.length) return null;
  const shown = records.slice(0, PATH_CAP);
  const more = records.length - shown.length;
  const graph = shown.filter(r => pathsOf(r.candidate).length);
  const kwOnly = shown.filter(r => !pathsOf(r.candidate).length);

  const people = [...new Set([...custodians, ...graph.flatMap(r => pathsOf(r.candidate).map(p => p.custodian))])].filter(Boolean);
  const items = new Map(); // workItemKey -> summary, in first-seen order
  for (const r of graph) for (const p of pathsOf(r.candidate)) if (!items.has(p.workItemKey)) items.set(p.workItemKey, p.workItemSummary);
  const keys = [...items.keys()];

  // A decision mark gets its own line in the record box, so the title keeps the box's full width.
  const BOX = shown.some(markOf) ? 38 : SMALL, PITCH = BOX + 6;
  const rows = Math.max(people.length, keys.length, graph.length, 1);
  const kwTop = TOP + rows * PITCH + 14;
  const H = (kwOnly.length ? kwTop + kwOnly.length * PITCH : TOP + rows * PITCH) + (more ? 24 : 4);
  const yAt = (i, n) => TOP + ((rows - n) * PITCH) / 2 + i * PITCH; // center a shorter column against the tallest
  const mid = y => y + BOX / 2;
  const py = new Map(people.map((p, i) => [p, yAt(i, people.length)]));
  const iy = new Map(keys.map((k, i) => [k, yAt(i, keys.length)]));

  const out = [];
  out.push(text(COL.custodian[0], 18, 'Custodian', { fill: SUBTLE, bold: true }));
  out.push(text(COL.item[0], 18, 'Work item', { fill: SUBTLE, bold: true }));
  out.push(text(COL.record[0], 18, 'Found by the graph', { fill: SUBTLE, bold: true }));

  const joined = new Set();
  for (const r of graph) for (const p of pathsOf(r.candidate)) {
    const k = `${p.custodian}|${p.workItemKey}`;
    if (!joined.has(k) && py.has(p.custodian)) { joined.add(k); out.push(line(COL.custodian[0] + COL.custodian[1], mid(py.get(p.custodian)), COL.item[0], mid(iy.get(p.workItemKey)))); }
  }
  graph.forEach((r, i) => {
    const y = yAt(i, graph.length);
    for (const key of new Set(pathsOf(r.candidate).map(p => p.workItemKey))) out.push(line(COL.item[0] + COL.item[1], mid(iy.get(key)), COL.record[0], mid(y)));
  });

  // Custodian and work item boxes stay one line tall, centered on their row.
  const small = (col, y, label, bold) => {
    const top = y + (BOX - SMALL) / 2;
    return rect(col, top, SMALL, GRAPH, '#f3f0ff') + text(col[0] + 7, top + 17, label, { bold });
  };
  for (const p of people) out.push(small(COL.custodian, py.get(p), cut(p, 12), true));
  // The key plus about 12 characters of the summary.
  for (const k of keys) out.push(small(COL.item, iy.get(k), items.get(k) ? cut(`${k} ${items.get(k)}`, k.length + 13) : k, false));

  const record = (r, y, stroke, fill) => {
    const mark = markOf(r);
    return rect(COL.record, y, BOX, stroke, fill) + text(COL.record[0] + 8, y + (mark ? 16 : 17), cut(r.candidate.title, 32)) +
      (mark ? text(COL.record[0] + 8, y + 31, mark, { fill: SUBTLE }) : '');
  };
  graph.forEach((r, i) => out.push(record(r, yAt(i, graph.length), GRAPH, '#ffffff')));
  if (kwOnly.length) {
    out.push(text(COL.custodian[0], kwTop + BOX / 2 + 4, 'Keyword search only', { fill: SUBTLE, bold: true }));
    kwOnly.forEach((r, i) => out.push(record(r, kwTop + i * PITCH, GRAY, '#f1f2f4')));
  }
  if (more) out.push(text(COL.record[0], H - 8, `and ${more} more in the list below`, { fill: SUBTLE }));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${esc(FONT)}">` +
    `<rect width="${W}" height="${H}" fill="#ffffff"/>${out.join('')}</svg>`;
}

// URL-encoded, not base64: smaller, and the form a Forge community thread reports working where base64 didn't.
// Kept simple: no size cap; 15 records come to about 10 KB. Trim PATH_CAP if a live site refuses a long URI.
export const pathSvgUri = (records, custodians) => {
  const svg = pathSvg(records, custodians);
  return svg && `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

// Alt text for the Image: the picture in one sentence, for screen readers.
export function pathAlt(records) {
  const graph = records.filter(r => pathsOf(r.candidate).length).length;
  return `The request's path: ${graph} ${graph === 1 ? 'record' : 'records'} reached from the custodians${records.some(r => (r.candidate.paths || []).some(p => p.via === 'person')) ? '' : "' work items"}, ${records.length - graph} found only by the keyword search.`;
}
