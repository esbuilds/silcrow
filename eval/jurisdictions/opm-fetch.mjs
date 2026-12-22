// OPM's federal holiday schedules for 2024 to 2027, the official calendar the federal clock's holiday table is tested
// against (test/jurisdiction-clocks.test.js). node eval/jurisdictions/opm-fetch.mjs -> eval/jurisdictions/opm-federal-holidays.json
import { writeFileSync } from 'node:fs';
import { htmlText, normalize } from './verify.mjs';
const URL_ = 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/';
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const r = await fetch(URL_, { headers: UA });
if (!r.ok) throw new Error(`OPM ${r.status}`);
const text = normalize(htmlText(await r.text()));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const years = {};
for (const y of [2024, 2025, 2026, 2027]) {
  const start = text.indexOf(`${y} Holiday Schedule`), end = text.indexOf(' * This holiday', start);
  const table = text.slice(start, end);
  years[y] = { table, days: [...table.matchAll(/(?:Monday|Tuesday|Wednesday|Thursday|Friday), (\w+) (\d{2}) (?:\*+ )?(.+?)(?= (?:Monday|Tuesday|Wednesday|Thursday|Friday),|$)/g)]
    .map(m => ({ date: `${y}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2]}`, name: m[3].trim() })) };
}
writeFileSync(new URL('opm-federal-holidays.json', import.meta.url), JSON.stringify({ source: URL_, fetched: new Date().toISOString(), years }, null, 2) + '\n');
for (const [y, v] of Object.entries(years)) console.log(y, v.days.length, v.days.map(d => d.date.slice(5)).join(' '));
