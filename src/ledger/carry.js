// Agreeing with an earlier decision (card S2, src/ledger/decided.js) writes through the clerk's own setRelevance
// and setDisclosure, as accepting a draft does, so every check on a hand decision applies and both decisions land or
// neither does. Apart from decided.js because the panel bundles that file and can't bundle state.js.
import { setRelevance, setDisclosure } from './state.js';
import { carryPlan } from './decided.js';

export function carryDecision(ledger, fact, pageAri, opts) {
  const p = carryPlan(ledger, fact, pageAri, opts);
  if (p.error) throw new Error(p.error);
  const l = setRelevance(ledger, pageAri, true, p.relevance.reason, null, p.carried);
  return setDisclosure(l, pageAri, p.disclosure.release, p.disclosure.exemptionId, p.disclosure.explanation, [], false, null, p.carried);
}
