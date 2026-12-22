// Paste into the DevTools console on a logged-in tab of an Atlassian site where Silcrow is installed.
// Uses the browser session for identity; no token. Registers the two "Who worked on this?" queries and the three from
// a person to pages (the others were registered on the dates in queries.md) and prints their keys for
// src/graph/keys.js. Sending the same text again returns the same key. The first walk is backwards from a page: the work items it links, then the people
// assigned to or reporting them.
(async () => {
  const appId = 'ari:cloud:ecosystem::app/a0699bfb-8fb1-490e-a831-baca3c72cc20';
  const pageAri = [{ name: 'pageAri', type: 'ARI', required: true }];
  const userId = [{ name: 'userId', type: 'ARI', required: true }];
  const pages = rel => `MATCH (u:AtlassianUser {ari: $userId})-[:${rel}]->(p:ConfluencePage) RETURN p`;
  const P = 'MATCH (p:ConfluencePage {ari: $pageAri})-[:content_entity_links_entity]->(i:JiraWorkItem)';
  const qs = {
    pageToAssignees: [P + '<-[:atlassian_user_assigned_jira_work_item]-(u:AtlassianUser) RETURN i, u', pageAri],
    pageToReporters: [P + '<-[:atlassian_user_reported_jira_work_item]-(u:AtlassianUser) RETURN i, u', pageAri],
    userCreatedPages: [pages('atlassian_user_created_confluence_page'), userId],
    userContributedPages: [pages('atlassian_user_contributed_to_confluence_page'), userId],
    userMentionedPages: [pages('atlassian_user_mentioned_in_confluence_page'), userId],
  };
  const out = {};
  for (const [name, [cypher, paramsSchema]] of Object.entries(qs)) {
    const r = await fetch('/gateway/api/twg/cypher-queries', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Atlassian-Token': 'no-check' },
      body: JSON.stringify({ appId, name, cypher, paramsSchema }),
    });
    out[name] = { status: r.status, body: await r.text() };
  }
  console.log(JSON.stringify(out, null, 2));
})();
