// Teamwork Graph queries and cursor pagination. Pure: the caller passes tgFn (forge.tg in production).

const WI = 'id key summary createdAt webUrl';
const PG = 'id pageId title createdAt lastUpdatedAt webUrl';

// The graph refuses some apps' backend calls with this error (developer forum, Nov 2026). On the development site, 2026-11-25, one
// curated query failed 5 of 5 from the app's server and answered 5 of 5 from the clerk's browser, same user, same
// minute. Callers that see it fall back to the browser (src/frontend/graph.js), which also runs as the clerk.
export const REFUSED = /not permitted to query this organization/i;
// lists: one errors array per query, as paginate returns them
export const refused = lists => lists.some(errs => (errs || []).some(e => REFUSED.test(String(e))));

// Calls call() again while the answer is a refusal, waiting waits[i] ms before retry i. Used from the clerk's
// browser only: on a brand-new site (a fresh test site, 2026-11-26) the graph refused some queries from the browser
// too, twice in a row, while others in the same search answered. The server does not wait: it hands the whole
// search to the browser on its first refusal, because a refused server stays refused (the development site, 5 of 5).
export async function untilNotRefused(call, waits, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  let r = await call();
  for (const ms of waits) {
    if (!(r?.errors || []).some(e => REFUSED.test(String(e?.message || '')))) break;
    await sleep(ms);
    r = await call();
  }
  return r;
}

export const curatedQuery = field => `query responsive_${field}($userId: ID!, $after: String) {
  ${field}(userId: $userId, first: 25, after: $after) {
    edges { node { __typename ... on JiraWorkItem { ${WI} } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

export const CUSTOM_QUERY = `query responsive_customQuery($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { id data { __typename
        ... on JiraWorkItem { ${WI} }
        ... on ConfluencePage { ${PG} }
        ... on JiraWorkItemRemoteLink { id title webUrl }
        ... on ExternalDocument { id displayName url } } } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

// Whiteboards and databases a custodian created or contributed to (card #3). Its own query, so a field the graph
// refuses here fails only these four queries and never the page search. Fields from the Teamwork Graph object type
// docs (ConfluenceWhiteboard, ConfluenceDatabase, page dates Nov 30 2026). Neither type documents a web URL or a
// created date. The type names were checked live on the development site 2026-12-03; the other fields were not.
export const FORMS_QUERY = `query responsive_formsQuery($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { id data { __typename
        ... on ConfluenceWhiteboard { id whiteboardId title lastUpdatedAt }
        ... on ConfluenceDatabase { id databaseId title lastUpdatedAt } } } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

// Mail (card S1, src/retrieval/mail.js): messages and conversations that mention a work item. Its own query, so a
// field the graph refuses here fails only the mail walks and never the page search. Fields from the Teamwork Graph
// object type docs (ExternalMessage, ExternalConversation). Checked live on the development site 2026-12-04 (S1 field probe, one
// query per field): a message answers id, description (newlines kept), createdAt, lastUpdatedAt, containerId and
// externalId; displayName comes back null and url is FieldUndefined, which fails the whole query. A conversation
// answers displayName, topic, url, createdAt, lastUpdatedAt and provider { name }.
export const MAIL_QUERY = `query responsive_mailQuery($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { id data { __typename
        ... on ExternalMessage { id externalId containerId description createdAt lastUpdatedAt }
        ... on ExternalConversation { id displayName } } } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

// Pages reached from a person (src/retrieval/personpages.js). Its own query, like the two above. status is CURRENT,
// ARCHIVED and others: on the development site, 2026-12-17, archived pages came back through created and contributed.
export const PERSON_QUERY = `query responsive_personQuery($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { id data { __typename
        ... on ConfluencePage { ${PG} status } } } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

// A busy graph: Atlassian marks it retryable, code PERMISSION_RATE_LIMITED, status 503 (or RATE_LIMIT_EXCEEDED, as a developer
// reported on the forum in Nov 2026). Matched on those and the message, never on the classification, which other errors share.
const isTransient = e => /temporarily unavailable/i.test(e?.message || '') || /RATE_LIMIT/.test(e?.extensions?.code || '') || e?.extensions?.retryable === true;

// Follows endCursor until hasNextPage is false. Per-page counts are kept: a short page with
// hasNextPage true is the only in-band hint that permission filtering removed rows.
// "Permission checks are temporarily unavailable" (PERMISSION_RATE_LIMITED, a retryable 503; Dec 7, and on every try
// for over 10 minutes on Dec 16): retried after 1 s, then 3 s. Kept simple: 4 s of waiting at most per query, so a search
// step stays inside Forge's 25 s; a longer throttle shows as an incomplete search (incompleteLine).
export const TRANSIENT_WAITS = [1000, 3000];
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
// waitList: the waits, [] for none. The answer carries transient: true when the last try was still throttled, so a search can
// put the query back in line instead of calling it failed (src/retrieval/run.js).
export async function paginate(tgFn, opName, query, variables, field, maxPages = 40, wait = sleep, waitList = TRANSIENT_WAITS) {
  const rows = [], pages = [], errors = [], partial = [];
  let after = null, refusedRetried = false, waits = 0;
  for (let i = 0; i < maxPages; i++) {
    let r = await tgFn(opName, query, { ...variables, after });
    // The graph sometimes answers "User is not permitted to query this organization" and then succeeds on the next call
    // (reported on the developer forum, Nov 2026): retried once per query, at once. A transient answer waits (above).
    for (;;) {
      if (r.data?.[field]) break;
      const msgs = (r.errors || []).map(e => e.message || '');
      if ((r.errors || []).some(isTransient) && waits < waitList.length) await wait(waitList[waits++]);
      else if (msgs.some(m => REFUSED.test(m)) && !refusedRetried) refusedRetried = true;
      else break;
      r = await tgFn(opName, query, { ...variables, after });
    }
    const conn = r.data?.[field];
    if (!conn) {
      errors.push(...(r.errors || [{ message: 'empty response' }]).map(e => (REFUSED.test(e.message || '') ? e.message : e.extensions?.code || e.message)));
      return { rows, pages, errors, partial, ...((r.errors || []).some(isTransient) ? { transient: true } : {}) };
    }
    // Data plus errors on the same page: the rows are kept, and the errors go to `partial`, not `errors`. Callers read
    // `errors` as "not searched" and refused() as a server refusal, and neither is true when rows came back.
    if (r.errors?.length) partial.push(...r.errors.map(e => (REFUSED.test(e.message || '') ? e.message : e.extensions?.code || e.message)));
    pages.push({ i, rows: conn.edges.length, hasNextPage: !!conn.pageInfo?.hasNextPage, ms: r.ms });
    rows.push(...conn.edges.map(e => e.node));
    if (!conn.pageInfo?.hasNextPage) return { rows, pages, errors, partial };
    after = conn.pageInfo.endCursor;
  }
  errors.push('maxPages reached');
  return { rows, pages, errors, partial };
}

// Cypher result rows as {columnKey: node data}. A node with data: null (caller cannot read it)
// is kept whole so the id survives for the coverage count.
export const rowsOf = nodes => nodes.map(n => Object.fromEntries(n.columns.map(c => [c.key, c.value?.data || c.value])));
