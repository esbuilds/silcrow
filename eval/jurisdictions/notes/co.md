# Colorado (co)

Statute: C.R.S. 24-72-203(3)(a) and (b). The quotes come from the Office of Legislative Legal Services 2024 printout of Title 24, https://leg.colorado.gov/sites/default/files/images/olls/crs2024-title-24.pdf. The Colorado Secretary of State page for the statute returned 404, so the OLLS printout is the official copy used.

Clock kind: presumptive. Subsection (3)(b) says "As used in this subsection (3), a 'reasonable time' shall be presumed to be three working days or less." The count applies only to records in active use, in storage, or otherwise not readily available at the time an applicant asks to examine them, quoted from (3)(a). The jurisdiction file carries count 3, unit working, kind presumptive, and the condition in the statute's words. Silcrow shows no due date for Colorado, because a presumption is not a flat deadline.

Extension: the custodian may extend the period for extenuating circumstances, found in writing and given to the requester within the three-day period. The extension cannot exceed seven working days (quoted as rule "extension"). Count is recorded as 7, but no date is shown while the clock is presumptive.

Readily available records: the printout text read here does not quote a day count for records that are readily available at the time of request. This was not confirmed, and a clerk should check the full (3) text and (1) before relying on Colorado for those records.

Receipt: no after-hours or closed-day rule in (3). Both flags are false.

Holidays: none needed, because no date is shown.

Verify: both rules were NOT verified by the script. The verifier failed with "spawnSync pdftotext ENOBUFS". verify.mjs runs execFileSync on pdftotext without a larger maxBuffer, and the 2024 Title 24 PDF has about 3,111 pages. The quote is present in the pdftotext output of the same file (checked by hand: "As used in this subsection (3), a \"reasonable time\" shall be presumed to be three working days or less."). Fix needed in verify.mjs (a larger maxBuffer), which this lane may not edit. Until then the state stays unbuilt.

Golden: none, since no due date is computed.

Unresolved: the verifier fix above; the readily-available-records question.
