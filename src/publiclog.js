// The public log page's own function (manifest: public-resolver). Logged-out visitors can run it, so it
// has three definitions: publicLog, which takes no input, checkFile, whose only input is a 64-character
// hex SHA-256 (anything else reads nothing), and dueDay, whose only input is one calendar date. It never shares the clerk's resolver in src/index.js, and
// reads Forge storage only. Anonymous visitors can't make user-context API calls, and Forge storage works for
// them. The rows were built by whitelist at send time (src/ledger/publiclog.js).
import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { PUBLIC_ON, PUBLIC_ROWS, PUBLIC_EXHIBIT, scorecard } from './ledger/publiclog.js';
import { NO_MATCH, isHash, findMatch } from './match/match.js';
import { dueDay } from './statewide/dueday.js';
import { localDate } from './ledger/copy.js';
import { scrubAll, nameScrubber, publicCoverage, publicLetter } from './ledger/exhibit.js';
import CORPUS from './seed/corpus.json';

import { jurisdiction, DEFAULT_JURISDICTION } from './clock/engine.js';
import { SITE_JURISDICTION_KEY } from './clock/law.js';

const resolver = new Resolver();

// The exhibit (src/ledger/exhibit.js) is one seeded request, returned with the rows only while the log is on.
// The scorecard is computed from the same rows returned here, so the line and the table agree.
// The stored exhibit goes through the name scrub again on the way out, so one sent before every line was
// scrubbed (the coverage box, Dec 7) loses the real name without a new send. The corpus people stay, as at send.
const FICTIONAL = [...CORPUS.custodians, ...CORPUS.workItems.flatMap(w => [w.assignee, w.reporter])];
resolver.define('publicLog', async () => {
  const [on, rows, seed, exhibit] = await Promise.all([kvs.get(PUBLIC_ON), kvs.get(PUBLIC_ROWS), kvs.get('seed:state'), kvs.get(PUBLIC_EXHIBIT)]); // seed key as in src/seed/seeder.js
  const shown = on ? rows || [] : [];
  const site = (await kvs.get(SITE_JURISDICTION_KEY)) || DEFAULT_JURISDICTION;
  return { on: !!on, jurisdiction: jurisdiction(site).id, rows: shown, scorecard: scorecard(shown), demo: !!seed, exhibit: on && exhibit ? scrubAll({ ...exhibit, letter: publicLetter(exhibit.letter), coverage: publicCoverage(exhibit.coverage || []) }, nameScrubber(seed, FICTIONAL)) : null };
});

// "Does this file match?": the visitor's browser hashed the file; only the hash arrives. Answers
// { match: false } or { match: true, key, repliedOn } from the log rows (src/match/match.js).
// Kept simple: no rate limit. An anonymous visitor has no id to count by, so a shared counter would let one
// visitor lock everyone out, and the answer holds nothing the log doesn't show. Each check reads one KV
// key per log row; past a few hundred rows, store sha256 -> row at send and read one key instead.
resolver.define('checkFile', async ({ payload }) => {
  const hash = payload?.sha256;
  if (!isHash(hash) || !(await kvs.get(PUBLIC_ON))) return NO_MATCH;
  const rows = (await kvs.get(PUBLIC_ROWS)) || [];
  const ledgers = await Promise.all(rows.map(r => kvs.get(`ledger:${r.key}`))); // key as in src/index.js ledgerKey
  return findMatch(hash, rows, ledgers);
});

// "Pick the day you sent a request": the only input is one calendar date, checked in dueDay; anything else gets
// the range line. Reads nothing and stores nothing. Today is the date in Frankfort.
resolver.define('dueDay', ({ payload }) => dueDay(payload?.sent, localDate(new Date().toISOString())));

export const handler = resolver.getDefinitions();
