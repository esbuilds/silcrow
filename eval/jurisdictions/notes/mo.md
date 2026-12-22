# Missouri (MO)

**Status: all three rules verified (clock, holidays, calendar). Unit business, count 3. Calendar covers 2026 and 2027 only.**

## Statute and URLs
- Clock: RSMo 610.023.3, https://revisor.mo.gov/main/OneSection.aspx?section=610.023. Quote: "Each request for access to a public record shall be acted upon as soon as possible, but in no event later than the end of the third business day following the date the request is received by the custodian of records of a public governmental body." Kind: fixed (the outer limit; the "as soon as possible" language is earlier and is not counted).
- Holidays: RSMo 9.010, https://revisor.mo.gov/main/OneSection.aspx?section=9.010. The statute lists the days and says a Sunday holiday moves to the Monday. It also says "There shall be no holiday for state employees on the fourth Monday of October."
- Calendar: Missouri Office of Administration, State Holidays, https://oa.mo.gov/commissioner/state-holidays (2026 and 2027 lists on the current page).

## Unit decision
The statute counts "business day." Missouri's Sunshine Law does not define the term in 610.023. The file treats weekends and the 9.010 holidays as closed, which is the usual reading. A clerk should confirm that reading. This is the one interpretive point in the file.

## Holiday decisions
- The statute and the calendar agree on the fixed and weekday holidays. Three items differ and are handled as follows:
  - Day after Thanksgiving (Fri Nov 27, 2026): not in 9.010. The official calendar lists it under Executive Order 26-22, so it was a one-off closure in `published`. Changed 2026-12-17: it closes state offices only, so the clock counts it (openForLocalBodies in the calendar file).
  - Saturday holidays: the statute only moves Sunday holidays. The official calendar moves Saturday holidays to the Friday before (Independence Day 2026, Truman Day, Juneteenth and Christmas 2027). The table uses observed saturday -1 to match the calendar. Limit: a local body open on that Friday (next, May 7, 2027) has a deadline one business day earlier than this clock's.
  - New Year's Day carries observed saturday 0, so Jan 1, 2028 (a Saturday) does not move to Dec 31, 2027. The 2027 calendar does not list Dec 31, 2027, and the statute does not move a Saturday.
- Good Friday and Election Day are not in the Missouri list. Those are business days here.
- Lincoln's Birthday (Feb 12) and Truman Day (May 8) are on the 9.010 list and on the official calendar.

## Years matched
- 2026: matched (14 dates, including the published Nov 27).
- 2027: matched (13 dates).
- 2024 and 2025: not on the current official page and not gathered. The calendar file says so. A later pass should look for archived official lists.

## Receipt
No statute rule moves day zero for after-hours or closed-day receipts, so both flags are false. The clock counts from the date the custodian received the request, which is the earlier deadline.

## Extension
RSMo 610.023.3: "This period for document production may exceed three days for reasonable cause." The statute sets no day count, so `extension.count` is null and no extension rule is listed. The custodian must give a detailed explanation of the cause for further delay and the earliest date and time the record will be available.

## Other events and tolling
- Detailed delay explanation: the same sentence set in 610.023.3 (not counted, shown as the extension text above).
- No general tolling rule in 610.023.

## Golden cases
`eval/jurisdictions/golden/mo.json`, six hand-counted cases, all passing: a holiday skip (Thanksgiving week), a Saturday receipt, a year-end receipt, a July observed Saturday holiday, a June 2027 Juneteenth observed Friday, and a Labor Day receipt.

## Verify results
clock, holidays, calendar: all found in the fetched official text (run at 2026-12-15).
