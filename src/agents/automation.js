// Jira Automation calls Silcrow's draft action (manifest: automation:actionProvider, action draft-decisions-rule).
// Automation runs it as the user on the rule's connection, so it sees what that user sees, as the Rovo action does.
// It drafts and nothing more: the clerk still agrees to every decision and sends. An answer that isn't a drafting
// report goes back as an error, so the rule's audit log shows why instead of a green tick.
import { draftDecisions } from '../rovo.js';

export const ruleResult = text => /^Drafted \d+ of \d+ records\./.test(String(text)) ? { message: text } : { errors: [{ message: String(text) }] };

// Forge passes the invocation context as a second argument, so the test hook is its own function.
export const draftForRule = payload => draftForRuleWith(payload, draftDecisions);
export async function draftForRuleWith(payload, run) {
  if (!String(payload?.requestKey || '').trim()) return { errors: [{ message: 'Give the request key, for example {{issue.key}}.' }] };
  try { return ruleResult(await run({ requestKey: String(payload.requestKey).trim() })); } catch (e) { return { errors: [{ message: `Drafting stopped: ${e.message}` }] }; }
}
