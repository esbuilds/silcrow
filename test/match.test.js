import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { NO_MATCH, isHash, fileBytes, hashHex, findMatch } from '../src/match/match.js';
import { multipartBody } from '../src/ledger/letter.js';
import { sha256 } from '../src/ledger/verify.js';
import { checkerMatch } from '../src/ledger/copy.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PAGE = '<h1>Budget memo, “final” draft</h1><p>Café fund: $1,200 & more. 日本</p>';
const PDF = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff, 0x80, 0x0d, 0x0a, 0x7f]);

// The bytes multipartBody puts on the wire for each file, between its part headers and the \r\n delimiter.
const onWire = (file, boundary = 'b0') => {
  const body = multipartBody([file], boundary);
  const start = body.indexOf('\r\n\r\n') + 4;
  return body.subarray(start, body.lastIndexOf(Buffer.from(`\r\n--${boundary}--`)));
};

test('a released file hashed in the browser gives the SHA-256 the app stored at send', async () => {
  for (const [file, stored] of [
    [{ name: 'memo.html', content: PAGE }, sha256(PAGE)], // a page: uploadReleased hashes the string, sent as UTF-8
    [{ name: 'scan.pdf', content: PDF, type: 'application/pdf' }, sha256(PDF)], // a custodian's file, byte for byte
  ]) {
    const bytes = onWire(file);
    assert.equal(sha256(bytes), stored, `${file.name}: the uploaded bytes hash to the stored value`);
    const b64 = bytes.toString('base64');
    for (const data of [b64, `data:application/octet-stream;base64,${b64}`]) {
      const picked = fileBytes({ data, name: file.name, size: bytes.length, type: '' });
      assert.equal(await hashHex(picked), stored, `${file.name}: WebCrypto over the picked file matches`);
    }
  }
});

test('fileBytes refuses a string it cannot read as the file', () => {
  assert.equal(fileBytes({ data: Buffer.from('abc').toString('base64'), size: 4 }), null);
  assert.equal(fileBytes({ data: 'not base64 at all!', size: 3 }), null);
  assert.equal(fileBytes(null), null);
});

const rows = [
  { key: 'REC-9', received: '2026-11-10', due: '2026-11-17', answered: '2026-11-20', delayed: false, counts: {}, exemptions: [], hash: 'a'.repeat(16) },
  { key: 'REC-4', received: '2026-11-03', due: '2026-11-10', answered: '2026-11-14', delayed: false, counts: {}, exemptions: [], hash: 'b'.repeat(16) },
];
const H1 = sha256('first'), H2 = sha256('second'), OLD = sha256('never sent');
const ledgers = [
  { requestKey: 'REC-9', requester: 'Pat Doe', responded: { at: '2026-11-20T15:00:00Z', files: [{ pageAri: 'ari:x:page/1', name: 'Secret title.html', sha256: H2 }] } },
  { requestKey: 'REC-4', scope: { custodians: [{ name: 'Cassi Owens' }] }, responded: { at: '2026-11-14T15:00:00Z', files: [{ pageAri: 'ari:x:page/2', name: 'Payroll.pdf', sha256: H1 }] }, records: { x: { candidate: { title: 'Payroll' } } } },
];

test('a match names only the request key and the reply date from the log row', () => {
  assert.deepEqual(findMatch(H1, rows, ledgers), { match: true, key: 'REC-4', repliedOn: '2026-11-14' });
  assert.deepEqual(findMatch(H2, rows, ledgers), { match: true, key: 'REC-9', repliedOn: '2026-11-20' });
  assert.deepEqual(findMatch(OLD, rows, ledgers), NO_MATCH);
  assert.deepEqual(findMatch(H1, [], []), NO_MATCH, 'not in the log, not matched');
  assert.deepEqual(findMatch(H1, rows, [null, { requestKey: 'REC-4' }]), NO_MATCH, 'a ledger never sent, or gone');
  assert.equal(checkerMatch('2026-11-14', 'REC-4'), 'This file matches one released on Nov 14, 2026, in answer to REC-4.');
});

test('fuzz: 1,000 random hashes and malformed inputs never return more than match, key and repliedOn', () => {
  const bad = [undefined, null, '', 0, 1, true, {}, [], [H1], { sha256: H1 }, H1.toUpperCase(), H1.slice(1), `${H1}0`, ` ${H1}`,
    `${H1}\n`, H1.replace(/.$/, 'g'), 'z'.repeat(64), '0x' + H1.slice(2), H1 + H2, '../ledger:REC-4', "' OR 1=1", '%'.repeat(64)];
  const inputs = [...Array.from({ length: 1000 }, () => randomBytes(32).toString('hex')), ...bad, H1, H2];
  let matched = 0;
  for (const h of inputs) {
    const r = findMatch(h, rows, ledgers);
    const keys = Object.keys(r).sort();
    if (r.match) {
      matched++;
      assert.deepEqual(keys, ['key', 'match', 'repliedOn']);
      assert.ok(rows.some(row => row.key === r.key && row.answered === r.repliedOn));
    } else assert.deepEqual(keys, ['match']);
    assert.ok(!/Payroll|Secret|Cassi|Pat Doe|pageAri|ari:/.test(JSON.stringify(r)));
    if (!isHash(h)) assert.equal(r.match, false);
  }
  assert.equal(matched, 2, 'only the two stored hashes match');
});

test('checkFile reads storage only, takes one hash, and answers through findMatch', () => {
  const src = read('src/publiclog.js');
  assert.ok(!/@forge\/api|forge\.js|asUser|requestJira|requestConfluence|requestTeamworkGraph|kvs\.set|kvs\.delete/.test(src));
  assert.match(src, /if \(!isHash\(hash\) \|\| !\(await kvs\.get\(PUBLIC_ON\)\)\) return NO_MATCH;/);
  assert.match(src, /return findMatch\(hash, rows, ledgers\);/);
  assert.match(src, /resolver\.define\('checkFile', async \(\{ payload \}\) => \{\n  const hash = payload\?\.sha256;\n/);
});

test('the checker view sends the hash and never the file', () => {
  const jsx = read('src/frontend/publiclog.jsx');
  assert.match(jsx, /invoke\('checkFile', \{ sha256 \}\)/);
  assert.ok(!/invoke\([^)]*\b(f|files|bytes|data)\b/.test(jsx));
});
