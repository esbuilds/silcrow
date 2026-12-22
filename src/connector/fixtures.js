// Three fictional closed records requests from a made-up legacy system. The spike loads these only.
// No real archive data goes through this file.
export const FIXTURE_SOURCE = 'legacy-archive-spike';

export const CLOSED_REQUESTS = [
  {
    id: 'ARC-0001',
    title: 'Fictional request: 2019 route change memos',
    text: 'Fictional closed request. Requester asked for memos about a 2019 bus route change.',
    received: '2019-03-04T14:10:00Z',
    closed: '2019-03-29T16:45:00Z',
  },
  {
    id: 'ARC-0002',
    title: 'Fictional request: contractor invoices, FY2020',
    text: 'Fictional closed request. Requester asked for invoices from one contractor in fiscal year 2020.',
    received: '2020-07-13T09:30:00Z',
    closed: '2020-08-05T12:00:00Z',
  },
  {
    id: 'ARC-0003',
    title: 'Fictional request: parks board email, spring 2021',
    text: 'Fictional closed request. Requester asked for board email about park closures in spring 2021.',
    received: '2021-02-22T17:05:00Z',
    closed: '2021-03-18T10:20:00Z',
  },
];

// Records from the agency's older signal records system, each kept by a demo custodian. The connector sets
// createdBy to the site person the setup page mapped that custodian to, so the graph links person and record
// (atlassian_user_created_documents) and the panel's search finds them through the custodian.
export const CUSTODIAN_RECORDS = [
  {
    id: 'SIG-2026-0412',
    custodian: 'Cassi Owens',
    title: 'Fictional record: signal timing sheet, Main and 5th, October 2026',
    text: 'Fictional record from the older signal records system. Cycle length at Main and 5th changed from 120 to 90 seconds.',
    received: '2026-10-06T15:00:00Z',
    closed: '2026-10-06T15:00:00Z',
  },
  {
    id: 'SIG-2026-0431',
    custodian: 'Cassi Owens',
    title: 'Fictional record: signal complaint log export, Main corridor, fall 2026',
    text: 'Fictional record from the older signal records system. Complaints about long reds on the Main corridor, September to November 2026.',
    received: '2026-09-15T14:00:00Z',
    closed: '2026-11-02T16:00:00Z',
  },
];

// Fictional mail from the agency's mail archive (card S1). One conversation per thread, one message each here. Each
// thread names the corpus work item it is about (src/seed/corpus.json ref); the connector turns that into the key
// the setup page's seed gave it on this site (seed:state map.items) and sends it as an issueIdOrKeys association, so
// the graph links the conversation and its message to that work item. createdBy is the custodian's site account.
// A message's first line is its subject; the app shows it as the record's title. Dates sit inside the sample
// request's range (Sep 2026 to Feb 2027). Two answer the sample request (W11, W12); the third doesn't (W13).
export const MAIL_SOURCE = 'mail archive (fictional)';
export const MAIL_THREADS = [
  {
    id: 'MAIL-2026-0303', custodian: 'Cassi Owens', workItem: 'W11', title: 'Main corridor retiming',
    messages: [{ id: 'MAIL-2026-0303-1', at: '2026-10-05T16:20:00Z', text: 'RE: Main corridor retiming\nFictional email. Agreed: the Main Street corridor cycle goes from 120 to 90 seconds on the next controller visit, starting with 5th and Main, which still backs up at 5 pm.' }],
  },
  {
    id: 'MAIL-2026-0921', custodian: 'Cassi Owens', workItem: 'W12', title: 'Long red at 5th and Main',
    messages: [{ id: 'MAIL-2026-0921-1', at: '2026-10-02T15:45:00Z', text: 'Long red at 5th and Main\nFictional email. More resident complaints about the long red at 5th and Main. Cycle adjusted this morning; the reply to the residents waits for the director.' }],
  },
  {
    id: 'MAIL-2026-1103', custodian: 'Cassi Owens', workItem: 'W13', title: 'Controller firmware window',
    messages: [{ id: 'MAIL-2026-1103-1', at: '2026-11-03T10:30:00Z', text: 'Controller firmware window\nFictional email. Can we load firmware 4.2 on the controllers Thursday night? Security fixes only.' }],
  },
];
// Messages an earlier build loaded and this one doesn't: deleted on every connection change, so the development site's copies go.
export const RETIRED_MESSAGES = ['MAIL-2026-0303-2', 'MAIL-2026-0303-3', 'MAIL-2026-0921-2'];
