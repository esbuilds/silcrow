// Review F1: each write from the panel is checked on the server, so a call made around the panel can't set a decision,
// a lead, a closure, a delay notice or a send. The actor is the Forge context's user: mine() asks Jira for that user's
// permissions on the request named by the context (never by the payload). The permission is Resolve issues, the one
// Jira itself asks for to resolve a request, which a send does.
export const WRITE_PERMISSION = 'RESOLVE_ISSUES';
export const REFUSED_LINE = "Your Jira account doesn't have the Resolve issues permission on this request, so Silcrow didn't save this. A Jira admin can grant it in the project's permissions.";
export const checkFailedLine = status => `Silcrow couldn't check your Jira permissions (${status ?? 'no answer'}), so it didn't save this. Try again.`;

// Every resolver that writes the request's search record, posts to the request or sends. src/index.js defines each one
// with defineWrite (test/authz.test.js holds the two lists equal).
export const WRITE_RESOLVERS = [
  'decide', 'markRest', 'markSelected', 'chooseVersion', 'setForeseeableHarm', // decisions and the bulk reason
  'acceptDraft', 'agreeEarlier', 'acceptConfident', // drafts and earlier decisions accepted
  'disposeLead', 'clearLead', 'markLeadsOutOfScope', // leads
  'addClockEvent', 'removeClockEvent', // closures and tolls
  'setDelay', 'sendDelayNotice', 'clearDelayNotice', 'markDelivered', // the delay notice
  'respond', 'clearSending', 'resolve', 'draftAppeal', // the send, its unfinished-send reset, after the send
  'acknowledgeIncomplete', // V19E: the clerk acknowledges a partial graph search
  'reviewFind', // V20: the decision on a page a rerun found after the send
  'sendFind', 'checkFind', // V21: sending that page to the requester, and the check after a send that didn't finish
  'confirmPhrases', // V20: the clerk confirms the places a redacted phrase may stay
  'askCustodians', 'refreshCollection', 'closeCollection', 'setCollectionTask', // collection tasks
  'addEmail', 'attachSampleMailbox', // a custodian's mailbox (src/mail)
];

// mine(issueKey) answers like rest(): { ok, status, json } from GET /rest/api/3/mypermissions, called as the user.
// Fails closed: no answer, an error or a missing flag all refuse.
export async function writeRefusal(issueKey, mine) {
  if (!issueKey) return REFUSED_LINE;
  let r;
  try { r = await mine(issueKey); } catch { return checkFailedLine(null); }
  if (!r?.ok) return checkFailedLine(r?.status);
  return r.json?.permissions?.[WRITE_PERMISSION]?.havePermission === true ? null : REFUSED_LINE;
}

export const guardWrite = mine => handler => async args => {
  const refusal = await writeRefusal(args?.context?.extension?.issue?.key, mine);
  return refusal ? { error: refusal } : handler(args);
};
