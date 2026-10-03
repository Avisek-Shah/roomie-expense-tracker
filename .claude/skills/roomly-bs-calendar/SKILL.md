---
name: roomly-bs-calendar
description: Bikram Sambat (BS, Nepali calendar) and AD conversion, BS month bucketing, and month-end settlement math for Roomly or any Nepal-based app. Use this whenever the task touches BS dates, BS months (Baisakh to Chaitra), AD to BS or BS to AD conversion, "this month" or "last month" logic, month steppers, collection months, month boundaries, Asia/Kathmandu time, opening/closing pot or balance per month, who owes at month end, or settling on the 1st of a BS month. Also use it to review or test any code that buckets money or dates by month, even when the person only says "Nepali date", "BS", "miti", "Ashwin", "Kartik", or "month end" and never names the skill.
---

# Roomly BS calendar

Roomly stores everything as AD/UTC instants and shows and settles by BS month. This skill holds the rules that keep those two worlds from drifting apart, the verified facts to test against, and the edge cases that have actually bitten Nepali date code.

## The mental model

Three layers. Mixing them is the cause of almost every date bug.

1. **Instant** (UTC `Date`, what Postgres stores). Never changes. `createdAt`, `paidAt`, `swappedAt`.
2. **Kathmandu calendar day** (`YYYY-MM-DD`, AD). The instant seen from UTC+05:45. Nepal has no DST, so this is a fixed offset.
3. **BS date** (`year, month, day`). Looked up from a table of month lengths. There is no formula.

Always go instant, then Kathmandu day, then BS. Never skip a layer and never go backwards from BS to an instant except through the Kathmandu midnight (`bsMonthBounds`).

Why this matters: an expense posted at 11:50pm on the last BS day is, in UTC, 18:05 that day, and a server in UTC would call it the same day as one posted at 6:00am Kathmandu the next morning. The boundary is Kathmandu midnight, which is **18:15 UTC the day before**.

## Hard rules, each with its reason

- **Never derive BS month lengths from a rule.** They run 29 to 32 days and come from a table published by the Nepal Panchanga Nirnayak Samiti. A formula looks right for years and then is a day off. Use a table.
- **Never use `new Date("YYYY-MM-DD")` or local getters (`getDate`, `getMonth`) on anything that matters.** A date-only string parses as UTC midnight, and local getters depend on the machine's timezone, so the same code gives different answers on a laptop in Kathmandu, a Vercel server in UTC and a CI box in the US. Use UTC arithmetic on a fixed +05:45 offset.
- **Month ranges are half-open: `[start, nextStart)`.** Compare with `>= start && < nextStart`. Never use "last day 23:59:59.999" because month length varies and a millisecond gap can drop an expense.
- **"Now" comes from the Kathmandu day, never the server clock's month.** A server in UTC is one BS month behind Kathmandu for the first 5h45m of every new month.
- **A record belongs to a month by its stored message time.** Edits never move it. Otherwise fixing a typo on the 5th would move last month's expense into this month.
- **Money stays `Prisma.Decimal`.** Round up to cents with `Decimal.ROUND_UP` when splitting, and let the pot absorb the leftover paisa. Never `Number()`.
- **Month keys are BS strings `"YYYY-MM"`** (for example `"2083-06"`). They sort correctly as strings. Validate the year range and `01`-`12` on every URL parameter, because users edit URLs.
- **Step months on the key, not on dates.** Use `year * 12 + (month - 1) ± n`. Adding "a month" to a date clamps the day (32 Ashadh plus one month gives 31 Shrawan) and walks you into the wrong month.
- **Every year after the latest published calendar is provisional.** Data for a year can shift by a day when the official calendar comes out. If a value is legally or financially important, say which year it relies on.

## Choosing the conversion source

For Roomly's horizon (four roommates, a year or two ahead) prefer a **tiny vendored month-length table inside `src/lib/bs.ts`**, with integer day arithmetic from a fixed anchor. It is about 60 lines, has no dependency, and cannot be affected by the host timezone. Use an npm package only as a **cross-check in tests**, never as the runtime source.

Why not just use a package, based on what was actually tested (Oct 2026):

- `@remotemerge/nepali-date-converter` 1.2.1 and `@sbmdkl/nepali-date-converter` both returned the **previous day for BS to AD when run with `TZ=America/New_York`** (14 of 15 test dates wrong). AD to BS was fine. The cause is a local-time getter applied to a UTC date inside the library. Under `TZ=UTC` and `TZ=Asia/Kathmandu` they were correct.
- `@remotemerge/nepali-date-converter` 1.2.1 ships `"type": "module"` with CommonJS output, so `require()` fails on Node 22 with `module is not defined in ES module scope`. Use `import`.
- Both build future years from repeated patterns. One independent source reports that three popular packages disagree with Hamro Patro in 15 of 36 month starts for BS 2084 to 2086, and that `bikram-sambat-js` 1.0.3 treats Ashwin 2083 as 30 days (the real figure is 31), putting every date from 1 Kartik 2083 one day off. Treat the 2084+ claim as a lead to verify, not a fact.
- `nepali-miti` is described in a GitHub README as the timezone-safe option, but `npm install nepali-miti` returned 404 from the registry on 2026-10-03. Do not recommend it until that changes.

If the person insists on a package, wrap it behind `bs.ts` so it is one file to swap, feed it only `"YYYY-MM-DD"` strings built from Kathmandu day parts, and run the whole fixture file under `TZ=UTC`, `TZ=Asia/Kathmandu` and `TZ=America/New_York`.

### Vendored data for BS 2083 (verified)

```
2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30]   // total 365
```

Baisakh 1, 2083 = 2026-04-14. Cross-checked against Hamro Patro, Radio Nepal, two npm packages and six holiday dates. Month starts are in `references/fixtures.json`.

Years 2084 and later: do not guess. Fetch the official or Hamro Patro month starts, compare them with at least one more source, mark the year provisional in a code comment, and add a test with the new year's month starts. Years before 2083 are only needed for old data: use the same procedure.

## How to handle a request

1. **Name the layer.** Is the person asking about an instant, a Kathmandu day, or a BS date? Say so in one line if it was ambiguous.
2. **Convert via the table, not memory.** If you must answer a conversion without running code, state the result and how sure you are. For any date after 2083 say it is provisional. Run `references/fixtures.json` against the code when you can.
3. **Check the edge cases that apply.** Read `references/edge-cases.md` when the work touches month boundaries, settlement, URLs, year rollover, late payments or tests. The catalog has 24 numbered cases with the failure, the rule and the test.
4. **Add the boundary tests.** Every month function needs the second-before and the exact-midnight instants, a 31, 30, 29 and 32 day month, and a Chaitra to Baisakh rollover. `references/fixtures.json` has the data.
5. **Run tests under three timezones** when you can: `TZ=UTC npm test`, `TZ=Asia/Kathmandu npm test`, `TZ=America/New_York npm test`. If results differ, a local getter is leaking.

## Month settlement (the Roomly rule)

The pot is `opening balance + paid in − spent`, all-time, and it is computed, never typed. For a BS month `M` with bounds `[start, nextStart)`:

```
opening(M) = group.openingBalance + Σ payments (paidAt <  start) − Σ expenses (createdAt <  start)
paidIn(M)  = Σ payments (start <= paidAt     < nextStart)
spent(M)   = Σ expenses (start <= createdAt  < nextStart)
closing(M) = opening(M) + paidIn(M) − spent(M)
closing(M) === opening(next month)      // always true by construction; assert it in a test
```

No stored balance, no close button, no table. The next month's opening is simply the same query with a later `start`.

**Two views that must not be mixed.**

- **Cash view (pot math):** a payment counts in the month its `paidAt` falls in. A late payment made on 2 Kartik counts in Kartik's `paidIn`.
- **Obligation view (who owes):** a payment counts toward the collection it is attached to. The same late payment makes Ashwin's collection show "paid".

Show both honestly. If the Ashwin closing pot looks short, the reason is the late payment arriving in Kartik, and the person reading the report should be able to see that.

Per-member status for a collection: `paid` (equal), `partial` (some, less than due), `owes` (none), `extra` (more than due). Compare with `Decimal`, never with floats.

A suggested amount each, if asked for later, is `ceil(spent / members)` to cents. It stays a computed line, not a stored value.

## Late edits and settled months

An edit to an old expense changes that month's report after you settled. For four trusted roommates this is acceptable. Say it plainly in the plan's known limitations, and defer a "close month" lock until a real failure justifies it.

## Display

- Use one canonical English month list and keep it in one place: Baisakh, Jestha, Ashadh, Shrawan, Bhadra, Ashwin, Kartik, Mangsir, Poush, Magh, Falgun, Chaitra. Real-world spellings vary (Asoj/Ashoj, Saun, Bhadau, Push, Phagun). Do not mix them across screens.
- Show the BS year with the month (`Ashwin 2083`), because one BS month spans two AD months.
- Western digits are fine for now. Devanagari digits and lakh-style grouping are separate, later work.

## Answering style

The person wants a senior developer talking to an intern: first principles, one concrete example with real numbers, KISS. Push back on anything that adds a table, flag or feature without naming the failure it prevents. Label extras as now, later, or not worth it.

## Files

- `references/edge-cases.md`: 24 numbered edge cases. Read it for any boundary, rollover, settlement or testing work.
- `references/fixtures.json`: verified anchors, 2083 month starts, boundary instants, a worked settlement example with expected numbers. Import it directly in Vitest.
- `scripts/check_fixtures.mjs`: re-computes every fixture with plain UTC arithmetic and integer cents. It passed under `TZ=UTC`, `Asia/Kathmandu`, `America/New_York` and `Pacific/Kiritimati`. Run it after editing the fixtures, and read it as a minimal reference for the right approach.
