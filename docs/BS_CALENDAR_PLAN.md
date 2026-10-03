# BS Calendar Implementation Plan

> Do not run `git commit`; the user commits at each "Commit boundary".
>
> **For agentic workers:** Use superpowers:executing-plans (or subagent-driven-development) task by task, and load the `roomly-bs-calendar` skill. Steps use `- [ ]` checkboxes.

**Goal:** Make the Bikram Sambat (BS) month the unit of account in the bot and the dashboard, and add a computed month summary (opening, paid in, spent, closing, who still owes).

**Architecture:** Storage stays AD/UTC. A new pure module `src/lib/bs.ts` holds a vendored, verified month-length table and converts instant → Kathmandu day → BS. Every month bucket comes from `bsMonthBounds(key)` (half-open, Kathmandu midnight). The dashboard source gains one aggregate method, and a pure `monthPot()` turns its sums into the existing `PotTotals` shape, so `potSummary()` and `potView()` keep working.

**Tech stack:** Next 16.3.5 (App Router, Server Components), Prisma 7 + Postgres, grammY, Vitest 4, shadcn (base-nova, Tabler icons).

**Spec:** the "Decisions" section below (agreed design plus the clarifying round of 2026-10-03).

---

## Goal

Make the BS month the unit of account across the bot and the dashboard, with a computed month summary:

- **Opening pot** = opening balance + all payments before BS day 1 − all expenses before BS day 1.
- **Paid in** = payments sent inside the BS month (by `paidAt`).
- **Spent** = expenses inside the BS month (by `createdAt`).
- **Closing pot** = opening + paid in − spent. Never stored; next month's opening is computed from history, so it always equals this closing.
- **Who still owes** = per-member status of that month's collections, shown by the collection cards under the summary on the Collections page, and across all months in Home "Still owed".

## Context

Four roommates in Kathmandu do their sums on the 1st of each BS month and settle at the end of it. The app buckets months in AD (Asia/Kathmandu), so the dashboard and the bot disagree with how the room actually settles. This change makes the BS month the accounting period everywhere, removes AD month labels from the UI, and shows a month summary computed from history. Nothing is stored except what is stored today.

### What the code says today (read on 2026-10-03; the code wins over the brief)

- `git status` is clean on `feat/migrating-to-bs-date`. The "uncommitted Expenses work" in the brief is stale; it was committed in `fcf688a` and `b616bb6`.
- Phase 3b is done. The dashboard already reads Prisma through `src/lib/dashboard/room.ts` and `prisma-source.ts`, and login/session auth exists (`src/lib/auth/session.ts`). The brief's "does not import Prisma until Phase 3b" rule is stale; this plan adds Prisma aggregate queries.
- There is no `formatDay`. The day formatters are `formatDayMonth` (`src/lib/swaps.ts:28`, AD "13 Sep") and `formatDayLabel` / `formatWhen` (`src/lib/format.ts`).
- `monthOf` (`src/lib/collections.ts:10`) names AD months. It is used by `/collect` (`route.ts:197`), the `/paid` unknown-collection reply (`route.ts:161`), `months.ts` and `fixtures.ts`.
- `paymentsForMonth(month)` filters by `collection.month`, not `paidAt`.
- Bot replies print the raw key: "Created: grocery, 1500 each for 2026-09".
- The database was reset, so no Collection rows carry AD keys today. Rows created by the old bot before deploy would (see Step 0.8 and Task 3).
- No project context file exists in the repo besides `CLAUDE.md` and `AGENTS.md`. If one exists elsewhere, paste it and this plan will be checked against it.

## Decisions (agreed design plus the clarifying round)

1. Storage stays AD/UTC. `createdAt`, `paidAt`, `swappedAt` never change. Only display and month bucketing become BS.
2. A record belongs to the BS month of its stored message time, seen from Kathmandu. Edits never move it. A month starts at Kathmandu midnight on BS day 1, which is 18:15 UTC the day before. Ranges are half-open `[start, end)`.
3. **Changed from the brief (user decision):** `bs.ts` uses a vendored month-length table, not a runtime package. The `roomly-bs-calendar` skill found two npm converters returning the previous day for BS→AD under `TZ=America/New_York`. `@sbmdkl/nepali-date-converter` is a devDependency used only to cross-check AD→BS in tests.
4. Table: BS 2083 (verified) plus BS 2084 marked provisional, from Step 0.6. Outside the table `bs.ts` throws `RangeError`. A test fails when the table ends less than 90 days from today.
5. `Collection.month` keeps its column and unique key and now holds BS keys like `"2083-06"`. No schema change. The DB was reset, so the one-off SQL becomes a guard check (Task 3, Step 6).
6. Cash view vs obligation view: summary "Paid in" counts payments by `paidAt`. Collection status ("still owes") counts every payment linked to the collection, as of now. The Collections page "Payments" list stays by collection month.
7. Opening and month sums come from a new `monthTotals(start, end)` source method (SQL `SUM`s), plus `firstMonth()`.
8. Home: the Pot card becomes the current BS month's summary (its closing equals today's "pot left"). Collections: the same card for the stepped `?month=`. Home "Still owed" keeps every month.
9. Bottom line label: current month "Left" / "Over budget" / "Over by Rs …"; past month "Closing" / "Closed over" / "Closed over by Rs …". The `/collect extra` alert shows only for the current month.
10. Expenses: `?from=&to=` and the range picker go away. A BS month stepper `?month=` replaces them and keeps `?member=`.
11. Both steppers stop at the earliest BS month that has an expense, a payment or a collection.
12. Dates show as "17 Ashwin", with the year only when it differs from the current BS year ("30 Chaitra 2083"). Today/Yesterday and weekdays stay. Month labels read "Ashwin 2083".
13. BS dates also apply to: Supplies (page and Home strip), collection member notes, bot `/new` reply, bot collection replies ("for Ashwin 2083").
14. `/help` gains one line about BS months.
15. Day URLs: none remain after the range picker goes. Month URLs and `Collection.month` are BS.
16. No "Close month" button, no `MonthClose` table, no AD/BS toggle.

## Rules (global constraints)

- Money stays `Prisma.Decimal` until `formatMoney()`. Never call `Number()` on money.
- Pure functions stay apart from I/O and are unit-tested. Vitest, `npm test`. Lib files and lib tests use relative imports.
- Month keys are `"YYYY-MM"` BS strings. Labels are stored lowercase.
- Lib code never uses local getters (`getDate`, `getMonth`, `getDay`) or zone-less date strings. Use `Date.UTC`, `getUTC*`, and strings ending in `Z`.
- Server Components by default; only plain data crosses into Client Components.
- UI only by composing shadcn components; status colours through variants. Touch targets 44px (`size-11` / `h-11`).
- Canonical month names, one list, in `bs.ts`: Baisakh, Jestha, Ashadh, Shrawan, Bhadra, Ashwin, Kartik, Mangsir, Poush, Magh, Falgun, Chaitra.
- Comments: few, WHY only, one short line, simple English.
- Next 16: `params` and `searchParams` are Promises; pages use `PageProps<"/route">`. Read `node_modules/next/dist/docs/` before touching pages (AGENTS.md).
- Every fixture block carries the comment `// Verify against an official calendar before merging`.

## Review focus

1. A `/collect` sent at 00:30 Kathmandu on 1 Kartik (18:45 UTC the day before) must create a Kartik collection, not Ashwin. Pinned in Task 1 (`bs.test.ts` instants).
2. Hand-edited `?month=` (`2083-13`, `2083-6`, `2082-12`, `2100-01`, arrays, future months) falls back to the current month and never throws. Pinned in Task 2 (`months.test.ts`).
3. A late payment (sent in Kartik for Ashwin's grocery) counts in Kartik's "Paid in" but marks Ashwin's collection paid. Pinned in Task 2 (`source.test.ts` settlement example).
4. A past overspent month shows "Closed over by …" and never offers `/collect extra`. Pinned in Task 4 (`views.test.ts`).
5. Stepping months on Expenses keeps the member filter. Pinned in Task 4 (`expenses-href.test.ts`).

---

## Step 0: Inspect (read-only)

Change nothing in this step. Record the results in the PR description.

- [ ] **0.1 Branch and tree.** Run `git status` and `git log --oneline -5`. Expect a clean tree on `feat/migrating-to-bs-date` at or after `b616bb6`. If there are uncommitted changes, stop and ask.
- [ ] **0.2 Next docs.** Read the guides in `node_modules/next/dist/docs/` for `searchParams`, `PageProps` and Server Components. Note any deprecation that touches `src/app/(dashboard)/**/page.tsx`.
- [ ] **0.3 Usages.** Grep `src/` (skip `src/generated`) and confirm this list. If anything differs, stop and update the plan.
  - `months.ts` exports: used by `day-ranges.ts`, `format.ts` (`KATHMANDU_OFFSET_MS`), `fixtures.ts` (`shiftMonth`), `collections/page.tsx` and `month-switcher.tsx` (`monthName`, `monthNav`, `isCurrentMonth`, `resolveMonth`), `views.ts` (`monthName`), tests `months.test.ts`, `source.test.ts`, `prisma-source.db.test.ts` (`monthRange`).
  - `day-ranges.ts`: used only by `expenses/page.tsx`, `date-range-picker.tsx`, `expenses-href.ts` and its own test.
  - `Collection.month`: `route.ts` (`/collect` create and lookup, unknown-collection reply), `prisma-source.ts` (`collectionsForMonth`, `firstCollectionMonth`, `paymentsForMonth`), `standings.ts` (`stillOwed` sorts by it), `collections.ts` (`pickCollection` sorts by it), `messages.ts` (reply text), `fixtures.ts`.
  - `kathmanduDay`: `format.ts`, `swaps.ts`, `messages.ts`, `views.ts`, `expenses/page.tsx`, tests.
  - `formatDayMonth`: `format.ts`, `day-ranges.ts`, `messages.ts`, `views.ts`, `swaps.test.ts`.
  - `react-day-picker`: only `components/ui/calendar.tsx` and `date-range-picker.tsx`. `calendar.tsx` is imported only by `date-range-picker.tsx`.
  - `date-fns`: expect zero imports in `src/`. If zero, it is removed with `react-day-picker` in Task 4.
  - `potTotals` / `firstCollectionMonth`: `source.ts`, `prisma-source.ts`, `(home)/page.tsx`, `collections/page.tsx`, `source.test.ts`, `prisma-source.db.test.ts`, `room.db.test.ts`.
- [ ] **0.4 Bot.** Read `src/app/api/telegram_webhook/route.ts:160-221`. Confirm `/collect` names the month from `ctx.msg.date` and the unknown-collection reply uses `monthOf(sentAt)`.
- [ ] **0.5 Preview scenarios.** Read `src/lib/dashboard/fixtures.ts:88-160` and `source.ts:19-41`. Confirm every scenario builds rows relative to `now`, and that only `current = monthOf(now)` and `previous = shiftMonth(current, -1)` name months. Confirm the oldest fixture row is 129 days back (swap `s1`), so `now` must be at least 129 days after 2026-04-14 (true from 2026-08-21).
- [ ] **0.6 BS 2084 data.** Open Hamro Patro (or the official Nepal Panchanga Nirnayak Samiti calendar) and one more independent source. Record the AD start date of all 12 months of BS 2084 and the 12 month lengths. Confirm 1 Baisakh 2084 = 2027-04-14 (it follows from 2083 having 365 days). If the two sources disagree on any month, stop and ask. These 12 lengths go into `MONTH_LENGTHS[2084]` in Task 1.
- [ ] **0.7 Cross-check package.** `npm view @sbmdkl/nepali-date-converter` should show MIT, about 44 KB unpacked, ESM and UMD exports, BS range 1978-2099. Its `adToBs("YYYY-MM-DD")` is used; its `bsToAd` is not, because of the timezone bug. Runtime has no package, so the Server Component check is moot: `bs.ts` is plain TypeScript.
- [ ] **0.8 Data guard.** With read-only access to production, run:

  ```sql
  SELECT id, label, month, "createdAt" FROM "Collection" ORDER BY "createdAt";
  ```

  Every `month` below `'2050'` is an AD key the old bot wrote after the reset. Note them for Task 3, Step 6.
- [ ] **0.9 Timezone switch.** In Git Bash run `TZ=America/New_York node -e "console.log(new Date(0).getHours())"`. Expect `19`. If it prints something else, `TZ` is ignored on this machine; run the three-timezone suite in WSL or CI instead.

---

## File map

| File | Change | Task |
|---|---|---|
| `src/lib/bs.ts` | Create: table, conversions, month keys, display | 1 |
| `src/lib/bs.test.ts` | Create: all calendar fixtures | 1 |
| `package.json` | Add devDependency `@sbmdkl/nepali-date-converter`; remove `react-day-picker` (and `date-fns` if unused) | 1, 4 |
| `src/lib/months.ts` (+test) | Rewrite on BS keys; add `earliestMonth` | 2 |
| `src/lib/day-ranges.ts` | Take a private AD month step until deleted; import offset from `bs.ts` | 2, deleted 4 |
| `src/lib/format.ts` (+test) | Offset import (2); BS day labels (4) | 2, 4 |
| `src/lib/dashboard/rows.ts` | Add `MonthTotals` | 2 |
| `src/lib/dashboard/standings.ts` (+test) | Add `monthPot` | 2 |
| `src/lib/dashboard/source.ts` (+test) | Replace `potTotals`/`firstCollectionMonth` with `monthTotals`/`firstMonth` | 2 |
| `src/lib/dashboard/prisma-source.ts` (+db tests, `room.db.test.ts`) | Same two methods in SQL | 2 |
| `src/lib/dashboard/fixtures.ts` | BS month keys | 2 |
| `src/app/(dashboard)/(home)/page.tsx`, `collections/page.tsx` | Minimal wiring (2); summary UI (4) | 2, 4 |
| `src/app/api/telegram_webhook/route.ts` | `bsMonthOf` | 3 |
| `src/lib/messages.ts` (+test) | BS month names, BS swap dates, help line | 3 |
| `src/lib/collections.ts` (+test) | Delete `monthOf` | 3 |
| `src/lib/dashboard/views.ts` (+test) | `potView(pot, month, current)`, BS dates | 4 |
| `src/components/roomly/pot-card.tsx`, `month-switcher.tsx`, `expenses-href.ts` (+new test) | Summary card labels, `hrefFor`, month query | 4 |
| `src/app/(dashboard)/expenses/page.tsx` | Month stepper | 4 |
| `src/lib/swaps.ts` (+test) | Delete `formatDayMonth` | 4 |
| `src/components/roomly/date-range-picker.tsx`, `src/components/ui/calendar.tsx`, `src/lib/day-ranges.ts`, `src/lib/day-ranges.test.ts` | Delete | 4 |

---

## Task 1: `bs.ts` and its fixtures (commit 1)

**Files:** create `src/lib/bs.ts`, `src/lib/bs.test.ts`; modify `package.json`.

**Produces (later tasks rely on these exact names):**

```ts
export const KATHMANDU_OFFSET_MS: number;
export const BS_MONTH_NAMES: readonly string[]; // 12 canonical names
export type BsDate = { year: number; month: number; day: number };
export function daysInBsMonth(year: number, month: number): number;
export function adToBs(day: string): BsDate;            // "YYYY-MM-DD" Kathmandu calendar day
export function bsToAd(date: BsDate): string;           // "YYYY-MM-DD"
export function bsDateOf(instant: Date): BsDate;
export function bsMonthOf(instant: Date): string;       // "2083-06"
export function bsMonthBounds(key: string): { start: Date; end: Date }; // end exclusive
export function shiftBsMonth(key: string, delta: number): string;
export function isBsMonthKey(value: unknown): value is string;
export function bsMonthName(key: string): string;       // "Ashwin 2083"
export function formatBsDay(instant: Date, now: Date): string; // "17 Ashwin" or "30 Chaitra 2083"
export function bsTableEnd(): Date;                     // exclusive end of the last table year
```

- [ ] **Step 1: Add the cross-check package.** `npm install -D @sbmdkl/nepali-date-converter`.

- [ ] **Step 2: Write the failing tests** in `src/lib/bs.test.ts`:

```ts
import { adToBs as packageAdToBs } from "@sbmdkl/nepali-date-converter";
import { describe, expect, it } from "vitest";

import {
  adToBs,
  BS_MONTH_NAMES,
  bsDateOf,
  bsMonthBounds,
  bsMonthName,
  bsMonthOf,
  bsTableEnd,
  bsToAd,
  daysInBsMonth,
  formatBsDay,
  isBsMonthKey,
  shiftBsMonth,
  type BsDate,
} from "./bs";

const MS_PER_DAY = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");
const ymd = ({ year, month, day }: BsDate) => `${year}-${pad(month)}-${pad(day)}`;
const bs = (value: string): BsDate => {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
};

// Verify against an official calendar before merging
const MONTH_STARTS_2083 = [
  ["2083-01", "2026-04-14", 31],
  ["2083-02", "2026-05-15", 31],
  ["2083-03", "2026-06-15", 32],
  ["2083-04", "2026-07-17", 31],
  ["2083-05", "2026-08-17", 31],
  ["2083-06", "2026-09-17", 31],
  ["2083-07", "2026-10-18", 30],
  ["2083-08", "2026-11-17", 29],
  ["2083-09", "2026-12-16", 30],
  ["2083-10", "2027-01-15", 29],
  ["2083-11", "2027-02-13", 30],
  ["2083-12", "2027-03-15", 30],
] as const;

describe("adToBs and bsToAd", () => {
  // Verify against an official calendar before merging
  it.each([
    ["2026-04-14", "2083-01-01"],
    ["2026-05-01", "2083-01-18"],
    ["2026-09-14", "2083-05-29"],
    ["2026-09-17", "2083-06-01"],
    ["2026-10-01", "2083-06-15"],
    ["2026-10-03", "2083-06-17"],
    ["2026-10-17", "2083-06-31"],
    ["2026-10-18", "2083-07-01"],
    ["2026-11-10", "2083-07-24"],
    ["2026-12-30", "2083-09-15"],
    ["2027-02-07", "2083-10-24"],
    ["2027-03-09", "2083-11-25"],
    ["2027-04-13", "2083-12-30"],
  ])("converts %s to %s and back", (ad, bsDay) => {
    expect(ymd(adToBs(ad))).toBe(bsDay);
    expect(bsToAd(bs(bsDay))).toBe(ad);
  });

  // Verify against an official calendar before merging
  it.each(MONTH_STARTS_2083)("round-trips the first and last day of %s", (key, startAd, length) => {
    const [year, month] = key.split("-").map(Number);
    expect(bsToAd({ year, month, day: 1 })).toBe(startAd);
    expect(ymd(adToBs(startAd))).toBe(`${key}-01`);
    const lastAd = bsToAd({ year, month, day: length });
    expect(ymd(adToBs(lastAd))).toBe(`${key}-${pad(length)}`);
  });

  it("accepts day 32 only where the month has it", () => {
    expect(bsToAd(bs("2083-03-32"))).toBe("2026-07-16");
    expect(() => bsToAd(bs("2083-04-32"))).toThrow(RangeError);
  });

  it.each(["2083-00-10", "2083-13-01", "2083-07-31", "2083-08-30", "2083-10-30", "2083-06-00"])(
    "rejects %s",
    (value) => {
      expect(() => bsToAd(bs(value))).toThrow(RangeError);
    },
  );

  it("refuses days outside the table", () => {
    expect(() => adToBs("2026-04-13")).toThrow(RangeError);
    expect(() => bsMonthOf(new Date("2026-04-13T18:14:59.999Z"))).toThrow(RangeError);
  });

  it("agrees with @sbmdkl/nepali-date-converter on every day of 2083", () => {
    for (let day = Date.UTC(2026, 3, 14); day < Date.UTC(2027, 3, 14); day += MS_PER_DAY) {
      const ad = new Date(day).toISOString().slice(0, 10);
      expect(String(packageAdToBs(ad))).toBe(ymd(adToBs(ad)));
    }
  });
});

describe("daysInBsMonth", () => {
  // Verify against an official calendar before merging
  it.each(MONTH_STARTS_2083)("gives %s its length", (key, _startAd, length) => {
    const [year, month] = key.split("-").map(Number);
    expect(daysInBsMonth(year, month)).toBe(length);
  });

  it("covers 29, 30, 31 and 32 day months", () => {
    expect([daysInBsMonth(2083, 8), daysInBsMonth(2083, 7), daysInBsMonth(2083, 6), daysInBsMonth(2083, 3)]).toEqual([
      29, 30, 31, 32,
    ]);
  });
});

describe("bsMonthOf", () => {
  // Verify against an official calendar before merging
  it.each([
    ["2026-09-16T18:14:59.000Z", "2083-05"],
    ["2026-09-16T18:14:59.999Z", "2083-05"],
    ["2026-09-16T18:15:00.000Z", "2083-06"],
    ["2026-10-17T18:14:59.000Z", "2083-06"],
    ["2026-10-17T18:15:00.000Z", "2083-07"],
    // 00:30 on 1 Kartik in Kathmandu; a UTC server still says 17 Oct
    ["2026-10-17T18:45:00.000Z", "2083-07"],
    ["2027-04-13T18:14:59.000Z", "2083-12"],
    ["2027-04-13T18:15:00.000Z", "2084-01"],
  ])("puts %s in %s", (utc, key) => {
    expect(bsMonthOf(new Date(utc))).toBe(key);
  });

  it("keeps one BS month across two AD months", () => {
    expect(bsMonthOf(new Date("2026-09-30T06:00:00.000Z"))).toBe("2083-06");
    expect(bsMonthOf(new Date("2026-10-01T06:00:00.000Z"))).toBe("2083-06");
  });

  it("reads the day in Kathmandu, not UTC", () => {
    expect(ymd(bsDateOf(new Date("2026-10-01T20:00:00.000Z")))).toBe("2083-06-16");
  });
});

describe("bsMonthBounds", () => {
  // Verify against an official calendar before merging
  it.each([
    ["2083-06", "2026-09-16T18:15:00.000Z", "2026-10-17T18:15:00.000Z"],
    ["2083-07", "2026-10-17T18:15:00.000Z", "2026-11-16T18:15:00.000Z"],
    ["2083-12", "2027-03-14T18:15:00.000Z", "2027-04-13T18:15:00.000Z"],
  ])("bounds %s by Kathmandu midnights", (key, start, end) => {
    const bounds = bsMonthBounds(key);
    expect([bounds.start.toISOString(), bounds.end.toISOString()]).toEqual([start, end]);
  });

  it.each(MONTH_STARTS_2083.map(([key]) => key))("agrees with bsMonthOf for %s", (key) => {
    const { start, end } = bsMonthBounds(key);
    expect(bsMonthOf(start)).toBe(key);
    expect(bsMonthOf(new Date(end.getTime() - 1))).toBe(key);
    expect(bsMonthOf(end)).toBe(shiftBsMonth(key, 1));
  });
});

describe("shiftBsMonth", () => {
  it.each([
    ["2083-12", 1, "2084-01"],
    ["2084-01", -1, "2083-12"],
    ["2083-06", 1, "2083-07"],
    ["2083-01", -1, "2082-12"],
    ["2083-03", 12, "2084-03"],
    ["2083-06", -18, "2081-12"],
  ])("moves %s by %i to %s", (key, delta, expected) => {
    expect(shiftBsMonth(key, delta)).toBe(expected);
  });
});

describe("isBsMonthKey", () => {
  it.each(["2083-01", "2083-06", "2084-12"])("accepts %s", (value) => {
    expect(isBsMonthKey(value)).toBe(true);
  });

  it.each([["2083-13"], ["2083-00"], ["2083-6"], ["abc"], [""], ["1899-01"], ["2100-01"], ["2082-12"], [["2083-06"]], [null], [undefined]])(
    "rejects %j",
    (value) => {
      expect(isBsMonthKey(value)).toBe(false);
    },
  );
});

describe("bsMonthName", () => {
  it("uses the canonical names", () => {
    expect(BS_MONTH_NAMES).toEqual([
      "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
      "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
    ]);
  });

  it.each([
    ["2083-01", "Baisakh 2083"],
    ["2083-06", "Ashwin 2083"],
    ["2083-12", "Chaitra 2083"],
  ])("names %s as %s", (key, name) => {
    expect(bsMonthName(key)).toBe(name);
  });
});

describe("formatBsDay", () => {
  const now = new Date("2026-10-03T06:00:00.000Z");

  it.each([
    ["2026-10-03T06:00:00.000Z", "17 Ashwin"],
    ["2026-09-16T18:15:00.000Z", "1 Ashwin"],
    ["2026-07-16T06:00:00.000Z", "32 Ashadh"],
    ["2027-04-14T06:00:00.000Z", "1 Baisakh 2084"],
  ])("shows %s as %s", (utc, label) => {
    expect(formatBsDay(new Date(utc), now)).toBe(label);
  });
});

describe("calendar table", () => {
  // Fails early so next year's calendar is added before it is needed
  it("covers at least 90 more days", () => {
    expect(bsTableEnd().getTime() - Date.now()).toBeGreaterThan(90 * MS_PER_DAY);
  });
});
```

  Also add `MONTH_STARTS_2084` from Step 0.6 (12 rows, same shape) with the same "round-trips the first and last day" `it.each`, under the comment `// Provisional: verify against the official 2084 calendar before merging`. This is the loud failure if a year is ever added without its month starts.

- [ ] **Step 3: Run and watch it fail.** `npx vitest run src/lib/bs.test.ts`. Expected: fails to resolve `./bs`.

- [ ] **Step 4: Write `src/lib/bs.ts`.** Fill `2084` with the 12 lengths recorded in Step 0.6.

```ts
// Nepal has no daylight saving, so Kathmandu is always UTC+5:45
export const KATHMANDU_OFFSET_MS = (5 * 60 + 45) * 60_000;
const MS_PER_DAY = 86_400_000;
const KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const BS_MONTH_NAMES = [
  "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
] as const;

// Month lengths come from the published calendar; no formula exists
const MONTH_LENGTHS: Record<number, readonly number[]> = {
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  // Provisional until the official 2084 calendar is published
  2084: [/* the 12 lengths from Step 0.6 */],
};
const FIRST_YEAR = 2083;
// 1 Baisakh 2083 is 2026-04-14, counted in days since 1970-01-01
const FIRST_DAY = Date.UTC(2026, 3, 14) / MS_PER_DAY;

export type BsDate = { year: number; month: number; day: number };

function sumOf(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function lengthsOf(year: number): readonly number[] {
  const lengths = MONTH_LENGTHS[year];
  if (!lengths) throw new RangeError(`BS year ${year} is not in the calendar table`);
  return lengths;
}

export function daysInBsMonth(year: number, month: number): number {
  return lengthsOf(year)[month - 1];
}

function bsToDayNumber({ year, month, day }: BsDate): number {
  if (month < 1 || month > 12 || day < 1 || day > daysInBsMonth(year, month)) {
    throw new RangeError(`Invalid BS date ${year}-${month}-${day}`);
  }
  let days = FIRST_DAY;
  for (let earlier = FIRST_YEAR; earlier < year; earlier++) days += sumOf(lengthsOf(earlier));
  return days + sumOf(lengthsOf(year).slice(0, month - 1)) + day - 1;
}

function dayNumberToBs(dayNumber: number): BsDate {
  let rest = dayNumber - FIRST_DAY;
  if (rest < 0) throw new RangeError("Date is before the BS calendar table");
  for (let year = FIRST_YEAR; ; year++) {
    const lengths = lengthsOf(year);
    for (let index = 0; index < 12; index++) {
      if (rest < lengths[index]) return { year, month: index + 1, day: rest + 1 };
      rest -= lengths[index];
    }
  }
}

function kathmanduDayNumber(instant: Date): number {
  return Math.floor((instant.getTime() + KATHMANDU_OFFSET_MS) / MS_PER_DAY);
}

export function adToBs(day: string): BsDate {
  const [year, month, date] = day.split("-").map(Number);
  return dayNumberToBs(Date.UTC(year, month - 1, date) / MS_PER_DAY);
}

export function bsToAd(date: BsDate): string {
  return new Date(bsToDayNumber(date) * MS_PER_DAY).toISOString().slice(0, 10);
}

export function bsDateOf(instant: Date): BsDate {
  return dayNumberToBs(kathmanduDayNumber(instant));
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function parseKey(key: string): { year: number; month: number } {
  const [year, month] = key.split("-").map(Number);
  return { year, month };
}

export function bsMonthOf(instant: Date): string {
  const { year, month } = bsDateOf(instant);
  return monthKey(year, month);
}

// Kathmandu midnight on day 1, which is 18:15 UTC the day before
export function bsMonthBounds(key: string): { start: Date; end: Date } {
  const { year, month } = parseKey(key);
  const start = bsToDayNumber({ year, month, day: 1 }) * MS_PER_DAY - KATHMANDU_OFFSET_MS;
  return { start: new Date(start), end: new Date(start + daysInBsMonth(year, month) * MS_PER_DAY) };
}

// Steps the key, never a date, so day 32 can never clamp
export function shiftBsMonth(key: string, delta: number): string {
  const { year, month } = parseKey(key);
  const index = year * 12 + month - 1 + delta;
  return monthKey(Math.floor(index / 12), (index % 12) + 1);
}

// URLs are user input; only months the table knows are valid
export function isBsMonthKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = KEY_PATTERN.exec(value);
  return match !== null && Number(match[1]) in MONTH_LENGTHS;
}

export function bsMonthName(key: string): string {
  const { year, month } = parseKey(key);
  return `${BS_MONTH_NAMES[month - 1]} ${year}`;
}

export function formatBsDay(instant: Date, now: Date): string {
  const { year, month, day } = bsDateOf(instant);
  const label = `${day} ${BS_MONTH_NAMES[month - 1]}`;
  return year === bsDateOf(now).year ? label : `${label} ${year}`;
}

export function bsTableEnd(): Date {
  const lastYear = Math.max(...Object.keys(MONTH_LENGTHS).map(Number));
  return bsMonthBounds(monthKey(lastYear, 12)).end;
}
```

- [ ] **Step 5: Run and watch it pass.** `npx vitest run src/lib/bs.test.ts`. If the package test fails, first check its return shape with `node -e "import('@sbmdkl/nepali-date-converter').then(m => console.log(m.adToBs('2026-10-03')))"`. If it is not a `"YYYY-MM-DD"` string, change only the `String(packageAdToBs(ad))` expression to build that string. Never change the vendored table to make the package agree; ask instead.
- [ ] **Step 6: Run under three timezones** (Git Bash): `TZ=UTC npx vitest run src/lib/bs.test.ts`, `TZ=Asia/Kathmandu …`, `TZ=America/New_York …`. All pass.
- [ ] **Step 7: Run `npm test` and `npm run lint`.** Both pass.
- [ ] **Commit boundary (user runs):** `feat: add BS calendar module with verified 2083 table`

---

## Task 2: Month helpers, data source and fixtures (commit 2)

**Consumes:** Task 1's `bs.ts` exports.

**Produces:**

```ts
// src/lib/months.ts
export { bsMonthName as monthName } from "./bs";
export function isCurrentMonth(month: string, now: Date): boolean;
export function resolveMonth(param: string | string[] | undefined, now: Date): string;
export function monthNav(month: string, now: Date, floor: string | null): { previous: string | null; next: string | null };
export function earliestMonth(instants: Date[], monthKeys: string[]): string | null;

// src/lib/dashboard/rows.ts
export type MonthTotals = { openingBalance: Decimal; paidBefore: Decimal; spentBefore: Decimal; paidIn: Decimal; spent: Decimal };

// src/lib/dashboard/standings.ts
export function monthPot(totals: MonthTotals): PotTotals;

// src/lib/dashboard/source.ts (DashboardSource)
monthTotals(start: Date, end: Date): Promise<MonthTotals>;  // replaces potTotals()
firstMonth(): Promise<string | null>;                      // replaces firstCollectionMonth()
```

- [ ] **Step 1: Rewrite `src/lib/months.test.ts`** (the AD `monthRange`/`shiftMonth` tests go; `bs.test.ts` covers bounds and shifts):

```ts
import { describe, expect, it } from "vitest";

import { earliestMonth, isCurrentMonth, monthName, monthNav, resolveMonth } from "./months";

// 10 Ashwin 2083 in Kathmandu
const now = new Date("2026-09-26T06:00:00.000Z");

describe("resolveMonth", () => {
  it.each([
    [undefined, "2083-06"],
    ["2083-05", "2083-05"],
    ["2083-01", "2083-01"],
    ["2083-07", "2083-06"],
    ["2083-13", "2083-06"],
    ["2083-00", "2083-06"],
    ["2083-6", "2083-06"],
    ["2082-12", "2083-06"],
    ["2100-01", "2083-06"],
    ["", "2083-06"],
    ["abc", "2083-06"],
    [["2083-05", "2083-04"], "2083-06"],
  ])("reads %j as %s", (param, expected) => {
    expect(resolveMonth(param, now)).toBe(expected);
  });

  it("accepts Kartik once it is Kartik in Kathmandu", () => {
    expect(resolveMonth("2083-07", new Date("2026-10-17T18:15:00.000Z"))).toBe("2083-07");
  });
});

describe("isCurrentMonth", () => {
  it("flips at Kathmandu midnight, not UTC midnight", () => {
    expect(isCurrentMonth("2083-06", new Date("2026-10-17T18:14:59.999Z"))).toBe(true);
    expect(isCurrentMonth("2083-06", new Date("2026-10-17T18:15:00.000Z"))).toBe(false);
    expect(isCurrentMonth("2083-07", new Date("2026-10-17T18:15:00.000Z"))).toBe(true);
  });
});

describe("monthNav", () => {
  it("has no next month on the current month", () => {
    expect(monthNav("2083-06", now, "2083-01")).toEqual({ previous: "2083-05", next: null });
  });

  it("steps both ways from a past month", () => {
    expect(monthNav("2083-05", now, "2083-01")).toEqual({ previous: "2083-04", next: "2083-06" });
  });

  it("crosses the year boundary", () => {
    expect(monthNav("2083-01", now, "2082-06")).toEqual({ previous: "2082-12", next: "2083-02" });
  });

  it("stops at the first month with a record", () => {
    expect(monthNav("2083-04", now, "2083-04")).toEqual({ previous: null, next: "2083-05" });
  });

  it("has no earlier month before the first record", () => {
    expect(monthNav("2083-02", now, "2083-04")).toEqual({ previous: null, next: "2083-03" });
  });

  it("goes nowhere back without any record", () => {
    expect(monthNav("2083-06", now, null)).toEqual({ previous: null, next: null });
  });
});

describe("monthName", () => {
  it("names the BS month and year", () => {
    expect(monthName("2083-06")).toBe("Ashwin 2083");
  });
});

describe("earliestMonth", () => {
  it("picks the oldest of record times and collection months", () => {
    const kartik = new Date("2026-10-20T06:00:00.000Z");
    const bhadra = new Date("2026-08-20T06:00:00.000Z");
    expect(earliestMonth([kartik, bhadra], ["2083-06"])).toBe("2083-05");
    expect(earliestMonth([kartik], ["2083-04"])).toBe("2083-04");
  });

  it("buckets a record by Kathmandu time", () => {
    expect(earliestMonth([new Date("2026-09-16T18:15:00.000Z")], [])).toBe("2083-06");
  });

  it("is null without records", () => {
    expect(earliestMonth([], [])).toBeNull();
  });
});
```

- [ ] **Step 2: Rewrite `src/lib/months.ts`:**

```ts
import { bsMonthOf, isBsMonthKey, shiftBsMonth } from "./bs";

export { bsMonthName as monthName } from "./bs";

export function isCurrentMonth(month: string, now: Date): boolean {
  return month === bsMonthOf(now);
}

// Future months have nothing to show, so they fall back like bad input
export function resolveMonth(param: string | string[] | undefined, now: Date): string {
  const current = bsMonthOf(now);
  if (!isBsMonthKey(param) || param > current) return current;
  return param;
}

// Nothing exists before the first record, so previous stops there
export function monthNav(
  month: string,
  now: Date,
  floor: string | null,
): { previous: string | null; next: string | null } {
  return {
    previous: floor !== null && month > floor ? shiftBsMonth(month, -1) : null,
    next: isCurrentMonth(month, now) ? null : shiftBsMonth(month, 1),
  };
}

export function earliestMonth(instants: Date[], monthKeys: string[]): string | null {
  return [...instants.map(bsMonthOf), ...monthKeys].sort()[0] ?? null;
}
```

- [ ] **Step 3: Keep the old range code compiling until Task 4 deletes it.** In `src/lib/day-ranges.ts` import `KATHMANDU_OFFSET_MS` from `"./bs"` and replace the `shiftMonth` import with this private copy (it dies with the file in Task 4):

```ts
function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7);
}
```

  In `src/lib/format.ts` import `KATHMANDU_OFFSET_MS` from `"./bs"` instead of `"./months"`.

- [ ] **Step 4: Add `MonthTotals`** to `src/lib/dashboard/rows.ts`:

```ts
export type MonthTotals = {
  openingBalance: Decimal;
  paidBefore: Decimal;
  spentBefore: Decimal;
  paidIn: Decimal;
  spent: Decimal;
};
```

- [ ] **Step 5: Write failing `monthPot` tests** in `src/lib/dashboard/standings.test.ts` (reuse the file's `d` helper; add `monthPot` to the import):

```ts
describe("monthPot", () => {
  const month = (paidBefore: string, spentBefore: string, paidIn: string, spent: string) =>
    monthPot({ openingBalance: d("1000"), paidBefore: d(paidBefore), spentBefore: d(spentBefore), paidIn: d(paidIn), spent: d(spent) });

  it("opens with everything before the month", () => {
    const pot = month("6000", "200", "3000", "450.75");
    expect([pot.openingBalance, pot.paidIn, pot.spent].map((amount) => amount.toFixed(2))).toEqual([
      "6800.00",
      "3000.00",
      "450.75",
    ]);
    expect(potSummary(pot, 4).left.toFixed(2)).toBe("9349.25");
  });

  it("lets an overspent month close below zero", () => {
    const summary = potSummary(month("0", "0", "500", "2300.50"), 4);
    expect(summary.left.toFixed(2)).toBe("-800.50");
    expect(summary.shortBy?.toFixed(2)).toBe("800.50");
    expect(summary.collectEach?.toFixed(0)).toBe("201");
  });

  it("closes an empty month at its opening", () => {
    expect(potSummary(month("9500", "750.50", "0", "0"), 4).left.toFixed(2)).toBe("9749.50");
  });
});
```

- [ ] **Step 6: Add `monthPot`** to `src/lib/dashboard/standings.ts` (import `MonthTotals` from `./rows`):

```ts
// The opening pot is all history before the month; nothing is stored
export function monthPot(totals: MonthTotals): PotTotals {
  return {
    openingBalance: totals.openingBalance.plus(totals.paidBefore).minus(totals.spentBefore),
    paidIn: totals.paidIn,
    spent: totals.spent,
  };
}
```

- [ ] **Step 7: Update `DashboardSource` and `memorySource`** in `src/lib/dashboard/source.ts`. Replace `potTotals()` and `firstCollectionMonth()`:

```ts
export type DashboardSource = {
  monthTotals(start: Date, end: Date): Promise<MonthTotals>;
  members(): Promise<UserRow[]>;
  allCollections(): Promise<CollectionRow[]>;
  collectionsForMonth(month: string): Promise<CollectionRow[]>;
  // Oldest BS month with an expense, a payment or a collection
  firstMonth(): Promise<string | null>;
  latestExpenses(limit: number): Promise<ExpenseRow[]>;
  expensesBetween(start: Date, end: Date): Promise<ExpenseRow[]>;
  latestPayments(limit: number): Promise<PaymentRow[]>;
  paymentsForMonth(month: string): Promise<PaymentRow[]>;
  // Oldest first, so each item's runs come in order
  swaps(): Promise<SwapRow[]>;
};
```

  In `memorySource` (import `earliestMonth` from `"../months"`):

```ts
    async monthTotals(start, end) {
      const before = (at: Date) => at < start;
      const inside = (at: Date) => at >= start && at < end;
      const paid = (keep: (at: Date) => boolean) =>
        sum(payments.filter((payment) => keep(payment.paidAt)).map((payment) => payment.amount));
      const spent = (keep: (at: Date) => boolean) =>
        sum(data.expenses.filter((expense) => keep(expense.createdAt)).map((expense) => expense.amount));
      return {
        openingBalance: data.openingBalance,
        paidBefore: paid(before),
        spentBefore: spent(before),
        paidIn: paid(inside),
        spent: spent(inside),
      };
    },
    async firstMonth() {
      return earliestMonth(
        [...data.expenses.map((expense) => expense.createdAt), ...payments.map((payment) => payment.paidAt)],
        data.collections.map((collection) => collection.month),
      );
    },
```

- [ ] **Step 8: Same methods in `src/lib/dashboard/prisma-source.ts`** (import `earliestMonth` from `"../months"`), replacing `potTotals` and `firstCollectionMonth`:

```ts
    async monthTotals(start, end) {
      const paid = (paidAt: { gte?: Date; lt: Date }) =>
        prisma.contribution.aggregate({ where: { groupId, paidAt }, _sum: { amount: true } });
      const spent = (createdAt: { gte?: Date; lt: Date }) =>
        prisma.expense.aggregate({ where: { groupId, createdAt }, _sum: { amount: true } });
      const [paidBefore, spentBefore, paidIn, spentIn] = await Promise.all([
        paid({ lt: start }),
        spent({ lt: start }),
        paid({ gte: start, lt: end }),
        spent({ gte: start, lt: end }),
      ]);
      return {
        openingBalance: room.openingBalance,
        paidBefore: paidBefore._sum.amount ?? ZERO,
        spentBefore: spentBefore._sum.amount ?? ZERO,
        paidIn: paidIn._sum.amount ?? ZERO,
        spent: spentIn._sum.amount ?? ZERO,
      };
    },
    async firstMonth() {
      const [expense, payment, collection] = await Promise.all([
        prisma.expense.findFirst({ where: { groupId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
        prisma.contribution.findFirst({ where: { groupId }, orderBy: { paidAt: "asc" }, select: { paidAt: true } }),
        prisma.collection.findFirst({ where: { groupId }, orderBy: { month: "asc" }, select: { month: true } }),
      ]);
      return earliestMonth(
        [expense?.createdAt, payment?.paidAt].filter((at): at is Date => at !== undefined),
        collection ? [collection.month] : [],
      );
    },
```

- [ ] **Step 9: Fixtures on BS keys.** In `src/lib/dashboard/fixtures.ts` replace the two imports with `import { bsMonthOf, shiftBsMonth } from "../bs";` and lines 90-91 with:

```ts
  const current = bsMonthOf(now);
  const previous = shiftBsMonth(current, -1);
```

- [ ] **Step 10: Minimal page wiring** so the build stays green.
  - `(home)/page.tsx`: compute `const month = bsMonthOf(now); const { start, end } = bsMonthBounds(month);`, call `source.monthTotals(start, end)` instead of `source.potTotals()`, and build `potView(potSummary(monthPot(totals), members.length))`.
  - `collections/page.tsx`: call `source.firstMonth()` instead of `source.firstCollectionMonth()`.

- [ ] **Step 11: Update `src/lib/dashboard/source.test.ts`.** `now` stays `2026-09-24T04:57:00.000Z` (8 Ashwin 2083). Import `bsMonthBounds`, `bsMonthOf` from `"../bs"`, `monthPot` from `"./standings"`, and add `const d = (value: string) => new Prisma.Decimal(value);` with `Prisma` from `"../../generated/prisma/browser"`.
  - In `load()`, replace `source.potTotals()` with `source.monthTotals(start, end)` for `bsMonthBounds(bsMonthOf(now))`, and build `pot: potSummary(monthPot(totals), members.length)`. Every existing `pot` expectation stays as written (14245.50, 1000.00, 8545.50, 18015.00, 2000.00, short by 1800.00 / 450 each), because the current month's closing equals the all-time pot.
  - Owed months become `["Ram", "wifi", "2083-05", "269.50"]`, `["Mina", "grocery", "2083-06", "2000.00"]`, `["Ram", "wifi", "2083-06", "1500.00"]`.
  - Rename "splits rows by Kathmandu month" to "splits rows by BS month" with: `expensesIn("2083-06")` → ids `e1`…`e8`; `expensesIn("2083-05")` → length 3; `expensesIn("2083-04")` → length 2; `expensesIn("2083-03")` → `[]`; `collectionsForMonth("2083-06")` → length 3; `firstMonth()` → `"2083-04"`; `paymentsForMonth("2083-06")` → the same 12 ids as today; `latestPayments`/`latestExpenses` unchanged.
  - `empty`: `firstMonth()` → `null`. `unpaid`: `paymentsForMonth("2083-06")` → `[]`. `day-one`: `collectionsForMonth("2083-06")` → length 3.
  - Add this test to `default data`:

```ts
  // Verify against an official calendar before merging
  it("carries Bhadra's closing into Ashwin's opening", async () => {
    const { source, members } = await load("default");
    const summary = async (month: string) => {
      const { start, end } = bsMonthBounds(month);
      const pot = monthPot(await source.monthTotals(start, end));
      return [pot.openingBalance, pot.paidIn, pot.spent, potSummary(pot, members.length).left].map((amount) =>
        amount.toFixed(2),
      );
    };
    expect(await summary("2083-05")).toEqual(["8050.00", "27730.50", "23300.00", "12480.50"]);
    expect(await summary("2083-06")).toEqual(["12480.50", "7700.00", "5935.00", "14245.50"]);
    expect(await summary("2083-03")).toEqual(["1000.00", "0.00", "0.00", "1000.00"]);
  });
```

  - Add the settlement example (from the skill's `fixtures.json`) as its own `describe`, using `memorySource` directly (import `memorySource` from `"./source"`, `collectionShares` from `"./standings"`, row types from `"./rows"`):

```ts
// Verify against an official calendar before merging
describe("settlement example", () => {
  const ram: UserRow = { id: "u1", displayName: "Ram", username: null };
  const expense = (id: string, createdAt: string, amount: string): ExpenseRow => ({
    id,
    description: id,
    amount: d(amount),
    createdAt: new Date(createdAt),
    user: ram,
  });
  const payment = (id: string, paidAt: string, amount: string): ContributionRow => ({
    id,
    userId: ram.id,
    amount: d(amount),
    paidAt: new Date(paidAt),
  });
  const source = memorySource({
    openingBalance: d("1000.00"),
    users: [ram],
    expenses: [
      expense("e1", "2026-09-16T18:14:59.999Z", "200.00"),
      expense("e2", "2026-09-16T18:15:00.000Z", "300.50"),
      expense("e3", "2026-10-17T18:14:59.999Z", "150.25"),
      expense("e4", "2026-10-17T18:15:00.000Z", "99.75"),
    ],
    collections: [
      {
        id: "c1",
        label: "grocery",
        month: "2083-05",
        amountPerPerson: d("6000"),
        contributions: [payment("p1", "2026-09-10T06:00:00.000Z", "6000.00")],
      },
      {
        id: "c2",
        label: "grocery",
        month: "2083-06",
        amountPerPerson: d("3500"),
        // p3 is late: paid in Kartik toward Ashwin's grocery
        contributions: [payment("p2", "2026-09-20T06:00:00.000Z", "3000.00"), payment("p3", "2026-10-18T06:00:00.000Z", "500.00")],
      },
    ],
    swaps: [],
  });

  async function summary(month: string) {
    const { start, end } = bsMonthBounds(month);
    const pot = monthPot(await source.monthTotals(start, end));
    return [pot.openingBalance, pot.paidIn, pot.spent, potSummary(pot, 1).left].map((amount) => amount.toFixed(2));
  }

  it.each([
    ["2083-06", ["6800.00", "3000.00", "450.75", "9349.25"]],
    ["2083-07", ["9349.25", "500.00", "99.75", "9749.50"]],
    ["2083-08", ["9749.50", "0.00", "0.00", "9749.50"]],
  ])("settles %s", async (month, expected) => {
    expect(await summary(month)).toEqual(expected);
  });

  it("counts a late payment in Kartik's cash but toward Ashwin's collection", async () => {
    const [ashwinGrocery] = await source.collectionsForMonth("2083-06");
    expect(collectionShares(ashwinGrocery, [ram])[0].status).toBe("paid");
    expect((await summary("2083-06"))[1]).toBe("3000.00");
  });
});
```

- [ ] **Step 12: Update the DB tests.** In `prisma-source.db.test.ts` import `bsMonthBounds` from `"../bs"` and `monthPot` from `"./standings"`; drop `monthRange`.
  - "reads an empty room": `monthTotals` for `bsMonthBounds("2083-06")` → `openingBalance` `1000.00`, the other four `0.00`; `firstMonth()` → `null`.
  - "never reads another group's rows": `otherWifi` month `"2083-05"`; bounds from `bsMonthBounds("2083-06")`; `monthTotals` → `paidIn` `0.00`, `spent` `200.00`; `collectionsForMonth("2083-05")` and `paymentsForMonth("2083-05")` → `[]`; `firstMonth()` → `"2083-06"` (only our own expense counts).
  - "splits expenses at Kathmandu midnight": move the boundary to Bhadra/Ashwin. `"last of Bhadra"` at `2026-09-16T18:14:59.999Z`; `bread` and `milk` at `2026-09-16T18:15:00.000Z`; `eggs` at `2026-09-18T03:00:00.000Z`. Use `ashwin = bsMonthBounds("2083-06")`, `bhadra = bsMonthBounds("2083-05")`. Expected lists keep their order.
  - "totals the pot in exact decimals": wifi month `"2083-06"`; use `monthTotals(bsMonthBounds("2083-06"))`; `spent.toString()` → `"0.3"`; `potSummary(monthPot(totals), members.length).left` → `"3500.20"`.
  - "reads collections by their month label": `augustWifi` → `bhadraWifi` month `"2083-05"`; grocery and `ashwinWifi` month `"2083-06"`; the late payment `paidAt` `2026-09-20T03:00:00.000Z` with comment `// Paid in Ashwin toward Bhadra's wifi`; on-time payment `2026-09-21T03:00:00.000Z`. `paymentsForMonth("2083-05")` → `[late.id]`; `paymentsForMonth("2083-06")` → `[onTime.id]`; `firstMonth()` → `"2083-05"`.
  - New test "sums a month's cash by paidAt and everything before it": `room("1000")`; one user; collections `"2083-05"` and `"2083-06"`; the settlement example's four expenses and three payments (p1 to the `2083-05` collection, p2 and p3 to `2083-06`). `monthTotals(bsMonthBounds("2083-06"))` → `paidBefore 6000.00, spentBefore 200.00, paidIn 3000.00, spent 450.75`; `monthTotals(bsMonthBounds("2083-07"))` → `paidBefore 9000.00, spentBefore 650.75, paidIn 500.00, spent 99.75`.
  - New test "starts the month arrows at the oldest record of any kind": expense `2026-10-20T06:00:00.000Z`, collection `"2083-06"`, a payment to it at `2026-08-20T06:00:00.000Z` → `firstMonth()` is `"2083-05"`.
  - In `room.db.test.ts` replace both `potTotals()` calls with `monthTotals(start, end)` for `bsMonthBounds("2083-06")`; the `openingBalance` expectations stay `0.00` and `250.00`.

- [ ] **Step 13: Run.** `npm test`, `npm run test:db`, `npm run lint`, `npm run build`. All pass. Run `npm test` under the three timezones.
- [ ] **Commit boundary (user runs):** `feat: bucket months, fixtures and pot totals by BS month`

---

## Task 3: Bot (commit 3)

**Consumes:** `bsMonthOf`, `bsMonthName`, `formatBsDay` from `src/lib/bs.ts`.

- [ ] **Step 1: Update `src/lib/messages.test.ts`** first:
  - `grocery` month `"2083-06"`.
  - "Created: grocery, 1500 each for Ashwin 2083" and "Created: wifi, 269.5 each for Ashwin 2083".
  - `'There\'s already a "grocery" collection for Ashwin 2083 (1500 each). Nothing changed.'`
  - Payment status: `"D: grocery (Ashwin 2083), 1000 of 1500, 500 still to pay"` and the same `(Ashwin 2083)` in the two other status tests.
  - Unknown label: `formatUnknownCollection("grocry", "2083-06", [grocery, { label: "wifi", month: "2083-06" }])` → `'I don\'t see a "grocry" collection. Open collections: grocery (Ashwin 2083), wifi (Ashwin 2083). To create one: /collect <label> <amount each>'`.
  - No collections: `formatUnknownCollection("grocery", "2083-07", [])` → `"There are no collections for Kartik 2083 yet. Create one with: /collect <label> <amount each>"`.
  - `formatSwapLasted` examples: `("gas", 1, "1 Kartik", "2 Kartik")` → `"… lasted 1 day (1 Kartik to 2 Kartik)."`; `("gas", 38, "15 Ashwin", "22 Kartik")` → `"… lasted 38 days (15 Ashwin to 22 Kartik)."`.
  - "measures only the last gap, with Kathmandu dates" (same three instants) → `"gas: new one started. The previous one lasted 38 days (15 Ashwin to 22 Kartik)."`
  - New help test: `expect(HELP_TEXT).toContain("- Months follow the Nepali calendar (BS): a collection belongs to the BS month it was created in.");`
- [ ] **Step 2: Run** `npx vitest run src/lib/messages.test.ts`. Expected: the updated tests fail.
- [ ] **Step 3: Update `src/lib/messages.ts`.** Import `bsMonthName, formatBsDay` from `"./bs"`; drop `kathmanduDay` and `formatDayMonth` imports.
  - Add the help line right after `- One person creates the month's collection (amount is per person): /collect grocery 1500`.
  - `formatCollectionCreated`: `` `Created: ${collection.label}, ${money(collection.amountPerPerson)} each for ${bsMonthName(collection.month)}` ``.
  - `formatCollectionExists`: same `bsMonthName(collection.month)` in place of `collection.month`.
  - `formatPaymentStatus`: `` `${name}: ${collection.label} (${bsMonthName(collection.month)}), …` ``.
  - `formatUnknownCollection`: `` `There are no collections for ${bsMonthName(month)} yet. …` `` and `` `${collection.label} (${bsMonthName(collection.month)})` ``.
  - `formatSwapSaved`:

```ts
  const latest = swapDates.at(-1)!;
  // The year shows only when the earlier swap was in another BS year
  const [from, to] = swapDates.slice(-2).map((date) => formatBsDay(date, latest));
```

- [ ] **Step 4: Update `route.ts`.** Replace `import { monthOf, pickCollection } from "@/lib/collections";` with `import { pickCollection } from "@/lib/collections";` and `import { bsMonthOf } from "@/lib/bs";`. Use `bsMonthOf(sentAt)` in `unknownCollectionReply` and `bsMonthOf(new Date(ctx.msg.date * 1000))` in `/collect`. `/paid` and `/new` logic does not change.
- [ ] **Step 5: Delete `monthOf`** and its `Intl` formatter from `src/lib/collections.ts`, and the `monthOf` `describe` from `collections.test.ts`. `kathmanduDay` stays. Grep `monthOf` in `src/`: expect zero hits.
- [ ] **Step 6: Deploy guard (runbook).** Run the Step 0.8 `SELECT` on production before deploying this commit, and again right after. For each row whose `month` is below `'2050'`, add 5:45 to `createdAt`, find that Kathmandu date in the 2083 month-start table, and write its BS key. Check for collisions first, both among the fixed rows and with rows the new bot already wrote under the same BS key:

  ```sql
  -- Must return no rows after you fill in the new keys
  WITH fix(id, month) AS (VALUES
    ('<id>', '<new BS key>')
  )
  SELECT c."groupId", c.label, fix.month, COUNT(*) FROM fix
  JOIN "Collection" c ON c.id = fix.id
  GROUP BY c."groupId", c.label, fix.month HAVING COUNT(*) > 1
  UNION ALL
  SELECT c."groupId", c.label, fix.month, 1 FROM fix
  JOIN "Collection" c ON c.id = fix.id
  JOIN "Collection" o ON o."groupId" = c."groupId" AND o.label = c.label AND o.month = fix.month AND o.id <> c.id;
  ```

  If it returns a row, two AD collections (for example "grocery" made 17-30 Sep and 1-3 Oct) map to one BS month. Do not merge money silently: rename one label (`grocery-2`) in the `UPDATE`, and tell the room. Until fixed, the dashboard shows such a row's raw AD key, never a wrong BS month name.

  Then, after a backup:

  ```sql
  BEGIN;
  UPDATE "Collection" SET month = '<new BS key>' WHERE id = '<id>' AND month = '<old AD key>';
  COMMIT;
  ```

  If the `SELECT` finds no AD keys (expected after the reset), skip this step and say so in the PR.
- [ ] **Step 7: Run** `npm test`, `npm run lint`, `npm run build`. All pass.
- [ ] **Commit boundary (user runs):** `feat: name bot collections by BS month`

---

## Task 4: Dashboard UI (commit 4)

**Consumes:** Task 1 and Task 2 exports.

**Produces:**

```ts
// src/lib/dashboard/views.ts
export type PotView = {
  title: string;      // "Ashwin 2083"
  current: boolean;
  over: boolean;
  status: string;     // "Left" | "Over budget" | "Closing" | "Closed over"
  headline: string;   // "Rs 14,245.50" | "Over by Rs 1,800.00" | "Closed over by Rs 1,800.00"
  opening: string;
  paidIn: string;
  spent: string;
  overspent: { each: string; command: string } | null;
};
export function potView(pot: PotSummary, month: string, current: boolean): PotView;
export function collectionView(row: CollectionRow, members: UserRow[], now: Date): CollectionView;

// src/components/roomly/expenses-href.ts
export type ExpensesQuery = { month: string; member: string | null; preview?: string | string[] };

// src/components/roomly/month-switcher.tsx
export function monthHref(month: string, preview: string | string[] | undefined): string;
export function MonthSwitcher(props: { month: string; now: Date; floor: string | null; hrefFor: (month: string) => string }): JSX.Element;
```

- [ ] **Step 1: Update the failing view and format tests.**
  - `format.test.ts`: `"2026-09-20T03:30:00.000Z"` → `"Sun 4 Ashwin"`; `formatWhen` → `"Sun 4 Ashwin, 9:15 AM"`. Add: `formatDayLabel(new Date("2027-04-13T06:00:00.000Z"), new Date("2027-04-20T06:00:00.000Z"))` → `"Tue 30 Chaitra 2083"`. (2027-04-13 is a Tuesday: 2026-04-14 was a Tuesday and 2083 has 365 days, so 2027-04-13 is 364 days later.)
  - `views.test.ts`, `collectionView(…, now)`: notes `"Rs 200.00 extra · last paid 6 Ashwin"`, `"Paid 31 Bhadra"`, `"Owes Rs 1,500.00"`, `"Paid 1 Ashwin"`; part payment `"Rs 3,000.00 of Rs 5,000.00 · last paid 3 Ashwin"`.
  - `groupExpensesByDay`: third group `["Sun 4 Ashwin", ["e6"]]`.
  - `earlierOwedLine` with month `"2083-05"` → `"Ram still owes Rs 269.50 for Wifi (Bhadra 2083)."`
  - `supplyViews`: since `"28 Bhadra"`, history `{ id: "s2", range: "6 Bhadra → 28 Bhadra", days: "22 days" }`, `{ id: "s1", range: "31 Ashadh → 6 Bhadra", days: "38 days" }`; the Kathmandu-day case since `"8 Ashwin"`.
  - `potView` block becomes:

```ts
describe("potView", () => {
  it("shows what is left this month and how it adds up", () => {
    expect(potView(potSummary(totals("1000", "24700", "22460"), 4), "2083-06", true)).toEqual({
      title: "Ashwin 2083",
      current: true,
      over: false,
      status: "Left",
      headline: "Rs 3,240.00",
      opening: "Rs 1,000.00",
      paidIn: "Rs 24,700.00",
      spent: "Rs 22,460.00",
      overspent: null,
    });
  });

  it("shows this month's overspend and the command to cover it", () => {
    expect(potView(potSummary(totals("1000", "20000", "22800"), 4), "2083-06", true)).toMatchObject({
      over: true,
      status: "Over budget",
      headline: "Over by Rs 1,800.00",
      overspent: { each: "Rs 450.00", command: "/collect extra 450" },
    });
  });

  it("calls a past month's bottom line its closing", () => {
    expect(potView(potSummary(totals("1000", "24700", "22460"), 4), "2083-05", false)).toMatchObject({
      title: "Bhadra 2083",
      over: false,
      status: "Closing",
      headline: "Rs 3,240.00",
      overspent: null,
    });
  });

  it("never offers /collect for a past overspent month", () => {
    expect(potView(potSummary(totals("1000", "20000", "22800"), 4), "2083-05", false)).toMatchObject({
      over: true,
      status: "Closed over",
      headline: "Closed over by Rs 1,800.00",
      overspent: null,
    });
  });
});
```

  - `source.test.ts` supplies test → `["Gas", "28 Bhadra", 12, ["38 days", "42 days", "38 days"]]`, `["Rice", "23 Bhadra", 17, ["29 days", "32 days"]]`, `["Water", "8 Ashwin", 1, []]`.
  - New `src/components/roomly/expenses-href.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { expensesHref } from "./expenses-href";

describe("expensesHref", () => {
  it("keeps the member and preview while stepping months", () => {
    expect(expensesHref({ month: "2083-05", member: "u1", preview: "low" })).toBe("?month=2083-05&member=u1&preview=low");
  });

  it("drops an empty member and an array preview", () => {
    expect(expensesHref({ month: "2083-06", member: null, preview: ["low", "empty"] })).toBe("?month=2083-06");
  });
});
```

- [ ] **Step 2: Run** `npm test`. Expected: the updated tests fail.
- [ ] **Step 3: `src/lib/format.ts`.** Import `formatBsDay` from `"./bs"`; drop the `formatDayMonth` import. In `formatDayLabel` return `` `${weekday} ${formatBsDay(date, now)}` ``. The weekday still comes from the Kathmandu AD day; it is the same day in both calendars.
- [ ] **Step 4: `src/lib/dashboard/views.ts`.** Import `formatBsDay` from `"../bs"`; drop `formatDayMonth`.
  - `memberNote(share, now)` uses `share.lastPaidAt ? formatBsDay(share.lastPaidAt, now) : ""`; `collectionView(row, members, now)` passes `now`.
  - In `supplyViews` add `const labels = runs.map((swap) => formatBsDay(swap.swappedAt, now));`, set `since: labels.at(-1)!` and `range: \`${labels[index]} → ${labels[index + 1]}\``. Day counts keep using `kathmanduDay`.
  - `potView`:

```ts
export function potView(pot: PotSummary, month: string, current: boolean): PotView {
  const over = pot.shortBy !== null;
  const overBy = pot.shortBy ? formatMoney(pot.shortBy) : "";
  return {
    title: monthName(month),
    current,
    over,
    status: current ? (over ? "Over budget" : "Left") : over ? "Closed over" : "Closing",
    headline: over ? `${current ? "Over" : "Closed over"} by ${overBy}` : formatMoney(pot.left),
    opening: formatMoney(pot.openingBalance),
    paidIn: formatMoney(pot.paidIn),
    spent: formatMoney(pot.spent),
    // A past month can no longer be topped up with /collect
    overspent: current && pot.collectEach
      ? { each: formatMoney(pot.collectEach), command: `/collect extra ${pot.collectEach.toFixed(0)}` }
      : null,
  };
}
```

- [ ] **Step 5: `src/components/roomly/pot-card.tsx`.** Same composition, driven by the view:

```tsx
export function PotCard({ pot }: { pot: PotView }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{pot.title}</CardTitle>
        <CardAction>
          <Badge variant={pot.over ? "destructive" : pot.current ? "success" : "secondary"}>
            {pot.over ? <IconAlertTriangle data-icon="inline-start" /> : <IconCheck data-icon="inline-start" />}
            {pot.status}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className={cn("text-3xl font-semibold tabular-nums", pot.over ? "text-destructive" : "text-success")}>
          {pot.headline}
        </p>
        <Separator />
        <dl className="flex flex-col gap-2 text-sm">
          <PotLine label="Opening" value={pot.opening} />
          <PotLine label="+ Paid in" value={pot.paidIn} />
          <PotLine label="− Spent" value={pot.spent} />
        </dl>
      </CardContent>
    </Card>
  );
}
```

  Import `cn` from `"@/lib/utils"`. `PotLine` and `OverBudgetAlert` stay as they are.
- [ ] **Step 6: `month-switcher.tsx`.** Export `monthHref` (today's private helper, unchanged) and give `MonthSwitcher` a `hrefFor` prop instead of `preview`. Both callers are Server Components, so the function never crosses into the client.

```tsx
export function MonthSwitcher({
  month,
  now,
  floor,
  hrefFor,
}: {
  month: string;
  now: Date;
  floor: string | null;
  hrefFor: (month: string) => string;
}) {
  const { previous, next } = monthNav(month, now, floor);
  // …same JSX, with href={previous && hrefFor(previous)} and href={next && hrefFor(next)}
}
```

- [ ] **Step 7: `expenses-href.ts`:**

```ts
export type ExpensesQuery = {
  month: string;
  member: string | null;
  preview?: string | string[];
};

export function expensesHref({ month, member, preview }: ExpensesQuery) {
  const params = new URLSearchParams({ month });
  if (member) params.set("member", member);
  if (typeof preview === "string") params.set("preview", preview);
  return `?${params}`;
}
```

- [ ] **Step 8: Expenses page.** In `src/app/(dashboard)/expenses/page.tsx` replace the range logic:

```tsx
  const { month: monthParam, member: memberParam, preview } = await searchParams;
  const now = new Date();
  const month = resolveMonth(monthParam, now);
  const { start, end } = bsMonthBounds(month);
  const source = await dashboardSource(preview, now);
  const [rows, members, floor] = await Promise.all([
    source.expensesBetween(start, end),
    source.members(),
    source.firstMonth(),
  ]);
  const spenders = memberSpendViews(rows, members);
  const selected = spenders.find((spender) => spender.id === memberParam) ?? null;
  const query: ExpensesQuery = { month, member: selected?.id ?? null, preview };
  const expenses = selected ? rows.filter((row) => row.user.id === selected.id) : rows;
  const days = groupExpensesByDay(expenses, now);
  const total = formatMoney(sum(expenses.map((expense) => expense.amount)));
  const monthLabel = monthName(month);
```

  - Header action: `<MonthSwitcher month={month} now={now} floor={floor} hrefFor={(target) => expensesHref({ ...query, month: target })} />`.
  - `ExpensesEmpty({ monthLabel, showHint })` with `showHint={isCurrentMonth(month, now)}`; title `No expenses in {monthLabel}`; past-month description `"Nothing was recorded that month."`.
  - Member-empty title: `{selected?.name} spent nothing in {monthLabel}`.
  - Imports: drop `DateRangePicker`, `kathmanduDay`, `day-ranges`; add `MonthSwitcher`, `expensesHref`, `bsMonthBounds` (`@/lib/bs`), `isCurrentMonth`, `monthName`, `resolveMonth` (`@/lib/months`).
- [ ] **Step 9: Home page.** `potView(potSummary(monthPot(totals), members.length), month, true)`. Nothing else changes; "Still owed" keeps every month.
- [ ] **Step 10: Collections page.**
  - Add `source.monthTotals(start, end)` for `bsMonthBounds(month)` to the `Promise.all`; build `const pot = potView(potSummary(monthPot(totals), members.length), month, isCurrentMonth(month, now));` and render `<PotCard pot={pot} />` as the first child of `PageBody`. No `OverBudgetAlert` here.
  - `MonthSwitcher … hrefFor={(target) => monthHref(target, preview)}`.
  - `collectionView(row, members, now)`.
  - `PaymentsCard` description: `` `Toward ${monthName(month)} collections, newest first` `` so the list is not mistaken for the summary's "Paid in".
- [ ] **Step 11: Delete the AD range code.** Delete `src/components/roomly/date-range-picker.tsx`, `src/components/ui/calendar.tsx`, `src/lib/day-ranges.ts`, `src/lib/day-ranges.test.ts`. Delete `MONTHS` and `formatDayMonth` from `src/lib/swaps.ts` and the `formatDayMonth` block from `swaps.test.ts`. Run `npm uninstall react-day-picker`, and `npm uninstall date-fns` if Step 0.3 found no imports.
- [ ] **Step 12: Grep checks.** In `src/` (skip `generated`), expect zero hits for `react-day-picker`, `day-ranges`, `DateRangePicker`, `formatDayMonth`, `monthOf(`, `potTotals`, `firstCollectionMonth`, `from=`, and the AD month names `"Jan"`, `"September"`, `"Sep"` (outside test instants).
- [ ] **Step 13: Run** `npm test` (and under the three timezones), `npm run test:db`, `npm run lint`, `npm run build`. All pass.
- [ ] **Step 14: Look at it.** `npm run dev`, then check `/`, `/expenses`, `/collections` with `?preview=default`, `empty`, `unpaid`, `settled`, `low`, `overspent`, `day-one`, `slow`, `error`, at 375px and desktop width. Step back one month on Collections and Expenses. Check that arrows are 44px, Expenses keeps `?member=` while stepping, and a past month says "Closing".
- [ ] **Commit boundary (user runs):** `feat: show BS months and dates across the dashboard`

---

## Exact test fixtures (summary)

All live in the test files above, each block marked `// Verify against an official calendar before merging`. They match `.claude/skills/roomly-bs-calendar/references/fixtures.json`.

- **Conversions:** 13 AD↔BS anchors, including Baisakh 1, 2083 = 2026-04-14 and Chaitra 30, 2083 = 2027-04-13 (`bs.test.ts`).
- **Round trips:** day 1 and the last day of all 12 months of 2083, plus every day of 2083 against `@sbmdkl/nepali-date-converter` (AD→BS).
- **Month lengths:** Mangsir 29, Kartik 30, Ashwin 31, Ashadh 32; `2083-03-32` valid, `2083-04-32` invalid, and six more invalid dates.
- **Boundary:** `2026-09-16T18:14:59Z` is Bhadra and `18:15:00Z` is Ashwin; the same pair for Ashwin/Kartik; 00:30 Kathmandu on 1 Kartik is Kartik.
- **Two AD months:** 2026-09-30 and 2026-10-01 are both Ashwin 2083. **Year rollover:** `2027-04-13T18:15Z` is `2084-01`; `shiftBsMonth("2083-12", 1)` is `"2084-01"` and back.
- **Month summary:** settlement example (Ashwin 6800.00 / 3000.00 / 450.75 / 9349.25; Kartik 9349.25 / 500.00 / 99.75 / 9749.50; empty Mangsir 9749.50), preview data (Bhadra closes at 12480.50, Ashwin opens at it), overspent month closing at −800.50 and the preview `overspent` scenario short by 1800.00.
- **`shiftBsMonth`:** across the year boundary both ways, +12 and −18.

## Out of scope

Suggested amounts each; month locking or a "Close month" button; a `MonthClose` table; an AD/BS toggle; a BS day picker; Devanagari digits and lakh-style grouping; auth changes; dark mode; moving the Collections "Payments" list to `paidAt`; BS years other than 2083 and provisional 2084.

## Known limitations

- **Late edits change settled months.** Editing or cancelling an old expense or `/paid` changes that month's report after the room settled. Acceptable for four trusted roommates; a lock waits for a real failure.
- **Table range.** Only BS 2083 is verified; 2084 is provisional and may shift by a day when the official calendar comes out, which re-buckets records near a boundary. Dates outside 2083-2084 throw: the dashboard shows its error page, and the bot logs an error and skips `/collect`, `/paid` and the `/new` reply. Expenses and swaps still save; payments do not, because `/paid` needs the BS month to pick a collection. The table-end test turns `npm test` red 90 days before the end (around January 2028) on a date, not on a code change.
- **Western digit grouping remains** (`Rs 124,500.00`, not lakh-style `Rs 1,24,500.00`).
- **Two views of a payment.** A late payment counts in the month it was sent ("Paid in") but toward its own collection ("still owes"). A month's closing can look short with nobody owing; the Collections "Payments" list says "Toward Ashwin 2083 collections" to make that visible.
- **Opening balance is global.** Changing `Group.openingBalance` by hand changes every month's opening.
- **Old links.** Bookmarked `/expenses?from=…&to=…` URLs fall back to the current month.
- **Preview data moves daily.** Fixture rows sit relative to `now`, so preview month totals change from day to day. Fixed-`now` tests do not.
- **Spellings.** One canonical English spelling per month; "Asoj", "Saun" and similar are not shown.

## Definition of done

- [ ] `npm test` passes under `TZ=UTC`, `TZ=Asia/Kathmandu` and `TZ=America/New_York`.
- [ ] `npm run test:db`, `npm run lint` and `npm run build` pass.
- [ ] Every fixture block carries the "verify against an official calendar" comment, and the 2084 row cites its two sources in the PR.
- [ ] Bot: `/collect` in the group replies "Created: … for Ashwin 2083" (or the current BS month); `/paid` status names the BS month; `/new` reply shows BS dates; `/help` shows the BS line.
- [ ] Dashboard: Home Pot card is titled with the current BS month and its closing equals the old "pot left"; Collections shows the summary for the stepped month; Expenses steps BS months and keeps the member filter; no AD month label or AD date appears anywhere.
- [ ] `react-day-picker` (and unused `date-fns`) are gone from `package.json` and `package-lock.json`.
- [ ] After deploy, the Step 0.8 `SELECT` shows no `month` below `'2050'`.
- [ ] Four separate commits, made by the user, in the order above.
