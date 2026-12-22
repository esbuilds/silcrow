// "Does this file match?" (src/frontend/filecheck.jsx, src/match/entry.js). The visitor's browser hashes
// the file and sends only the SHA-256. The answer is { match: false } or { match: true, key, repliedOn },
// taken from the public log row, so it names only what the log already shows. Pure, apart from atob and
// crypto.subtle, which browsers and Node 22 both have.

export const NO_MATCH = Object.freeze({ match: false });
export const isHash = h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);

// UI Kit's FilePicker hands over { data, name, size, type } with data as a string. Its docs don't say
// whether data is plain base64 or a data URL, so both are read. A length that disagrees with size means
// the string wasn't what we thought, and the file isn't checked (null).
export function fileBytes(file) {
  try {
    const bin = atob(String(file?.data ?? '').replace(/^data:[^,]*,/, ''));
    return bin.length === file.size ? Uint8Array.from(bin, c => c.charCodeAt(0)) : null;
  } catch { return null; }
}

export async function hashHex(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, b => b.toString(16).padStart(2, '0')).join('');
}

// rows: the public log rows (src/ledger/publiclog.js), newest first. ledgers: the stored ledger of each
// row, same order. Only requests in the public log count, and the files are the ones each sent reply
// carried (ledger.responded.files, sha256 of the bytes as uploaded, src/forge.js uploadReleased).
export function findMatch(hash, rows, ledgers) {
  if (!isHash(hash)) return NO_MATCH;
  const i = ledgers.findIndex(l => (l?.responded?.files || []).some(f => f.sha256 === hash));
  return i < 0 || !rows[i] ? NO_MATCH : { match: true, key: rows[i].key, repliedOn: rows[i].answered };
}
