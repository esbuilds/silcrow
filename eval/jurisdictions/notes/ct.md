# Connecticut (ct)

**Status: built (second pass), conditional clock, no due date shown.** Verified with verify.mjs on 2026-12-15, every rule found at its official URL.

**Verify command.** The server for www.cga.ct.gov sends only its leaf certificate (GoDaddy, CN=*.cga.ct.gov), and the intermediate is missing, so Node cannot build the chain. The intermediate was taken from the leaf's Authority Information Access URL (http://certificates.godaddy.com/repository/gdig2.crt, DER, converted to PEM). openssl verify with the macOS system roots accepts the leaf through this intermediate, which chains to Go Daddy Root Certificate Authority - G2. The file is eval/jurisdictions/certs/ct-godaddy-g2-intermediate.pem. Command:

NODE_EXTRA_CA_CERTS=eval/jurisdictions/certs/ct-godaddy-g2-intermediate.pem node eval/jurisdictions/verify.mjs ct

No certificate check was turned off.

**Clock.** Conn. Gen. Stat. 1-206(a): a denial "within four business days of such request." Kind conditional, with the condition "any denial of the right to inspect or copy records provided for under section 1-210." Only a denial has a counted deadline, so Silcrow shows the quote and no date. A granted request has no counted deadline.

**Events.** Conn. Gen. Stat. 1-210(a)(1), "inspect such records promptly during regular office or business hours" (rule promptly).

**Receipt.** Neither 1-206 nor 1-210 has an after-hours or closed-day rule. Both flags are false, and the four days count from the request.

**Holidays (rule holidays).** Conn. Gen. Stat. 1-4 lists the legal holidays. The table in the file follows it: fixed days with the Saturday-to-Friday and Sunday-to-Monday shift, and the Monday holidays as weekday entries. Thanksgiving is in the table because the DAS list includes it as the Governor's observance day. Good Friday (April 3, 2026) is entered as a published closure because the DAS list includes it.

**Calendar (rule calendar).** The Department of Administrative Services 2026 state holiday list (portal.ct.gov/das/services-for-state-employees/holidays) is quoted by its Christmas line, "Christmas Day - Friday, December 25, 2026". eval/jurisdictions/calendars/ct.json lists the 13 dates on that page for 2026, and the test confirms the table matches them. The page lists New Year's Day 2027 only, so 2027 is not listed in full. The 2024, 2025 and 2027 observance PDFs could not be read as text, so those years are not listed.

**Golden.** None written. A conditional clock computes no date, so there is no counted due date to test against.

**Unresolved.** (1) The Governor's other observance days (1-4) are not in the table, and no 2024 or 2025 calendar was read. (2) Whether Silcrow should ever show a denial date for a conditional clock is a product question; the file currently shows none.
