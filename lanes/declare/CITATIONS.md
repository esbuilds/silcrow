# Search declaration: where each quote was checked

Checked Dec 15, 2026. Every quote in `AUTHORITIES` (src/ledger/declaration.js) was found word for word in the text of an official court or Attorney General source. No quote comes from a secondary site.

| Authority | Source fetched | SHA-256 of the file fetched |
|---|---|---|
| Reporters Committee for Freedom of the Press v. FBI, 877 F.3d 399 (D.C. Cir. 2017), the court's own words | https://media.cadc.uscourts.gov/opinions/docs/2017/12/17-5042.pdf (slip opinion, No. 17-5042, decided Dec. 15, 2017, Tatel, J.) | 279ee87d99c7da8488de54af5489584f5f6489b9d74183dcf71959620612c63b |
| Reporter cite 877 F.3d 399 | https://www.justice.gov/oip/reporters-comm-freedom-press-v-fbi-877-f3d-399-dc-cir-2017-tatel-j (DOJ Office of Information Policy) | page title, not hashed |
| Oglesby v. U.S. Department of the Army, 920 F.2d 57, 68 (D.C. Cir. 1990) | quoted in the 17-5042 slip opinion above; the 1990 opinion predates the D.C. Circuit's online archive | as above |
| Weisberg v. DOJ, 627 F.2d 365, 371 (D.C. Cir. 1980) | quoted in the 17-5042 slip opinion above | as above |
| Valencia-Lucena v. U.S. Coast Guard, 180 F.3d 321, 325 (D.C. Cir. 1999), the court's own words: "this court has required agencies to make more than perfunctory searches and, indeed, to follow through on obvious leads to discover requested documents" (citing Campbell, 164 F.3d at 28) | https://media.cadc.uscourts.gov/opinions/docs/1999/06/98-5041a.txt (No. 98-5041, decided June 25, 1999). The archive answers 200 with "Could not find the specified document" for wrong months, so check the body, not the status. | d49a062c47e835eec9b183651cdc4998741cb66329ee5d55cb4ca71b9e6a46fb |
| Vaughn v. Rosen, 484 F.2d 820 (D.C. Cir. 1973) | Named, not quoted, for the withholding index. No quote is used, so none was checked. | none |
| City of Fort Thomas v. Cincinnati Enquirer, 406 S.W.3d 842, 848 n.3 (Ky. 2013) | quoted in Kentucky AG decision 25-ORD-272, https://www.ag.ky.gov/Resources/orom/2025/25-ORD-272.pdf | 194f8b8f96bc724dbc85a7c00d31440d8c0837b3254545ab95b6fb56bf617a3a |

Reproduce:

```
curl -sSL -o 17-5042.pdf https://media.cadc.uscourts.gov/opinions/docs/2017/12/17-5042.pdf
pdftotext 17-5042.pdf - | tr -s ' \n' ' ' | grep -o "utterly silent.\{0,250\}"
pdftotext 17-5042.pdf - | tr -s ' \n' ' ' | grep -o "reasonably detailed affidavit, setting forth.\{0,160\}"
pdftotext 17-5042.pdf - | tr -s ' \n' ' ' | grep -o "denote which files.\{0,200\}"
curl -sSL -o 25-ORD-272.pdf https://www.ag.ky.gov/Resources/orom/2025/25-ORD-272.pdf
pdftotext 25-ORD-272.pdf - | tr -s ' \n' ' ' | grep -o "may also be called upon.\{0,120\}"
curl -sSL -o v.txt https://media.cadc.uscourts.gov/opinions/docs/1999/06/98-5041a.txt
tr -s ' \n' ' ' < v.txt | sed 's/- //g' | grep -o "follow through on obvious leads.\{0,40\}"
```

## The declaration's fields against what the courts ask for

| What the court asks | Declaration field |
|---|---|
| Which files or record systems were examined (Reporters Committee; Weisberg "which files were searched") | `methods[].where` |
| How each search was conducted, the type of search (Reporters Committee; Oglesby) | `methods[].method`, `methods[].when` |
| The search terms (Oglesby; Reporters Committee, "which search terms were used to hunt within electronically stored materials") | `terms`, `methods[].terms` (the exact CQL for the keyword search) |
| What each search yielded (Reporters Committee quoting earlier circuit precedent) | `methods[].found`, `results` |
| A systematic approach to document location (Weisberg) | the methods table in order: graph walk from custodians, keyword search, custodians asked about what the app can't reach |
| By whom (Weisberg) | `methods[].by`: "Run by <display name>, <date>" for each graph and keyword run, from the account stored on the run, outside `ledgerHash`. Custodian searches name the custodian. A request sent before the field existed keeps "run as the clerk". |
| Averring that all files likely to hold records were searched (Oglesby) | Not averred by the app. The page lists what was not searched and why; the averment is the clerk's to make. |
