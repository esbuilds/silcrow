// Suggested redactions (card T4): what the panel asks for next when it has rows that want suggestions. Pure.
// wanting: rows not yet answered, in panel order. kept: the rows the view says have a kept list. tried: rows already
// sent to keptRedactions. Returns { kept: [pageAri] } for one keptRedactions call covering every such row at once,
// { one: pageAri } for one suggestRedactions call (a model call, or a list from another version), or null when the
// panel has asked for `max` rows on its own and the rest get the button.
export function nextSuggestStep({ wanting, asked, kept = [], tried, max }) {
  const room = max - asked;
  if (!wanting.length || room <= 0) return null;
  const batch = wanting.slice(0, room).filter(a => kept.includes(a) && !tried.has(a));
  return batch.length ? { kept: batch } : { one: wanting[0] };
}
