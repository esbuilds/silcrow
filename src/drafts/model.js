// @forge/llm only loads inside the Forge runtime, so it is imported on first use and the pure parts stay testable in Node.

// The version numbers in a model id: claude-sonnet-5-5 is [5, 5], claude-sonnet-5 is [5]. A date suffix
// (claude-haiku-4-5-20251001) is a snapshot of that version, not a newer one, so numbers of 6 or more digits are left out.
const versionOf = id => String(id).split('-').filter(p => /^\d{1,5}$/.test(p)).map(Number);
// > 0 when a is newer: compared number by number, and [5, 5] is newer than [5].
function newer(a, b) {
  const x = versionOf(a), y = versionOf(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (x[i] ?? -1) - (y[i] ?? -1);
  return 0;
}

// The cheapest active model of one class (haiku, sonnet, opus), or null. Cost is input plus output credits
// per 1M tokens; on a tie the newest version wins (then list order), and a model without pricing sorts last.
export function pickModel(models, cls = 'haiku') {
  const cost = m => (m.pricing ? m.pricing.inputCreditsPerMillionTokens + m.pricing.outputCreditsPerMillionTokens : Infinity);
  let best = null;
  for (const m of models) {
    if (m.status !== 'active' || m.class !== cls) continue;
    if (!best || cost(m) < cost(best) || (cost(m) === cost(best) && newer(m.model, best.model) > 0)) best = m;
  }
  return best?.model ?? null;
}

// { models: [{ model, status, class, pricing }] }
export async function listModels() {
  const { list } = await import('@forge/llm');
  return list();
}

// The request body for one chat call. temperature 0 asks for the most repeatable reply the model gives. The call used
// to send no temperature, so the service's default applied, and the same record drafted differently from run to run
// (Dec 10: the Main Street signal timing plan was withheld under 61.878(1)(j) in some runs and released in others).
// @forge/llm passes the request body through unchanged and has no seed option, so temperature is the only knob here.
export function chatRequest(model, messages) {
  return { model, messages, temperature: 0 };
}

// One chat call. Returns { text, usage }; throws on any error. Content may be a string or an array of parts.
export async function callModel(model, messages) {
  const { chat } = await import('@forge/llm');
  const res = await chat(chatRequest(model, messages));
  const content = res.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.map(p => (typeof p === 'string' ? p : p?.text ?? '')).join('') : content ?? '';
  return { text, usage: res.usage };
}
