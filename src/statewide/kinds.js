// What the 2026 timeliness rulings turned on (S3). Three kinds, taken from the CSV's finding_type column by
// eval/ag-2026/build.mjs, never guessed here. Each ruling lands in exactly one. Pure: no Forge, no KV.
// The labels say what each decision's finding is about, by that pass's reading. They never say what an agency did or should have done.
export const KINDS = [
  { key: 'fiveDay', label: 'On the five-day deadline (KRS 61.880(1))' },
  { key: 'both', label: 'On both the five-day deadline and a delay under KRS 61.872(5)' },
  { key: 'delay', label: 'On a delay under KRS 61.872(5)' },
];

const newestFirst = l => [...l].sort((a, b) => b.decided.localeCompare(a.decided) || a.ord.localeCompare(b.ord));

// [{ key, label, list }] in KINDS order, plus how many rulings use the "subverted the intent" wording of KRS 61.880(4).
export function byKind(rulings) {
  const kinds = KINDS.map(k => ({ ...k, list: newestFirst(rulings.filter(r => r.kind === k.key)) }));
  const placed = kinds.reduce((n, k) => n + k.list.length, 0);
  if (placed !== rulings.length) throw new Error(`${rulings.length - placed} rulings have no kind`);
  return { kinds, subverted: rulings.filter(r => r.subverted).length };
}
