# Jurisdictions: what the clock covers

Silcrow's clock uses a jurisdiction's deadline rule only when the rule was found word for word in the official statute text. `eval/jurisdictions/verify.mjs` checks each quote against the legislature's or the government's own page and logs the fetch (`eval/jurisdictions/verify-log.jsonl`). A jurisdiction whose rule couldn't be verified stays unbuilt: the panel says its clock isn't built and shows no date.

Built: 45 states, DC and federal FOIA. Unbuilt: 5 states. Of the 47 built, 32 count a due date and the other 15 show no date (below).

## Our count of deadlines, from the statute text

In place of a secondary count, this is how the built jurisdictions' own statutes read:

| Kind | Count | Jurisdictions |
|---|---|---|
| A fixed number of days | 32 | AL, CA, DE, DC, Federal, HI, ID, IL, IN, KS, KY, ME, MD, MA, MI, MO, NE, NV, NH, NJ, NY, OR, PA, RI, SC, SD, UT, VT, VA, WA, WV, WY |
| A fixed number of days, only in some cases (conditional) | 4 | AK, CT, LA, MT |
| A number of days the agency can rebut (presumptive) | 1 | CO |
| No count of days ("promptly", "reasonable" and the like) | 10 | AZ, FL, IA, MN, NC, ND, OH, OK, TX, WI |

The fixed row includes federal FOIA. Silcrow counts a due date only for the fixed kind (`counts` in `src/clock/engine.js`). For a conditional, presumptive or no-count jurisdiction it shows no date, since whether the days apply depends on facts the clock can't see. The 5 unbuilt states aren't classified here, since we haven't verified their text.

## Built

| Jurisdiction | Deadline, in the statute's words | What has to happen by then | Kind | Citation |
|---|---|---|---|---|
| Alabama | 10 business days | acknowledge the request | fixed | Code of Ala. 36-12-44(a)(3) |
| Alaska | 10th working day (state executive-branch agencies only) | produce the records | conditional | 2 AAC 96.325(a) |
| Arizona | "promptly" | produce the records | no count | A.R.S. 39-121.01(D)(1) |
| California | 10 days if received before January 1, 2027; 10 business days from then on | decide and notify the requester | fixed | Gov. Code 7922.535(a) |
| Colorado | three working days | produce the records | presumptive | C.R.S. 24-72-203(3)(b) |
| Connecticut | four business days | decide and notify the requester | conditional | Conn. Gen. Stat. 1-206(a) |
| Delaware | 15 business days | decide and notify the requester | fixed | 29 Del. C. 10003(h)(1) |
| District of Columbia | 15 days (except Saturdays, Sundays, and legal public holidays) | decide and notify the requester | fixed | D.C. Code 2-532(c)(1) |
| Federal (FOIA) | 20 working days | decide and notify the requester | fixed | 5 U.S.C. 552(a)(6)(A)(i) |
| Florida | "promptly" | acknowledge the request | no count | Fla. Stat. 119.07(1)(c) |
| Hawaii | ten business days | decide and notify the requester | fixed | HAR 2-71-13(a) |
| Idaho | three working days | decide and notify the requester | fixed | Idaho Code 74-103(2) |
| Illinois | 5 business days | decide and notify the requester | fixed | 5 ILCS 140/3(d) |
| Indiana | seven (7) calendar days | decide and notify the requester | fixed | Indiana Code 5-14-3-9(c) |
| Iowa | "reasonable" | produce the records | no count | Iowa Code 22.8(4)(d) |
| Kansas | three business days | decide and notify the requester | fixed | K.S.A. 45-218(d) |
| Kentucky | five business days | decide and notify the requester | fixed | KRS 61.880(1) |
| Louisiana | five days, exclusive of Saturdays, Sundays, and legal public holidays | decide and notify the requester | conditional | La. R.S. 44:32(D)(1) |
| Maine | 5 working days | acknowledge the request | fixed | 1 M.R.S. 408-A(3) |
| Maryland | 30 calendar days | decide and notify the requester | fixed | Md. Code, General Provisions 4-203(a)(1) |
| Massachusetts | 10 business days | decide and notify the requester | fixed | G.L. c. 66, s. 10(a) and (b); 950 CMR 32.06(2)(b) and (d) |
| Michigan | 5 business days | decide and notify the requester | fixed | MCL 15.235(2) |
| Minnesota | "prompt" | produce the records | no count | Minn. Stat. 13.03, subd. 2(a) |
| Missouri | three business days | decide and notify the requester | fixed | RSMo 610.023.3 |
| Montana | 5 business days | acknowledge the request | conditional | MCA 2-6-1006(3)(a)(i) |
| Nebraska | four business days | decide and notify the requester | fixed | Neb. Rev. Stat. 84-712(4) |
| Nevada | fifth business days | decide and notify the requester | fixed | NRS 239.0107(1) |
| New Hampshire | 5 business days | decide and notify the requester | fixed | RSA 91-A:4, IV(b) |
| New Jersey | seven business days | decide and notify the requester | fixed | N.J.S.A. 47:1A-5(i)(1) |
| New York | five business days | acknowledge the request | fixed | Public Officers Law 89(3)(a) |
| North Carolina | "as promptly as possible" | produce the records | no count | N.C. Gen. Stat. 132-6(a) |
| North Dakota | "unreasonably delayed" | produce the records | no count | N.D.C.C. 44-04-18(8) |
| Ohio | "promptly" | produce the records | no count | Ohio Revised Code 149.43(B)(1) |
| Oklahoma | "prompt, reasonable access" | produce the records | no count | 51 O.S. 24A.5(6) |
| Oregon | five business days | acknowledge the request | fixed | ORS 192.324(2) |
| Pennsylvania | five business days | decide and notify the requester | fixed | 65 P.S. 67.901 |
| Rhode Island | ten (10) business days | produce the records | fixed | R.I. Gen. Laws 38-2-3(e) |
| South Carolina | ten days (excepting Saturdays, Sundays, and legal public holidays) | decide and notify the requester | fixed | S.C. Code 30-4-30(C) |
| South Dakota | ten business days | decide and notify the requester | fixed | SDCL 1-27-37(1) |
| Texas | "promptly" | produce the records | no count | Gov't Code 552.221(a) |
| Utah | 10 business days | decide and notify the requester | fixed | Utah Code 63G-2-204(4)(b) |
| Vermont | three business days | produce the records | fixed | 1 V.S.A. 318(a)(1)(A) |
| Virginia | five working days | decide and notify the requester | fixed | Va. Code 2.2-3704(B) |
| Washington | five business days | acknowledge the request | fixed | RCW 42.56.520(1) |
| West Virginia | five business days | decide and notify the requester | fixed | W. Va. Code 29B-1-3(d) |
| Wisconsin | "as soon as practicable and without delay" | produce the records | no count | Wis. Stat. 19.35(4)(a) |
| Wyoming | thirty calendar days | produce the records | fixed | W.S. 16-4-202(c)(iii) |

## Not built, and why

| Jurisdiction | Why |
|---|---|
| Arkansas | The current text of Ark. Code 25-19-105 couldn't be fetched from the official site; only a 2023 act and a 2025 bill surfaced, and they differ. |
| Georgia | Georgia's official code is published only behind a login, and the legislature's site returned errors, so O.C.G.A. 50-18-71 can't be checked word for word. |
| Mississippi | The official text of Miss. Code 25-61-5 couldn't be fetched, and the version in secondary sources may be out of date. |
| New Mexico | The official text of NMSA 14-2-8 couldn't be reached by a script. |
| Tennessee | Tennessee's code is published only through a commercial publisher; there's no official copy a script can check. |

## Checks

- Kentucky in the engine equals the frozen `kentucky.js` on all 2,922 received dates from 2024 through 2027 (`test/jurisdictions.test.js`).
- Federal holidays equal OPM's schedules for 2024 to 2027 (`test/jurisdiction-clocks.test.js`).
- Pennsylvania was scored once, blind, against 237 Office of Open Records decisions: [eval/results/2026-12-15-clock-national.md](../eval/results/2026-12-15-clock-national.md).
