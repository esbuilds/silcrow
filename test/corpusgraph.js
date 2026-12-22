// Test helper, not a test file: a fake Teamwork Graph built from the seeded corpus, shared by forms.test.js and mail.test.js.
import { QUERY_KEYS } from '../src/graph/keys.js';
import { FORM_QUERIES } from '../src/retrieval/forms.js';
import { MAIL_QUERIES } from '../src/retrieval/mail.js';
import { PERSON_QUERIES } from '../src/retrieval/personpages.js';

export const CLOUD = 'c1';

// A graph built from the seeded corpus: work items by custodian, pages that smart-link them, explicit remote links,
// and pageByAri for hydration. The corpus has no whiteboards or databases, so the four new queries answer no rows.
// person[name]: the pages a person query answers, as corpus refs or whole page nodes; none by default.
export function corpusGraph(corpus, mail = {}, person = {}) {
  const keyName = Object.fromEntries(Object.entries(QUERY_KEYS).map(([k, v]) => [v, k]));
  const acct = n => `ari:cloud:identity::user/${n.replace(/ /g, '_')}`;
  const pageId = ref => String(1001 + corpus.pages.findIndex(p => p.ref === ref));
  const page = p => ({ __typename: 'ConfluencePage', id: `ari:cloud:confluence:${CLOUD}:page/${pageId(p.ref)}`, pageId: pageId(p.ref), title: p.title, webUrl: `https://x/wiki/spaces/PW/pages/${pageId(p.ref)}`, lastUpdatedAt: '2026-11-14T12:00:00Z' });
  const item = w => ({ __typename: 'JiraWorkItem', id: `ari:item/${w.ref}`, key: w.ref, summary: w.summary });
  const col = (key, data) => ({ key, value: { __typename: 'CypherQueryResultNode', id: data.id, data } });
  const conn = nodes => ({ edges: nodes.map(node => ({ node })), pageInfo: { hasNextPage: false, endCursor: null } });
  const items = (role, uid) => corpus.workItems.filter(w => acct(w[role]) === uid);
  const calls = [];
  const fn = async (opName, query, v) => {
    const name = v.queryKey ? keyName[v.queryKey] : query.match(/responsive_(\w+)\(/)[1];
    calls.push(name);
    const uid = v.userId || v.queryParams?.userId;
    const role = /ssigned/.test(name) ? 'assignee' : 'reporter';
    if (name in PERSON_QUERIES) return { data: { customQuery: conn((person[name] || []).map(x => ({ columns: [col('p', typeof x === 'string' ? page(corpus.pages.find(p => p.ref === x)) : x)] }))) } };
    if (name === 'connectorDocuments') return { data: { customQuery: conn([]) } };
    if (name in FORM_QUERIES) return { data: { customQuery: conn([]) } };
    // Mail walks (src/retrieval/mail.js): rows from mail[name][issueAri], none by default.
    if (name in MAIL_QUERIES) return { data: { customQuery: conn((mail[name]?.[v.queryParams.issueAri] || []).map(n => ({ columns: [col('m', n)] }))) } };
    if (name.startsWith('atlassianUser')) return { data: { [name]: conn(items(role, uid).map(item)) } };
    const pairs = field => items(role, uid).flatMap(w => corpus.pages.filter(p => p[field].includes(w.ref)).map(p => [w, p]));
    if (/LinkingPages$/.test(name)) return { data: { customQuery: conn(pairs('linksFrom').map(([w, p]) => ({ columns: [col('i', item(w)), col('p', page(p))] }))) } };
    if (/RemoteLinks$/.test(name)) return { data: { customQuery: conn(pairs('remoteLinkFrom').map(([w, p]) => ({ columns: [col('i', item(w)), col('r', { id: `r${w.ref}${p.ref}`, title: 'x', webUrl: page(p).webUrl })] }))) } };
    if (name === 'pageByAri') {
      const p = corpus.pages.find(x => pageId(x.ref) === v.queryParams.pageAri.split('/').pop());
      return { data: { customQuery: conn([{ columns: [col('p', page(p))] }]) } };
    }
    throw new Error(`unexpected ${name}`);
  };
  return { fn, calls, acct, refOf: id => corpus.pages[Number(id) - 1001].ref };
}

