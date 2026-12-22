# West Virginia (wv)

**Status: built (second pass).** Clock, holiday statute and calendar verified with verify.mjs on 2026-12-15.

**Statute.** West Virginia Freedom of Information Act, W. Va. Code 29B-1-3(d), from https://code.wvlegislature.gov/29B-1-3/. Quote: "The custodian, upon demand for records made under this statute, shall as soon as is practicable but within a maximum of five days not including Saturdays, Sundays or legal holidays:" Fixed, five business days. Requires decide-and-notify.

**Holidays.** W. Va. Code 2-2-1(a) (rule holidays) and 2-2-1(b) (rule holidays-observed: a Sunday holiday moves to the following Monday, and the Saturday rule is the preceding Friday). The fixed and weekday entries come from 2-2-1(a).

**Calendar (rule calendar).** The Division of Personnel's 2026 Holiday/Semi-Monthly Pay Day Calendar (https://personnel.wv.gov/sites/default/files/2025-12/SemiMonthlyCalendar2026.pdf), quote "25 - Christmas Day". The PDF lists these closures for 2026: New Year's Day Jan 1, MLK Day Jan 19, Presidents' Day Feb 16, Primary Election May 12, Memorial Day May 25, West Virginia Day observed Fri Jun 19 (the holiday falls on Saturday June 20), Independence Day observed Fri Jul 3, Labor Day Sep 7, Columbus Day Oct 12, Election Day Nov 3, Veterans' Day Nov 11, Thanksgiving Nov 26, Lincoln Day Nov 27, Christmas Dec 25. The table matches these 14 dates (eval/jurisdictions/calendars/wv.json).

**Table decisions.** The Primary Election (May 12) and general Election Day (Nov 3) are entered as published closures because the calendar lists them as holidays. Under 2-2-1(a) they are legal holidays only where elections are held, so the calendar is the controlling source for 2026. Christmas Eve (Dec 24) and New Year's Eve (Dec 31) are half-days on the calendar and count as business days. Susan B. Anthony Day and Governor-designated days are not in the table. Governor proclamations that gave state employees extra time off (for example, Friday Jan 2, 2026, and a Nov 25, 2026 half-day) are not in the table either, since the statute does not name them and a missing closure gives the earlier date. A clerk who knows offices closed on a day in the window should count that day.

**Years.** The calendar covers 2026 only. No official 2024, 2025 or 2027 state calendar was found, so for those years the table has the statute's fixed and weekday days only. Election-day closures in those years are missing, which gives an earlier date, not a later one.

**Tolls and extension.** None stated. Receipt: no rule for when the five days start, so the clock counts from the demand. Flags false.

**Golden.** Seven hand counts in golden/wv.json, including the Primary Election, Election Day and Thanksgiving weeks, and the Dec 24 half-day counted as a business day.
