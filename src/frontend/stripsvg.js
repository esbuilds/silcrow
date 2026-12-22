// The business-day strip as one picture (N1): a row per late response, one cell per calendar day from receipt, grey
// for weekends and holidays, numbered for business days, a red line after day 5 (Silcrow's clock) and a dark
// mark where the agency answered or where the decision says there was still no response. Pure: no Forge, no KV.

const W = 700, CELL = 30, X0 = 10, ROW = 124;
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif`;
const INK = '#172b4d', SUBTLE = '#44546f', RED = '#c9372c', GRAY = '#dcdfe4';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s; };
const md = d => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
const mdy = d => `${md(d)}, ${d.slice(0, 4)}`;
const wd = d => WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()];

const text = (x, y, s, { size = 12, fill = INK, bold = false, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${bold ? ' font-weight="600"' : ''}${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`;

// endLabel and dueLabel on a row replace the decision wording (the public log's own-request row, src/statewide/dueday.js).
const endLabel = s => `${s.endLabel ? s.endLabel : s.endKind === 'answered' ? `Answered ${md(s.end)}, per the decision` : `No response as of ${md(s.end)}, per the decision`}${s.offStrip ? ', off the strip' : ''}`;

export function stripSvg(rows, meta) {
  const H = rows.length * ROW + 8;
  const out = [];
  rows.forEach((s, i) => {
    const top = 6 + i * ROW;
    out.push(text(X0, top + 14, cut(`${meta[i].ord}, ${meta[i].agency}`, 80), { bold: true }));
    s.days.forEach((d, j) => {
      const x = X0 + j * CELL, y = top + 22, gray = d.kind !== 'business';
      // Rcv sits on the date the request was actually received, even a weekend or holiday; day numbers stay as the clock counts them.
      const top1 = d.date === s.received ? 'Rcv' : d.kind === 'weekend' ? wd(d.date) : d.kind === 'holiday' ? 'Hol' : d.n === 0 ? '' : String(d.n);
      out.push(`<rect x="${x}" y="${y}" width="${CELL - 2}" height="32" rx="3" fill="${gray ? GRAY : '#ffffff'}" stroke="${gray ? '#8590a2' : '#357de8'}"/>`);
      out.push(text(x + (CELL - 2) / 2, y + 15, top1, { size: d.kind === 'business' && d.date !== s.received && d.n > 0 ? 13 : 10, bold: d.kind === 'business' && d.date !== s.received && d.n > 0, anchor: 'middle' }));
      out.push(text(x + (CELL - 2) / 2, y + 27, String(+d.date.slice(8)), { size: 10, fill: SUBTLE, anchor: 'middle' }));
    });
    const mid = j => X0 + j * CELL + (CELL - 2) / 2;
    const dueIdx = s.days.findIndex(d => d.date === s.due);
    if (dueIdx >= 0) {
      const x = X0 + (dueIdx + 1) * CELL - 1;
      out.push(`<path d="M${x} ${top + 18} V${top + 74}" stroke="${RED}" stroke-width="2.5"/>`);
      out.push(text(x > 350 ? x + 4 : x - 4, top + 88, s.dueLabel || `Due (day 5), ${md(s.due)}, Silcrow's clock`, { fill: RED, bold: true, anchor: x > 350 ? 'end' : 'start' }));
    }
    if (s.offStrip) {
      // The answer is past the last day drawn: an arrow off the right edge, not the answered mark on a day.
      const ax = X0 + s.days.length * CELL - 2;
      out.push(`<path data-off-strip="arrow" d="M${ax - 14} ${top + 66} h12 v-5 l9 10 l-9 10 v-5 h-12 z" fill="${INK}"/>`);
      out.push(text(ax + 6, top + 104, endLabel(s), { fill: INK, anchor: 'end' }));
    } else {
      const ei = s.days.findIndex(d => d.date === s.end), ex = mid(ei < 0 ? s.days.length - 1 : ei);
      out.push(`<path d="M${ex} ${top + 56} l-6 10 h12 z" fill="${INK}"/>`);
      out.push(text(ex + (ex > 350 ? 6 : -6), top + 104, endLabel(s), { fill: INK, anchor: ex > 350 ? 'end' : 'start' }));
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${esc(FONT)}">` +
    `<rect width="${W}" height="${H}" fill="#ffffff"/>${out.join('')}</svg>`;
}

export const stripSvgUri = (rows, meta) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stripSvg(rows, meta))}`;

export function stripAlt(rows, meta) {
  return rows.map((s, i) => {
    const late = `${s.lateBy} business ${s.lateBy === 1 ? 'day' : 'days'} after the due date`;
    const end = s.endKind === 'answered' ? `answered ${mdy(s.end)}, per the decision, ${late}` : `no response as of ${mdy(s.end)}, per the decision, ${late}`;
    return `${meta[i].ord}, ${meta[i].agency}: request dated ${mdy(s.received)}; due ${md(s.due)} by Silcrow's clock; ${end}.`;
  }).join(' ');
}
