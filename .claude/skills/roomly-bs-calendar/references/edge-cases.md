# BS calendar edge cases

24 cases, grouped. Each one has the failure, the rule, and what to test. Dates below were checked against `fixtures.json`. Where a claim comes from a single source or was not reproduced, it says so.

Groups: A. Time and instants (1-6) · B. Calendar structure (7-14) · C. Data sources (15-18) · D. Money and settlement (19-24)

---

## A. Time and instants

**1. A BS month starts at 18:15 UTC the day before.**
Failure: 1 Kartik 2083 is 2026-10-18 in Kathmandu. Comparing against `2026-10-18T00:00:00Z` puts the first 5h45m of Kartik into Ashwin.
Rule: month start = Kathmandu midnight = `Date.UTC(y, m, d) - 5h45m`. Test: `2026-10-17T18:15:00.000Z` is `2083-07`.

**2. Month ranges are half-open.**
Failure: using "last day 23:59:59.999" drops anything in the gap and breaks when month length changes.
Rule: `start <= t < nextStart`. Test: `2026-10-17T18:14:59.999Z` is `2083-06` (Ashwin 31), one millisecond later is `2083-07`.

**3. A UTC server is behind Kathmandu for 5h45m of every new month.**
Failure: at `2026-10-17T20:00Z` a UTC server says "October 17, still Ashwin", Kathmandu says "October 18, 01:45, Kartik". `/collect` run then would create an Ashwin collection.
Rule: "now" is always converted to a Kathmandu day first. Test: freeze the clock at that instant and assert the current month is `2083-07`.

**4. One instant, two calendar days.**
Failure: `2026-10-01T20:00:00Z` is Oct 1 in UTC (15 Ashwin) and Oct 2 in Kathmandu (16 Ashwin).
Rule: day = UTC fields of `instant + 5h45m`. Test the pair above.

**5. Date-only strings and zone-less strings.**
Failure: `new Date("2026-10-18")` is UTC midnight (05:45 Kathmandu, same day, harmless), but `new Date("2026-10-18T00:00:00")` has no `Z` and means host-local midnight, which is a different instant on every machine.
Rule: build instants only with `Date.UTC(...)` or strings ending in `Z` or `+05:45`. Never parse day strings with the host zone.

**6. The host timezone leaks in through local getters.**
Failure: `getDate()`, `getMonth()`, `toLocaleDateString()` without `timeZone`, and `Intl` defaults all follow the machine. Green on a laptop in Kathmandu, red on a US CI box. (Nepal was UTC+05:30 before 1986; irrelevant for Roomly but it is why the offset is a named constant, not a magic number.)
Rule: lib code uses `getUTC*` only. Test: run the suite with `TZ=UTC`, `TZ=Asia/Kathmandu` and `TZ=America/New_York`.

---

## B. Calendar structure

**7. Month lengths vary, and the same month varies by year.**
Facts for 2083: Ashadh 32, Mangsir 29, Magh 29, Ashwin 31, Kartik 30. Total 365.
Failure: assuming 30 for every month. Rule: always ask the table. Test: all 12 lengths for 2083 against `fixtures.json`.

**8. A BS month spans two AD months.**
Ashwin 2083 runs 2026-09-17 to 2026-10-17. A collection called "September groceries" is not one BS month.
Rule: show the BS name and year (`Ashwin 2083`). Test: an expense on 2026-09-30 and one on 2026-10-01 land in the same month.

**9. Year rollover.**
2083-12-30 is 2027-04-13. `2027-04-13T18:15:00Z` is 1 Baisakh 2084 (2084 is provisional, see 14).
Rule: step months as `year * 12 + (month - 1) + n`. Test: `shift("2083-12", +1) = "2084-01"` and `shift("2084-01", -1) = "2083-12"`.

**10. Year length is 365 or 366.**
Failure: assuming AD leap years or a fixed 365. 2083 has 365. At least one package's data gives 366 for 2084 (provisional, not verified).
Rule: year length is the sum of the table row, never computed.

**11. Day 32 exists in some months only.**
`2083-03-32` (Ashadh) is valid. `2083-04-32` (Shrawan has 31) is not.
Rule: validate `1 <= day <= daysIn(year, month)`. Reject, do not roll over.

**12. "Add one month" clamps the day.**
32 Ashadh 2083 plus one month becomes 31 Shrawan, not 32 Shrawan.
Rule: the app steps month keys, not dates. Roomly has no use for day-level month addition.

**13. Out-of-range or malformed `?month=`.**
Inputs users really send: `2083-13`, `2083-00`, `2083-6`, `abc`, an empty value, `1899-01`, `2100-01`, an array (`?month=a&month=b`).
Rule: one `resolveBsMonth(raw, nowKey)` returns a valid key or falls back to the current month, and never throws into the page. Test each input above.

**14. Provisional years can shift by a day.**
The official calendar comes out shortly before the year starts. Until then a table row for a future year is a guess.
Rule: label years after the latest verified one as provisional in a code comment, and keep a test that fails loudly if someone adds a year without its month starts.
Effect on settlement: records are stored as instants, so a correction re-buckets the days near a boundary automatically, and a settled month's numbers can change.

---

## C. Data sources

**15. Libraries disagree.**
One source reports that `bikram-sambat-js` 1.0.3 gives Ashwin 2083 thirty days instead of 31, putting every date from 1 Kartik 2083 one day off. The 31-day figure matches Hamro Patro and the table verified here.
Rule: never trust one library. Cross-check the month starts, not just a few sample dates.

**16. Timezone bug in BS to AD (tested).**
Run on 2026-10-03 with `TZ=America/New_York`: both `@remotemerge/nepali-date-converter` 1.2.1 and `@sbmdkl/nepali-date-converter` returned the previous AD day for 14 of 15 BS to AD checks. AD to BS was fine. With `TZ=UTC` and `TZ=Asia/Kathmandu` they were correct, apart from case 18.
Rule: only use a package behind `bs.ts`, and run the fixtures in several timezones.

**17. ESM-only packaging.**
`@remotemerge/nepali-date-converter` 1.2.1 has `"type": "module"` but its `main` file uses `module.exports`, so `require()` throws `module is not defined in ES module scope` on Node 22.
Rule: use `import`, or avoid the package. Cheap to detect: import it in a test.

**18. Holiday lists make weak anchors.**
Six of seven holiday rows in the Wikipedia 2083 list matched the converters (1 May, 14 Sep, 10 Nov, 30 Dec, 7 Feb, 9 Mar). One did not: it gives Chaitra 23 as 5 April 2027, while the verified table makes 5 April 2027 Chaitra 22. This was not resolved, so that row is excluded from the fixtures.
Rule: anchor on month starts from a published calendar, and treat holiday rows as a secondary check.

---

## D. Money and settlement

**19. Cash view versus obligation view.**
A payment made on 2 Kartik for Ashwin's collection is "paid" for the Ashwin collection (obligation view) but counts in Kartik's `paidIn` (cash view, by `paidAt`).
Failure: an Ashwin closing pot that looks Rs 500 short with nobody owing.
Rule: pot math uses `paidAt`, owes uses the collection link. Show both. Test with the worked example in `fixtures.json`.

**20. Late edits to a settled month.**
Editing an old expense changes that month's report, and editing it to `cancel` removes it. Both keep the original month because the stored time never moves.
Rule: accept it for four trusted roommates, state it in Known limitations, and defer a lock until a real failure happens.

**21. Rounding when splitting.**
Rs 5,350.75 spent, four people: 5,350.75 / 4 = 1,337.6875. Round up to 1,337.69 each. Four of those is 5,350.76, so Rs 0.01 stays in the pot.
Rs 269.50 wifi times four is exactly Rs 1,078.00.
Rule: `Decimal`, `toDecimalPlaces(2, Decimal.ROUND_UP)`, and let the pot absorb the leftover. Never `Number`.

**22. Empty, first and overspent months.**
- Empty month: `paidIn` and `spent` are `Rs 0.00`, closing equals opening.
- First month: opening is `Group.openingBalance`. Count it once, in the opening, and never as a payment inside a month.
- Overspent: closing can be negative. Show it, do not clamp it to zero.
Test all three.

**23. Migrating `Collection.month` from AD keys to BS keys.**
Failure: an AD key like `"2026-09"` can belong to two BS months (Bhadra for 1-16 Sep, Ashwin for 17-30 Sep). Two collections with the same label in different BS months are fine, but converting can also make two rows collide on the unique key `(groupId, month, label)`.
Rule: map each row by the BS month of its first contribution or its `createdAt`, list the old and new key for every row before updating, check for collisions, and run the `UPDATE` in one transaction after a backup. With a handful of rows, do this by hand.

**24. Month stepper bounds.**
"Current month" comes from the Kathmandu clock (case 3). Next is disabled on the current month. Previous is bounded by the supported table range (today it never disables, which is a known limit).
Rule: the default for a missing `?month` is the current BS month, and the stepper arrows are built from `shiftBsMonth`, never from date arithmetic. Test the first and last supported months and a year boundary.
