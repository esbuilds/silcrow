// The public log page's address, /jira/apps/{appId}/{envId}, from any module's view.getContext() (S4).
// UNVERIFIED that every module's localId carries both ids in this form; null means "point to the Apps menu instead".
export function publicLogUrl(context) {
  const m = /extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//.exec(context?.localId || '');
  return m && context.siteUrl ? `${context.siteUrl}/jira/apps/${m[1]}/${m[2]}` : null;
}
