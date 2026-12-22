# docs/verify.html in three browsers, against real sent responses, run 2026-12-15

Command: `node eval/verify-page/run.mjs <lettersDir> <playwright>`, Playwright 1.66.0-alpha-2026-11-18 (Chromium build 1255, Firefox build 1578, WebKit 27.2 build 2395), headless, macOS.

Input: every request on the video's demo site (production 10.18.0) that has a sent response letter: REC-1, REC-25, REC-26, REC-27, REC-30 and REC-31. The letter text and every attachment were read from the site with the Jira REST API, read only, on 2026-12-15. 6 letters, 20 released files, among them a redacted work item file (REC-26).

For each request and browser the page gets the letter and the files twice: as downloaded (all should match), and with one byte of one file flipped in a temporary copy (the page should name that file). Any network request other than the page itself fails the run; there were none.

The letters and files are not committed: each letter carries the requester's private status link with its token, and the files carry the demo site's address. Rerunning needs a signed-in session on a site with sent responses.

## Result

**36 passed, 0 failed.**

```
PASS chromium REC-1 untouched: "3 of 3 files named in the letter match."
PASS chromium REC-1 one byte changed: "1 file does not match the letter: REC-1 - Corridor retiming field notes.html."
PASS chromium REC-25 untouched: "1 of 1 file named in the letter matches."
PASS chromium REC-25 one byte changed: "1 file does not match the letter: REC-25 - Main Street signal timing plan.html."
PASS chromium REC-26 untouched: "1 of 1 file named in the letter matches."
PASS chromium REC-26 one byte changed: "1 file does not match the letter: REC-26 - PWIT-12, Citizen complaint long red at 5th and Main.txt."
PASS chromium REC-27 untouched: "5 of 5 files named in the letter match."
PASS chromium REC-27 one byte changed: "1 file does not match the letter: REC-27 - Corridor retiming field notes.html."
PASS chromium REC-30 untouched: "5 of 5 files named in the letter match."
PASS chromium REC-30 one byte changed: "1 file does not match the letter: REC-30 - Corridor retiming field notes.html."
PASS chromium REC-31 untouched: "5 of 5 files named in the letter match."
PASS chromium REC-31 one byte changed: "1 file does not match the letter: REC-31 - Corridor retiming field notes.html."
PASS firefox REC-1 untouched: "3 of 3 files named in the letter match."
PASS firefox REC-1 one byte changed: "1 file does not match the letter: REC-1 - Corridor retiming field notes.html."
PASS firefox REC-25 untouched: "1 of 1 file named in the letter matches."
PASS firefox REC-25 one byte changed: "1 file does not match the letter: REC-25 - Main Street signal timing plan.html."
PASS firefox REC-26 untouched: "1 of 1 file named in the letter matches."
PASS firefox REC-26 one byte changed: "1 file does not match the letter: REC-26 - PWIT-12, Citizen complaint long red at 5th and Main.txt."
PASS firefox REC-27 untouched: "5 of 5 files named in the letter match."
PASS firefox REC-27 one byte changed: "1 file does not match the letter: REC-27 - Corridor retiming field notes.html."
PASS firefox REC-30 untouched: "5 of 5 files named in the letter match."
PASS firefox REC-30 one byte changed: "1 file does not match the letter: REC-30 - Corridor retiming field notes.html."
PASS firefox REC-31 untouched: "5 of 5 files named in the letter match."
PASS firefox REC-31 one byte changed: "1 file does not match the letter: REC-31 - Corridor retiming field notes.html."
PASS webkit REC-1 untouched: "3 of 3 files named in the letter match."
PASS webkit REC-1 one byte changed: "1 file does not match the letter: REC-1 - Corridor retiming field notes.html."
PASS webkit REC-25 untouched: "1 of 1 file named in the letter matches."
PASS webkit REC-25 one byte changed: "1 file does not match the letter: REC-25 - Main Street signal timing plan.html."
PASS webkit REC-26 untouched: "1 of 1 file named in the letter matches."
PASS webkit REC-26 one byte changed: "1 file does not match the letter: REC-26 - PWIT-12, Citizen complaint long red at 5th and Main.txt."
PASS webkit REC-27 untouched: "5 of 5 files named in the letter match."
PASS webkit REC-27 one byte changed: "1 file does not match the letter: REC-27 - Corridor retiming field notes.html."
PASS webkit REC-30 untouched: "5 of 5 files named in the letter match."
PASS webkit REC-30 one byte changed: "1 file does not match the letter: REC-30 - Corridor retiming field notes.html."
PASS webkit REC-31 untouched: "5 of 5 files named in the letter match."
PASS webkit REC-31 one byte changed: "1 file does not match the letter: REC-31 - Corridor retiming field notes.html."
36 passed, 0 failed
```

SHA-256 of each file, as computed by `shasum -a 256` outside the browser:

```
6366ca6ada33331dc8a54c35194eca86387ac392e16c6fb64e1534af6a155c11  REC-1 - Corridor retiming field notes.html
d58b7a233018e86c2d68d0c542c7756e713c5202e30766e68a07db7107d149b0  REC-1 - Main Street signal timing plan.html
8b981d2285841e2c3aaaa2d8eda139697083d995524888a67aab889ab6ee9cf5  REC-1 - PWIT-12, Citizen complaint long red at 5th and Main.txt
7bf791bc20a975c49866a1813f06c4eda002e32d755c2c12508361b3011df99a  REC-25 - Main Street signal timing plan.html
7362704a08a949d6ed799b91918b7e4aa3a340d38d812ac59fcd27f1abc10bc1  REC-26 - PWIT-12, Citizen complaint long red at 5th and Main.txt
d18b1dc4e2dce6e2cdd24526d5d4be2b54b6065633da49a1fb47eb395f6778d5  REC-27 - Corridor retiming field notes.html
186aa613bb08f836f88e8cd594b15717ba3b7ca86f0d1dae5e48397ed24096a5  REC-27 - Main Street signal timing plan.html
4ed0e1a143bc8cf95336b8dbcb5692065a44ff6f2006e4a467d0f2b520d6074c  REC-27 - Main Street signal timing study.html
042ca083873326f93a1dc6f95ff92668b1f81fdc3b8274163f8094bd189c311a  REC-27 - PWIT-11, Retime signals on the Main corridor.txt
e4665a83a2c85b8928857923a711450acebec0f9fe40ddb116ac19c28229ba55  REC-27 - PWIT-12, Citizen complaint long red at 5th and Main.txt
0502d286ff4a08b580a20f0cc7303575ba4a7f7505d1e1b6c59717fa7eef5d4b  REC-30 - Corridor retiming field notes.html
d4fc22fa71c4f82f229f11e05062c98d56c3cc0289926b0d794941d41d8c39cd  REC-30 - Main Street signal timing plan.html
42799ae0ef6c32cc9445a627fb957d71a184313305a81cdf8450666434ac5550  REC-30 - Main Street signal timing study.html
c72d0770105eeca5fbef80b5f7468ee165f8a5fc3b8ba8664d11842b54854a14  REC-30 - PWIT-11, Retime signals on the Main corridor.txt
ebe966f9dd4a1bb6b1a45ae5d68615b93baadeef9b67d14684798749e8bec937  REC-30 - PWIT-12, Citizen complaint long red at 5th and Main.txt
d43ef33a27d00b0f389da08ddde6db83cdfe6a727a039e3c27b9457434ee6b18  REC-31 - Corridor retiming field notes.html
80abe2b16a3e045c8ed622d5b1faa2b1bee675d71c0ec59a65e4c2c4a92e1382  REC-31 - Main Street signal timing plan.html
08c7a6827190e80cd4cf7fcfb22f5cc659fd3e52a4b74b6b98e4cc151e8275aa  REC-31 - Main Street signal timing study.html
b490d774e76d6604de7dd9ad0458bbed83b419f6076f5ed5620e6af99a2f1c0a  REC-31 - PWIT-11, Retime signals on the Main corridor.txt
cbbf63ccf94660231df507060b1a718f6086e49c941d682037af79e7f4b388c6  REC-31 - PWIT-12, Citizen complaint long red at 5th and Main.txt
```
