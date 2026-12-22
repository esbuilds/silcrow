# What Silcrow's hashes cover, and how to recompute them

A sent response carries two kinds of SHA-256 value. This file says exactly what goes into each, where each one is printed, and who can check it. It describes the app as it is (`src/ledger/verify.js`, `src/ledger/letter.js`, `src/ledger/state.js`); nothing here changes what the app hashes. Test vectors are in [`hash-vectors.json`](hash-vectors.json), and `test/hash-vectors.test.js` checks every one against the app's own functions on each `npm test`.

## 1. File fingerprints (the requester can check these)

**Input:** the exact bytes of one file attached to the request as a released record. A record the app builds (a Confluence page, a Jira work item with its comments, a redacted copy) is a text file, and its bytes are the UTF-8 encoding of the text the app built, as uploaded. A file a custodian handed over is hashed as the bytes received.

**Hash:** SHA-256 over those bytes, written as 64 lowercase hex characters. Nothing is normalized: a changed line ending or a trailing space gives a different value (see the CRLF and LF vectors).

**Where it's printed:**

- The response letter, one line per released file: `- <title> (attached as "<file name>"[, <where it came from>], SHA-256 <first 16 hex characters>)`.
- The search record page in Confluence, in full: `File sent: <file name>, SHA-256 <64 hex characters>.`
- The public log's "Does this file match?" box takes the full 64-character hash of a file the visitor picks; their browser computes it and only the hash is sent.

**Recompute it:** `shasum -a 256 <file>` (macOS, Linux), `Get-FileHash <file> -Algorithm SHA256` (Windows PowerShell; it prints uppercase, compare ignoring case), or open [verify.html](https://esbuilds.github.io/silcrow/verify.html) in any browser (source: `docs/verify.html`).

Sixteen hex characters is 64 bits. Finding a different file that matches a given 16-character prefix by chance takes around 2^64 tries; the full value is on the Confluence page and in the public log's file check.

## 2. The search record hash (the clerk and an auditor can check this)

**Input:** five fields of the stored search record (the ledger) and nothing else: `requestKey`, `received`, `scope`, `records`, `delay`. `records` holds each candidate record with the clerk's responsive and release decisions and notes. Search times, durations, who decided and when, and the sent-response details are left out, so rerunning a search that returns the same records gives the same hash. A record withheld with its title left out of the letter also holds `titlePhrases` in its decision, the phrases its title contains (since production 10.37.0). It's hashed like the rest of the decision. The rule below hasn't changed, and neither has the hash of any record sent before.

**Canonical text:** the five fields as an object, written out by this rule, applied recursively:

- An array: `[` then each element written out, comma separated, then `]`.
- An object: `{` then each key in sorted order (JavaScript's default sort, which is UTF-16 code unit order) as `"<key>":<value written out>`, comma separated, then `}`.
- Anything else: `JSON.stringify` of the value, with `undefined` and `null` both written as `null`. So a missing `delay` is written `"delay":null`, not left out.

No whitespace is added. For values that came from JSON this is the same text RFC 8785 (JSON Canonicalization Scheme) gives, since RFC 8785 also sorts keys by UTF-16 code units and serializes strings and numbers as ECMAScript does. It differs only in writing a key whose value is `undefined` as `null` where RFC 8785 has no `undefined`. The vectors include non-ASCII keys, numbers and booleans.

**Hash:** SHA-256 over the UTF-8 bytes of the canonical text, 64 lowercase hex characters. The code is the `canonical` and `ledgerHash` functions in `src/ledger/state.js`, nine lines.

**Where it's printed:**

- The last line of the response letter: `Search record <64 hex characters>`.
- The search record page in Confluence: `Search record hash (scope, records and decisions): <64 hex characters>`.
- The public log, which opens without signing in: the first 16 characters, in the request's row.
- The requester's status page: the first 16 characters.

**Who can check what:** a requester can't recompute this hash, because the stored record isn't public. What a requester can check is that the agency's signed-out public log shows the same characters that start the search record line near the end of their letter. The clerk's "Check the record" button recomputes it from the stored record and compares it with the value sent; anyone given an export of the record can do the same with the canonical rule above.

## 3. What the browser verifier does

[`verify.html`](verify.html) is one static file. Its Content-Security-Policy is `default-src 'none'`, so the browser itself refuses any network request from it. Paste the letter and add the downloaded files:

1. It reads every `(attached as "<name>" ..., SHA-256 <16 hex>)` from the letter, and the `Search record` line.
2. It computes SHA-256 of each added file with the browser's built-in `crypto.subtle.digest`.
3. For each file the letter names, it reports `match`, `match, different file name` (browsers rename repeat downloads, such as `name (1).html`), `DOES NOT MATCH` (a file with that name whose hash differs), or `not added`. Added files the letter doesn't name are listed too.
4. It shows the search record hash and its first 16 characters to compare with the public log row.

The parsing and comparison are in one `<script id="core">` block that `test/hash-vectors.test.js` runs under Node against the vectors and against a letter written by the app's own `renderLetter`.

## Limits

- A matching fingerprint shows the file is the one the agency hashed when it sent the response. It doesn't show the agency released every record it should have; that is what the search record and the public log are for.
- The letter prints 16 characters, not 64. See section 1 for what that means.
- The search record hash proves the stored record hasn't changed since the send, to anyone holding the record. The requester only sees its first 16 characters through the public log.
