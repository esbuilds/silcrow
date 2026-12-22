// Fictional view-shaped data for the split review harness (getLedger's shape: issueKey, ledger.records, order,
// paths, due, snapshot). n records, the first `decided` of them already decided.
export const EXEMPTIONS = [
  { id: 'a', citation: 'KRS 61.878(1)(a)' },
  { id: 'i', citation: 'KRS 61.878(1)(i)' },
  { id: 'j', citation: 'KRS 61.878(1)(j)' },
];

export function makeView(n = 14, { decided = 0, rev = 1 } = {}) {
  const records = {}, order = [], paths = {};
  for (let i = 1; i <= n; i++) {
    const id = 'ari:cloud:confluence:fx:page/' + i;
    order.push(id);
    paths[id] = ['Found through Cassi Owens (fictional), work item FX-' + (200 + i)];
    records[id] = {
      candidate: { title: 'Signal timing record ' + i + (i % 7 === 0 ? ' with a much longer title that has to wrap at narrow widths without scrolling sideways' : ''), paths: [] },
      relevance: i <= decided ? { responsive: i % 2 === 1, reason: 'Fixture decision ' + i } : null,
      disclosure: i <= decided && i % 2 === 1 ? { release: true } : null,
    };
  }
  return withSnapshot({ issueKey: 'FX-100', due: '2026-10-12', order, paths, exemptions: EXEMPTIONS, ledger: { requestKey: 'FX-100', received: '2026-10-05', records, responded: null, runs: [{}] } }, rev);
}

export function withSnapshot(v, rev) {
  const undecided = Object.values(v.ledger.records).filter(r => !r.relevance || (r.relevance.responsive && !r.disclosure)).length;
  return { ...v, snapshot: { rev, next: { line: undecided ? undecided + (undecided === 1 ? ' record still needs a decision' : ' records still need decisions') : 'Confirm the search declaration' }, counts: { decisions: { undecided } } } };
}
