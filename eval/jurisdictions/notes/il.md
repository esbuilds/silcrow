# Illinois (IL)

**Status: built as src/clock/jurisdictions/il.json (pending verify.mjs). Unit business, count 5. Calendar years 2026 and 2027.**

## Certificate chain (fixed without disabling any check)
- www.ilga.gov serves a leaf certificate (CN=*.ilga.gov, Sectigo Public Server Authentication CA OV R40) without the intermediate. Node's fetch fails with "unable to verify the first certificate".
- The leaf's Authority Information Access points to http://crt.sectigo.com/SectigoPublicServerAuthenticationCAOVR40.crt. That DER file is the intermediate (subject: Sectigo Public Server Authentication CA OV R40, issuer: Sectigo Public Server Authentication Root R46).
- Saved as eval/jurisdictions/certs/sectigo-public-server-auth-ca-ov-r40.pem (sha256 fingerprint 8E:B2:F1:7D:66:89:41:C3:9A:7F:CA:0C:EE:12:7A:E0:EB:AF:44:46:10:63:1C:CA:3C:D1:9E:AB:46:C5:82:4A).
- Confirmed with openssl: the leaf verifies against the macOS system roots (151 roots exported from SystemRootCertificates.keychain) using that intermediate, result OK.
- Command for verifying Illinois: `NODE_EXTRA_CA_CERTS=eval/jurisdictions/certs/sectigo-public-server-auth-ca-ov-r40.pem node eval/jurisdictions/verify.mjs il`

## Clock and extension (FOIA, 5 ILCS 140/3)
- 3(d), https://www.ilga.gov/legislation/ilcs/documents/000501400K3.htm: "Each public body shall, promptly, either comply with or deny a request for public records within 5 business days after its receipt of the request".
- 3(e) extension: "may be extended by the public body for not more than 5 business days from the original due date for any of the following reasons". 3(f) notice within 5 business days after receipt.
- Denial event, 3(d): failure to comply within 5 business days "shall be considered a denial of the request".
- No business-day definition in 5 ILCS 140/2. No receipt rule (after-hours or closed-day) in section 3; flags false, the earlier deadline.

## Holiday rule (205 ILCS 630/17(a))
- https://www.ilga.gov/legislation/ilcs/documents/020506300K17.htm. The Promissory Note and Bank Holiday Act names the legal holidays in the State of Illinois: New Year's Day, MLK Day, Lincoln's Birthday, Presidents Day, Casimir Pulaski Day, Good Friday, Memorial Day, Juneteenth, Independence Day, Labor Day, Columbus Day, Veterans' Day, Thanksgiving Day, Christmas Day, House general election days, and days proclaimed by the Governor.
- The statute is the holiday source, but the state's closure list is the CMS memorandum, so the table follows the memorandum (our choice).
- Casimir Pulaski Day and Good Friday are statute holidays that the memorandum does not close. They are business days here (earlier deadline).
- The day after Thanksgiving (Fri Nov 27, 2026) is closed on the memorandum but is not named in 630/17. It was in the table until 2026-12-17; see below.
- House general election days: the statute covers them by the constitutional election date, and the memorandum lists General Election Day on Nov 3, 2026 and none in 2027 (even years only). The table used the even-year rule until 2026-12-17; see below.
- Changed 2026-12-17: both days are State closures a local body can work through, and neither is on the City of Chicago's 2026 list. The Chicago test (eval/results/2026-12-17-clock-chicago.md) showed dates one business day late there. The clock now counts them, the earlier deadline. The calendar file still holds the State's list as published, with the two days named under openForLocalBodies. Two golden cases were recounted by hand.

## Calendar rule (CMS memorandum)
- CMS memorandum, "State Holiday Calendar for 2026 and 2027", November 18, 2025: https://cms.illinois.gov/content/dam/soi/en/web/cms/personnel/employeeresources/documents/state-holidays.pdf. The quote used is the Veterans' Day row.
- 2026 matched: 14 closures (Jan 1, Jan 19, Feb 12, Feb 16, May 25, Jun 19, Jul 3 observed, Sep 7, Oct 12, Nov 3, Nov 11, Nov 26, Nov 27, Dec 25).
- 2027 matched: Jan 1, Jan 18, Feb 12, Feb 15, May 31, Jun 18 observed, Jul 5 observed, Sep 6, Oct 11, Nov 11, Nov 25, Nov 26, Dec 24 observed, plus Dec 31, 2027 from the CMS State Holidays web page's 2028 column (New Year's Day 2028 observed Friday, December 31, 2027).
- 2024 and 2025: not gathered.

## Golden
6 cases plus 1 extended case, in eval/jurisdictions/golden/il.json, hand-counted before running the engine.

## Caveats
- Observed weekday moves (Jul 3 2026, Jun 18 2027, Jul 5 2027, Dec 24 2027) come from the memorandum, not from the statute, which has no weekend rule for these holidays.
