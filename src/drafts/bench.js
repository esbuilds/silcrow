// The drafts eval's rows (Task 9, eval/drafts-PROTOCOL.md): one per record the searches found for a labeled request,
// with the draft or the drop, whether the confident bucket holds it, and the tokens. Pure. eval/drafts/score.mjs
// grades them; the draftBenchmark resolver (src/index.js) builds them.
import { kindOf } from './store.js';
import { confidentBucket } from './bucket.js';

// The eval calls the model and is billed to the developer, and it can use up a site's Forge LLMs token window, so it
// is off unless the Forge environment variable DRAFTS_BENCHMARK is "on". No environment sets it by default; it is
// set on the development environment (the development site) only for an eval run, then unset (forge variables).
export const draftBenchmarkOn = env => env?.DRAFTS_BENCHMARK === 'on';
export const DRAFT_BENCHMARK_OFF = 'The draft benchmark is off on this site.';

// refOf(candidate): the corpus ref of a record, or "other:<title>" for a page outside the corpus.
export function benchRows({ requestId, ledger, drafts, refOf }) {
  const inBucket = new Set(confidentBucket(ledger, drafts || { byAri: {} }));
  return Object.entries(ledger.records).map(([ari, rec]) => {
    const e = drafts?.byAri?.[ari] || {}, d = e.draft || {};
    const c = rec.candidate;
    return {
      requestId, ref: refOf(c), title: c.title, kind: kindOf(c), graph: (c.paths || []).length > 0, keyword: !!rec.keyword,
      responsive: e.draft ? d.responsive : null, release: e.draft && d.responsive ? d.release : null,
      exemptionId: e.draft && d.responsive && !d.release ? d.exemptionId : null,
      reason: d.reason ?? null, quote: d.quote ?? null, explanation: d.explanation ?? null,
      dropped: e.draft ? null : e.dropped || 'not drafted', bucket: inBucket.has(ari),
      inputTokens: e.usage?.input_tokens ?? 0, outputTokens: e.usage?.output_tokens ?? 0, at: e.at ?? null,
    };
  });
}

// Forge LLMs bill credits: $0.10 per input credit and $0.50 per output credit (Forge LLMs pricing, 2026-12-03).
// pricing is the model list's { inputCreditsPerMillionTokens, outputCreditsPerMillionTokens }.
export const costUsd = ({ input, output }, pricing) =>
  (input / 1e6) * pricing.inputCreditsPerMillionTokens * 0.1 + (output / 1e6) * pricing.outputCreditsPerMillionTokens * 0.5;

// Resuming a run the platform cut short (a token limit, Too Many Requests): the records the model never answered
// (modelError drops) are taken out so the next draftStep drafts them. Drafts and every other drop stay as they are.
export const UNANSWERED = "The model didn't answer:";
export function withoutUnanswered(drafts) {
  const byAri = Object.fromEntries(Object.entries(drafts?.byAri || {}).filter(([, e]) => !String(e.dropped || '').startsWith(UNANSWERED)));
  return { ...drafts, byAri };
}
