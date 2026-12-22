// G6, the machine-readable final gate (review G6): one JSON file saying whether, on production, the persisted and curated
// Teamwork Graph queries ran, the MCP server has its 10 tools, the resolve validator is on, and an unauthorized decision
// is refused. Reads the video site through the judge browser's session (tools/judge-browser, CDP 9333); writes nothing there.
//   node eval/gate/g6.mjs <version> <REC-n>   REC-n: a request sent on that version after a graph search
//   -> eval/results/<date>-gate-<version>.json, and exit 1 if any check fails
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { QUERY_KEYS } from '../../src/graph/keys.js';

const SITE = process.env.SILCROW_SITE || 'https://one-atlas-zize.atlassian.net'; // another site: SILCROW_SITE=<site URL> SILCROW_CDP=<judge browser port>
const APP = 'a0699bfb-8fb1-490e-a831-baca3c72cc20', PRODUCTION = '887a8d59-ed1a-42ed-9f87-790a144ce928';
const [version, key] = process.argv.slice(2);
if (!version || !/^REC-\d+$/.test(key || '')) { console.error('usage: node eval/gate/g6.mjs <version> <REC-n>'); process.exit(2); }
const root = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const CURATED = Object.values(JSON.parse(read('src/retrieval/run.js').match(/const CURATED = (\{[^}]*\})/)[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"')));

// The production site, as the judge account: the request's sent search record page, and the REC workflow.
const judge = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.SILCROW_CDP || 9333}`);
const state = await judge.contexts()[0].storageState();
await judge.close(); // disconnect only
const browser = await chromium.launch();
let site;
try {
  const page = await (await browser.newContext({ storageState: state })).newPage();
  await page.goto(`${SITE}/jira`, { waitUntil: 'domcontentloaded' });
  site = await page.evaluate(async key => {
    const j = async (u, o) => { const r = await fetch(u, { headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, ...o }); return r.ok ? r.json() : { status: r.status }; };
    const issue = await j(`/rest/api/3/issue/${key}?fields=issuetype,project,comment,status`);
    // The letter links the search declaration; the search record page sits beside it in the same space.
    const declId = JSON.stringify(issue.fields?.comment || {}).match(/pages\/(\d+)/)?.[1];
    const decl = declId ? await j(`/wiki/api/v2/pages/${declId}`) : null;
    const list = decl?.spaceId ? await j(`/wiki/api/v2/spaces/${decl.spaceId}/pages?sort=-created-date&limit=100`) : null;
    const lp = (list?.results || []).find(p => p.title.startsWith(`Search record ${key},`));
    const body = lp ? await j(`/wiki/api/v2/pages/${lp.id}?body-format=storage`) : null;
    const wf = await j('/rest/api/3/workflows', { method: 'POST', body: JSON.stringify({ projectAndIssueTypes: [{ projectId: issue.fields?.project?.id, issueTypeId: issue.fields?.issuetype?.id }] }) });
    return { status: issue.fields?.status?.name, logPage: lp ? { id: lp.id, title: lp.title } : null, html: body?.body?.storage?.value || '', workflows: wf.workflows || [] };
  }, key);
} finally { await browser.close(); }

// 1. Queries: the "Searches run" table on the search record page (src/ledger/logpage.js): When, ms, Query, Custodian, Params, Rows, Errors.
const cells = tr => [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1].replace(/<[^>]+>/g, '').trim());
const table = (site.html.split(/<table/).find(t => /Custodian/.test(t) && /Params/.test(t)) || '');
const runs = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => cells(m[1])).filter(c => c.length === 7).map(([at, ms, query, custodian, , rows, errors]) => ({ at, ms: Number(ms), query, custodian, rows: Number(rows), errors }));
// A refused or rate-limited query is retried (1, 2 and 4 s), and each try is a row. A query passes when its last row,
// for each custodian, has no error; the earlier failed tries are listed as retried.
const family = names => {
  const r = runs.filter(x => names.includes(x.query));
  const last = new Map(r.map(x => [`${x.query}|${x.custodian}`, x]));
  return { ran: r.length, distinct: [...new Set(r.map(x => x.query))], rows: [...last.values()].reduce((n, x) => n + (x.rows || 0), 0),
    errors: [...last.values()].filter(x => x.errors).map(x => `${x.query}: ${x.errors}`),
    retried: r.filter(x => x.errors && last.get(`${x.query}|${x.custodian}`) !== x).map(x => `${x.query} (${x.errors.split(',')[0]})`) };
};
const persisted = family(Object.keys(QUERY_KEYS)), curated = family(CURATED);
const queries = { ok: !!site.logPage && persisted.ran > 0 && curated.ran > 0 && !persisted.errors.length && !curated.errors.length, logPage: site.logPage, persisted, curated, other: runs.filter(x => !QUERY_KEYS[x.query] && !CURATED.includes(x.query)).map(x => x.query) };

// 2. MCP tools: the rovo:mcp server's tool list in the manifest this version was deployed from.
const mcpBlock = read('manifest.yml').split(/^  rovo:mcp:$/m)[1]?.split(/^  \S/m)[0] || '';
const tools = [...(mcpBlock.split(/^\s+tools:$/m)[1] || '').matchAll(/^\s+- ([a-z-]+)$/gm)].map(m => m[1]);
const mcpTools = { ok: tools.length === 10, count: tools.length, names: tools, source: 'manifest.yml rovo:mcp responsive-mcp' };

// 3. Validator: Silcrow's resolve check on the REC workflow, as Jira lists it, for the production environment.
const ext = `ari:cloud:ecosystem::extension/${APP}/${PRODUCTION}/static/responsive-validator`;
const on = site.workflows.flatMap(w => (w.transitions || []).filter(t => (t.validators || []).some(v => v.parameters?.key === ext && !v.parameters?.disabled)).map(t => ({ workflow: w.name, transition: t.name })));
const validator = { ok: on.length > 0, on, extension: ext };

// 4. Unauthorized decision refused: no live account on the site lacks Resolve issues, so the check is the test suite's,
// run here (a fake Jira answers for a clerk with the permission and a viewer without it; src/authz.js).
let tap = '';
try { tap = execFileSync(process.execPath, ['--test', '--test-reporter=tap', 'test/authz.test.js'], { cwd: root, encoding: 'utf8' }); } catch (e) { tap = e.stdout || ''; }
const n = k => Number(tap.match(new RegExp(`^# ${k} (\\d+)$`, 'm'))?.[1] ?? NaN);
const refused = { ok: n('pass') > 0 && n('fail') === 0, how: 'test/authz.test.js: a resolver call without Resolve issues on the request gets { error } and never reaches the handler', tests: n('tests'), pass: n('pass'), fail: n('fail'), live: 'not run: no account on the site lacks Resolve issues' };

const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const result = { gate: 'G6', at: new Date().toISOString(), version, commit, site: SITE, request: { key, status: site.status }, checks: { queries, mcpTools, validator, unauthorizedDecisionRefused: refused } };
result.ok = Object.values(result.checks).every(c => c.ok);
const out = new URL(`eval/results/${result.at.slice(0, 10)}-gate-${version}.json`, root);
writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
console.log(`G6 ${result.ok ? 'PASS' : 'FAIL'}: ${Object.entries(result.checks).map(([k, c]) => `${k} ${c.ok ? 'ok' : 'FAIL'}`).join(', ')} -> ${out.pathname}`);
process.exit(result.ok ? 0 : 1);
