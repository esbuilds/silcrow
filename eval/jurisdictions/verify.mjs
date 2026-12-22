// Checks each jurisdiction rule's quoted sentence against the official text, word for word, and writes the result
// into src/clock/jurisdictions/<id>.json. A rule is verified only when every URL it lists was fetched and contains
// the quote; anything else leaves it unverified, and the engine then builds no clock for that jurisdiction.
//
//   node eval/jurisdictions/verify.mjs                 every jurisdiction file
//   node eval/jurisdictions/verify.mjs ky us-federal   only these
//   node eval/jurisdictions/verify.mjs --csv rows.csv  add or replace rules from CSV rows first
//        (columns: jurisdiction,rule,citation,url,quote; several URLs separated by " | "), then check them
//
// Appends one line per rule and URL to eval/jurisdictions/verify-log.jsonl and regenerates
// src/clock/jurisdictions/index.js (the app imports that file; test/jurisdictions.test.js checks it matches).
// Matching ignores only typography: curly quotes, dash forms, soft hyphens, runs of whitespace, and whitespace
// before closing punctuation or between ")(" or before "'s" (Cornell's links leave "order ;", "(1) (A)" and "agency 's"). Needs pdftotext
// (poppler) for statutes served as PDF.
import { readFileSync, writeFileSync, readdirSync, appendFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync, crc32 } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url);
const DIR = new URL('src/clock/jurisdictions/', ROOT);
const LOG = new URL('eval/jurisdictions/verify-log.jsonl', ROOT);
// Some official sites refuse a client without a browser User-Agent (ag.ky.gov, law.cornell.edu).
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };

export const normalize = s => s.normalize('NFKC')
  .replace(/[‘’‛′]/g, "'").replace(/[“”‟″]/g, '"')
  .replace(/­/g, '').replace(/[‐-―−]|--/g, '-').replace(/\s*-\s*/g, '-')
  .replace(/\s+/g, ' ').replace(/ ([;:,.)\]])/g, '$1').replace(/([(\[]) /g, '$1').replace(/\) \(/g, ')(').replace(/ '(?=s\b)/g, "'").trim();

// Characters 128 to 159 mean their windows-1252 forms, as browsers read them (HTML spec), whether they come from
// a byte or a numeric reference: Oregon's ORS pages carry the apostrophe as 0x92. Node's TextDecoder reads windows-1252
// as Latin-1 for this range, so the table is explicit.
const W1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const c1 = s => s.replace(/[\u0080-\u009f]/g, c => W1252[c.charCodeAt(0) - 128]);
const cp = n => c1(String.fromCodePoint(n));
export const htmlText = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => cp(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => cp(parseInt(n, 16)))
  .replace(/&[lr]squo;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&[mn]dash;/g, '-').replace(/&sect;/g, '§');

// A page saved by eval/jurisdictions/render.mjs (a headless browser's rendering of a script-only statute site), keyed by URL.
export const renderedPath = url => new URL(`rendered/${new URL(url).host}-${createHash('sha256').update(url).digest('hex').slice(0, 12)}.json`, import.meta.url);

// California's code site shows every client a Cloudflare challenge, but the Legislature also publishes the codes as an
// official bulk download, downloads.leginfo.legislature.ca.gov/pubinfo_<year>.zip. A rule URL <zip>#<CODE>/<section>
// (GOV/7922.535) names one section in it. Only LAW_SECTION_TBL.dat and that section's .lob file are extracted.
function sectionRow(dat, code, section) {
  const sec = section.endsWith('.') ? section : `${section}.`;
  // Tab-separated, fields in backticks: 1 law_code, 2 section_num, 14 the .lob file holding the text, 15 active_flg.
  const row = dat.split('\n').map(l => l.split('\t').map(f => f.replace(/^`|`$/g, '')))
    .find(f => f[1] === code && f[2] === sec && f[15] === 'Y');
  if (!row) throw new Error(`${code} ${section} is not an active section in LAW_SECTION_TBL.dat`);
  return row;
}
export function zipSection(zipFile, code, section) {
  const unzip = member => execFileSync('unzip', ['-p', zipFile, member], { maxBuffer: 1 << 30 }).toString('utf8');
  const member = sectionRow(unzip('LAW_SECTION_TBL.dat'), code, section)[14];
  return { member, text: htmlText(unzip(member)) };
}

// An archive runs to 1.3 GB, so it's never downloaded whole: the zip's own index and the two members are read by byte
// range, and each member is checked against the index's CRC-32.
export async function openZip(zipUrl) {
  const head = await fetch(zipUrl, { method: 'HEAD', headers: UA });
  if (!head.ok) throw new Error(`HTTP ${head.status}`);
  const size = Number(head.headers.get('content-length'));
  const range = async (from, to) => {
    const r = await fetch(zipUrl, { headers: { ...UA, range: `bytes=${from}-${to}` } });
    if (r.status !== 206) throw new Error(`HTTP ${r.status} for a byte range`);
    return Buffer.from(await r.arrayBuffer());
  };
  const tail = await range(Math.max(0, size - 65600), size - 1), end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('no zip index');
  const at = tail.readUInt32LE(end + 16), index = await range(at, at + tail.readUInt32LE(end + 12) - 1), members = new Map();
  for (let p = 0; p + 46 <= index.length && index.readUInt32LE(p) === 0x02014b50;) {
    const nameLen = index.readUInt16LE(p + 28), name = index.toString('utf8', p + 46, p + 46 + nameLen);
    if (name.startsWith('LAW_SECTION_TBL')) members.set(name, { method: index.readUInt16LE(p + 10), crc: index.readUInt32LE(p + 16), packed: index.readUInt32LE(p + 20), at: index.readUInt32LE(p + 42) });
    p += 46 + nameLen + index.readUInt16LE(p + 30) + index.readUInt16LE(p + 32);
  }
  const read = async name => {
    const m = members.get(name);
    if (!m) throw new Error(`${name} is not in the zip`);
    const local = await range(m.at, m.at + 29), from = m.at + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
    const raw = await range(from, from + m.packed - 1), buf = m.method === 8 ? inflateRawSync(raw) : raw;
    if (crc32(buf) !== m.crc) throw new Error(`${name}: CRC mismatch`);
    return buf;
  };
  return { fetchedAt: new Date().toISOString(), zipBytes: size, zipModified: head.headers.get('last-modified'), read, dat: (await read('LAW_SECTION_TBL.dat')).toString('utf8') };
}

const zips = new Map();
export async function fetchZipSection(url) {
  const [zipUrl, sel] = url.split('#'), [code, section] = sel.split('/');
  if (!zips.has(zipUrl)) zips.set(zipUrl, await openZip(zipUrl));
  const z = zips.get(zipUrl), row = sectionRow(z.dat, code, section), buf = await z.read(row[14]);
  const saved = { url, zipUrl, fetchedAt: z.fetchedAt, zipBytes: z.zipBytes, zipModified: z.zipModified, member: row[14], memberSha256: createHash('sha256').update(buf).digest('hex'), effective: row[6], text: htmlText(buf.toString('utf8')) };
  writeFileSync(renderedPath(url), JSON.stringify(saved, null, 1) + '\n');
  return saved;
}

const cache = new Map();
async function fetchText(url) {
  if (cache.has(url)) return cache.get(url);
  // A section from an official zip is saved on first read, and checked against that copy after: the log names the
  // zip URL, its fetch time and the SHA-256 of the section's file (of the whole zip, for one saved before Dec 17, 2026).
  if (/\.zip#/.test(url)) {
    const r = existsSync(renderedPath(url)) ? JSON.parse(readFileSync(renderedPath(url), 'utf8')) : await fetchZipSection(url);
    const out = { text: normalize(r.text), sha256: r.zipSha256 || r.memberSha256, zip: r.fetchedAt };
    cache.set(url, out);
    return out;
  }
  // When a rendered copy exists, the quote is checked against it: the log names it, with its fetch time and hash.
  if (existsSync(renderedPath(url))) {
    const r = JSON.parse(readFileSync(renderedPath(url), 'utf8'));
    const out = { text: normalize(r.text), sha256: r.htmlSha256, rendered: r.fetchedAt };
    cache.set(url, out);
    return out;
  }
  const r = await fetch(url, { headers: UA, redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  let text;
  if (buf.subarray(0, 5).toString() === '%PDF-') {
    const dir = mkdtempSync(join(tmpdir(), 'verify-'));
    writeFileSync(join(dir, 'a.pdf'), buf);
    text = execFileSync('pdftotext', ['-layout', join(dir, 'a.pdf'), '-'], { encoding: 'utf8', maxBuffer: 1 << 30 });
  } else {
    // The page's declared charset (header, else <meta>), UTF-8 when none: Oregon serves ORS as windows-1252.
    const cs = (r.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i)?.[1]
      || buf.subarray(0, 4096).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || 'utf-8';
    let dec; try { dec = new TextDecoder(cs); } catch { dec = new TextDecoder('utf-8'); }
    text = htmlText(c1(dec.decode(buf)));
  }
  const out = { text: normalize(text), sha256: createHash('sha256').update(buf).digest('hex') };
  cache.set(url, out);
  return out;
}

// Minimal CSV: quoted fields with doubled quotes, commas inside quotes.
export function parseCsv(src) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(Boolean));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])));
}

export function writeIndex() {
  const all = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
    .map(f => JSON.parse(readFileSync(new URL(f, DIR), 'utf8')));
  const body = all.map(j => `  ${JSON.stringify(j.id)}: ${JSON.stringify(j)},`).join('\n');
  writeFileSync(new URL('index.js', DIR), `// Generated by eval/jurisdictions/verify.mjs from the .json files beside it. Don't edit; rerun the script.\nexport default {\n${body}\n};\n`);
}

async function main(argv) {
  const csvAt = argv.indexOf('--csv');
  const files = new Map(readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), new URL(f, DIR)]));
  const data = new Map([...files].map(([id, u]) => [id, JSON.parse(readFileSync(u, 'utf8'))]));
  let only = argv.filter((a, i) => !a.startsWith('--') && !(csvAt >= 0 && i === csvAt + 1));
  if (csvAt >= 0) {
    const rows = parseCsv(readFileSync(argv[csvAt + 1], 'utf8'));
    for (const r of rows) {
      const j = data.get(r.jurisdiction);
      if (!j) { console.log(`skip ${r.jurisdiction}/${r.rule}: no jurisdiction file`); continue; }
      const rule = { id: r.rule, citation: r.citation, quote: r.quote, urls: r.url.split(' | ').map(s => s.trim()).filter(Boolean), status: 'unverified', checked: null };
      j.rules = [...j.rules.filter(x => x.id !== r.rule), rule];
    }
    if (!only.length) only = [...new Set(rows.map(r => r.jurisdiction))];
  }
  const at = new Date().toISOString();
  for (const [id, j] of data) {
    if (only.length && !only.includes(id)) continue;
    for (const rule of [...j.rules, ...(j.versions || []).flatMap(v => v.rules)]) {
      const results = [];
      for (const url of rule.urls) {
        let res;
        try { const { text, sha256, rendered, zip } = await fetchText(url); res = { url, found: text.includes(normalize(rule.quote)), sha256, ...(rendered ? { rendered } : {}), ...(zip ? { zip } : {}) }; }
        catch (e) { res = { url, found: false, error: e.message }; }
        results.push(res);
        appendFileSync(LOG, JSON.stringify({ at, jurisdiction: id, rule: rule.id, citation: rule.citation, ...res }) + '\n');
      }
      rule.status = results.length && results.every(r => r.found) ? 'verified' : 'unverified';
      rule.checked = { at, results: results.map(({ url, found, error, sha256, rendered, zip }) => ({ url, found, ...(error ? { error } : { sha256 }), ...(rendered ? { rendered } : {}), ...(zip ? { zip } : {}) })) };
      console.log(`${rule.status.padEnd(10)} ${id} ${rule.id} (${rule.citation}) ${results.map(r => r.found ? 'found' : r.error || 'NOT FOUND').join(', ')}`);
    }
    writeFileSync(files.get(id), JSON.stringify(j, null, 2) + '\n');
  }
  writeIndex();
}

// Some official sites serve an incomplete certificate chain (cga.ct.gov, ilga.gov). The missing intermediates, each
// checked with openssl to chain to a system root, are in eval/jurisdictions/certs/. Run directly, the script restarts
// itself once with them added through NODE_EXTRA_CA_CERTS; certificate checking stays on.
function withCerts() {
  const dir = new URL('certs/', import.meta.url);
  let pems = [];
  try { pems = readdirSync(dir).filter(f => f.endsWith('.pem')).sort(); } catch { return false; }
  if (!pems.length || process.env.NODE_EXTRA_CA_CERTS) return false;
  const bundle = join(mkdtempSync(join(tmpdir(), 'verify-ca-')), 'extra.pem');
  writeFileSync(bundle, pems.map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n'));
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_EXTRA_CA_CERTS: bundle } });
  process.exit(r.status ?? 1);
}
if (import.meta.url === `file://${process.argv[1]}`) { withCerts(); await main(process.argv.slice(2)); }
