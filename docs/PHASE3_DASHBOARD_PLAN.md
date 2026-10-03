# PHASE3_DASHBOARD_PLAN.md: finish the dashboard UI on DB-shaped mock data

## Context

Roomly is a Telegram bot + Next.js dashboard for four roommates' shared money. The bot side is done: expense
parsing, `/collect`, `/paid`, edit-to-fix, `/new` swaps. The first dashboard UI pass is also done (commit
`9d09a9c "initial ui build"`): Home, Expenses, Collections, Supplies and Login pages under `src/app/`. It renders
**pre-formatted mock strings** (`src/lib/mock-data.ts`), so no month, money or standing logic runs yet.

This plan **finishes the Home, Expenses and Collections UI without touching the database.** Pages read
DB-shaped mock rows through one data seam. Pure, unit-tested helpers turn those rows into what the pages show. A
later phase (3b) swaps the mock source for Prisma queries. The earlier DB-query version of this plan is kept
under **Deferred: query layer** at the end.

**`src/prisma/schema.prisma` is the source of truth for the data model. If anything in this plan conflicts with the
code, the code wins: stop and report, do not guess.**

Decisions made in review (do not reopen):

1. **Supplies stays as built.** The page, the nav tab and the Home strip remain on their pre-formatted mock. This
   overrides the original "no Supplies page/nav" line: the `Swap` model now exists, so the old reason is stale.
2. **Mocks are DB-shaped** (Decimal amounts, `Date` timestamps, nullable names). Pure helpers derive everything.
3. **Every UI state is previewable** with a dev-only `?preview=<scenario>` search param.
4. **Pot card:** status chip + "enough for about N more days" line (runway), with the breakdown folded behind
   "How it adds up". The card keeps its current visual style; only the structure and wording change as specified in Step 7.

## Goal

Three read-only pages, finished and behaving as if backed by the database:

- **Home** (`/`): shared pot (all-time) with runway, still owed (all-time, two-way empty state), latest 5
  expenses and latest 5 payments. No month stepper.
- **Expenses** (`/expenses?month=YYYY-MM`): Kathmandu-month filter on `createdAt`, prev/next stepper, Next
  disabled on the current Kathmandu month.
- **Collections** (`/collections?month=YYYY-MM`): filter on the `Collection.month` label, the same stepper, and an
  "Outstanding from earlier months" banner that renders only when something is owed.
- A distinct empty state for every list section, plus `loading.tsx` and `error.tsx` for each of the three routes.

Phase 3b then replaces one file's mock implementation with Prisma. No page or component changes.

## Rules

- **UI only.** No dashboard file imports `src/lib/prisma.ts` or talks to a database. All page data comes from
  `dashboardSource()` in `src/lib/dashboard/source.ts`.
- **Mocks are typed from the schema.** Row types are `Pick<>`s of the generated Prisma models
  (`src/lib/dashboard/rows.ts`), so a schema change breaks the mocks at compile time.
- **Money stays `Prisma.Decimal`** until `formatMoney()`. Never `Number()` on money. The runway day count is the
  only value converted to a JS number, and it is a count of days, not money.
- **Months are `"YYYY-MM"` strings in Kathmandu time.** This is the same format as `Collection.month` and
  `monthOf()`. The URL param is `?month=YYYY-MM`. AD calendar only; no BS calendar library or conversion.
- Month, money, time and standing logic lives in **pure lib files with Vitest tests**. Lib files use **relative
  imports**, because Vitest has no `@/` alias configured. Build test Decimals with `Prisma` from
  `../generated/prisma/browser`, as `collections.test.ts` does.
- **Compose shadcn parts** from `src/components/ui/` (style `base-nova`, Tabler icons, Base UI `render` prop,
  `nativeButton={false}` on link buttons). No hand-built UI. No new dependencies or shadcn installs.
- **Read the local Next 16 docs** before writing each route file:
  `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/{page,loading,error}.md`.
  `searchParams` is a Promise. `error.tsx` receives `retry` (stable since 16.3), not `reset`.
- **Server Components** everywhere except `RefreshButton`, `ErrorState` and the `error.tsx` files. Only plain
  strings cross into Client Components: no Decimal, Date or BigInt.
- Every page awaits `searchParams`, which keeps it rendered at request time. Do not add `export const dynamic`.
- **Read-only.** No Server Actions, forms or mutations.
- `?preview=` is ignored when `NODE_ENV === "production"`.
- Comments per `CLAUDE.md`: few, one short line, WHY only.
- One commit per step. `npm test` passes before each commit.

## Step 0: Inspection findings (done, read-only)

1. **Schema** is at `src/prisma/schema.prisma` (not `prisma/`). The client is generated to `src/generated/prisma`
   (gitignored; `postinstall` runs `prisma generate`).
   - `User`: `id` (cuid), `telegramUserId`, `username String?`, `displayName String?`. The bot sets `displayName`
     to `first_name + last_name`. **Both names are nullable.**
   - `Group`: `openingBalance Decimal(12,2) @default(0)`, `name String?`. **Many groups are allowed**; the
     dashboard has no group picker.
   - `Expense`: `amount Decimal(12,2)`, `description`, `createdAt`, `itemIndex` (one message can hold several
     rows), `userId`, `groupId`.
   - `Collection`: `label` (**stored lowercase**), `month String` (`"YYYY-MM"` in Asia/Kathmandu),
     `amountPerPerson Decimal(12,2)`, `createdAt`, unique `(groupId, month, label)`. **No creator field.**
   - `Contribution`: `amount Decimal(12,2)`, `paidAt`, `userId`, `collectionId`, `groupId`. Paying in parts adds rows.
   - `Swap` exists (backs Supplies).
2. **Prisma singleton** exists: `src/lib/prisma.ts` (`PrismaPg` adapter + `globalThis` cache). Not used in this phase.
3. **shadcn** is initialized (`components.json`: `base-nova`, `iconLibrary: tabler`, RSC). Installed in
   `src/components/ui/`: alert (adds a `warning` variant), avatar, badge (adds `success`, `warning`), button,
   button-group, card, collapsible, empty, field, input, item, label, progress, separator, sheet, sidebar,
   skeleton, spinner, table, tooltip. **Nothing to install.**
4. **Routes:** `src/app/(dashboard)/` has `layout.tsx` (SidebarProvider + `AppSidebar` on desktop, `BottomNav`
   on mobile, skip link), `page.tsx` (Home), `expenses/`, `collections/`, `supplies/`, and **one shared
   `error.tsx`**. **No `loading.tsx` anywhere.** Also present: `src/app/login/page.tsx` (mock), `not-found.tsx`
   and the webhook route. Nav (`src/components/roomly/nav-items.ts`): Home, Expenses, Collections, Supplies.
5. **Reusable helpers:**
   - `src/lib/collections.ts`: `monthOf(date)` returns `"YYYY-MM"` and `kathmanduDay(date)` returns
     `"YYYY-MM-DD"`. Both use Intl `Asia/Kathmandu` and are tested at the `18:15Z` boundary.
   - `src/lib/swaps.ts`: `daysBetween(fromDay, toDay)`, `formatDayMonth("2026-09-20")` returns `"20 Sep"`, and
     it has a fixed month-name table.
   - `src/lib/messages.ts`: a private `capitalize()`.
6. **Gaps between the built UI and the requirements:**
   - Home "Still owed" has one empty state ("Everyone is paid up"). It needs two.
   - The Home Refresh button does nothing.
   - The month switcher is static: `previousHref` is hard-coded and Next is always disabled.
   - Neither month page reads `searchParams`.
   - The Collections "Payments" card hides when empty, so it has no empty state, and it is not month-scoped.
7. **Tests:** Vitest 4 (`npm test` runs `vitest run`) with no config file. Existing suites: collections,
   messages, parseCommand, parseMessage, swaps.
8. **Next.js 16.3.5**, App Router. `loading.tsx` wraps its page **and every nested route**. A Home
   `loading.tsx` at `(dashboard)/` would therefore flash the Home skeleton on Expenses, Collections and Supplies.

### Conflicts with the original request (resolved)

| Original request | Real codebase | This plan |
|---|---|---|
| No Supplies page/nav | Already built; `Swap` model exists | Keep as built, untouched (decision 1) |
| `{ year, month }` month objects, `?y=&m=` | `Collection.month` and `monthOf()` use `"YYYY-MM"` | One `"YYYY-MM"` string everywhere; `?month=YYYY-MM` |
| Hand-built `EmptyState` with a Lucide icon | shadcn `Empty` already used; Tabler icons; shadcn-only rule | Use shadcn `Empty` / `Item` |
| `Number()` money math with a `> 0.005` guard | Money is `Decimal` | Decimal math; no float guard needed |
| `member.displayName` always present | `displayName` and `username` nullable | `displayName()` fallback: display name, then username, then "Someone" |
| Labels shown as stored | Labels stored lowercase | Capitalize for display (reuse `capitalize`) |
| One `(dashboard)/loading.tsx` | Loading applies to nested routes | Move Home into a `(home)` route group |
| `loading.tsx`/`error.tsx` at `app/` root | Pages live under `src/app/(dashboard)/` | Per route under `(dashboard)` |

## Steps

### Step 1: Month helpers (commit: `feat: add Kathmandu month helpers`)

New file `src/lib/months.ts`:

```ts
import { monthOf } from "./collections";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/;

// Nepal has no daylight saving, so Kathmandu is always UTC+5:45
export const KATHMANDU_OFFSET_MS = (5 * 60 + 45) * 60_000;

function toParts(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return { year, monthIndex: monthNumber - 1 };
}

function fromUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
  const { year, monthIndex } = toParts(month);
  return fromUtcDate(new Date(Date.UTC(year, monthIndex + delta, 1)));
}

export function monthRange(month: string): { start: Date; end: Date } {
  const { year, monthIndex } = toParts(month);
  return {
    start: new Date(Date.UTC(year, monthIndex, 1) - KATHMANDU_OFFSET_MS),
    end: new Date(Date.UTC(year, monthIndex + 1, 1) - KATHMANDU_OFFSET_MS),
  };
}

export function isCurrentMonth(month: string, now: Date): boolean {
  return month === monthOf(now);
}

// Future months have nothing to show, so they fall back like bad input
export function resolveMonth(param: string | string[] | undefined, now: Date): string {
  const current = monthOf(now);
  if (typeof param !== "string" || !MONTH_PATTERN.test(param) || param > current) return current;
  return param;
}

export function monthNav(month: string, now: Date): { previous: string; next: string | null } {
  return {
    previous: shiftMonth(month, -1),
    next: isCurrentMonth(month, now) ? null : shiftMonth(month, 1),
  };
}

export function monthName(month: string): string {
  const { year, monthIndex } = toParts(month);
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}
```

Tests `src/lib/months.test.ts` (exact fixtures):

```ts
import { describe, expect, it } from "vitest";

import { monthOf } from "./collections";
import { isCurrentMonth, monthName, monthNav, monthRange, resolveMonth, shiftMonth } from "./months";

describe("monthRange", () => {
  it("starts and ends at Kathmandu midnight", () => {
    const { start, end } = monthRange("2026-09");
    expect(start.toISOString()).toBe("2026-08-31T18:15:00.000Z");
    expect(end.toISOString()).toBe("2026-09-30T18:15:00.000Z");
  });

  it("rolls December into January", () => {
    expect(monthRange("2026-12").end.toISOString()).toBe("2026-12-31T18:15:00.000Z");
  });

  it("rolls January back into December", () => {
    expect(monthRange("2026-01").start.toISOString()).toBe("2025-12-31T18:15:00.000Z");
  });

  it.each(["2026-01", "2026-02", "2028-02", "2026-09", "2026-12"])("agrees with monthOf for %s", (month) => {
    const { start, end } = monthRange(month);
    expect(monthOf(start)).toBe(month);
    expect(monthOf(new Date(end.getTime() - 1))).toBe(month);
    expect(monthOf(end)).toBe(shiftMonth(month, 1));
  });
});

describe("shiftMonth", () => {
  it.each([
    ["2026-12", 1, "2027-01"],
    ["2026-01", -1, "2025-12"],
    ["2026-09", 0, "2026-09"],
    ["2026-03", -14, "2025-01"],
  ])("shifts %s by %i to %s", (month, delta, expected) => {
    expect(shiftMonth(month, delta)).toBe(expected);
  });
});

describe("resolveMonth", () => {
  const now = new Date("2026-09-26T06:00:00.000Z");

  it.each([
    [undefined, "2026-09"],
    ["2026-08", "2026-08"],
    ["2025-12", "2025-12"],
    ["2026-10", "2026-09"],
    ["2026-13", "2026-09"],
    ["2026-9", "2026-09"],
    ["1999-01", "2026-09"],
    ["abc", "2026-09"],
    [["2026-08", "2026-07"], "2026-09"],
  ])("reads %j as %s", (param, expected) => {
    expect(resolveMonth(param, now)).toBe(expected);
  });

  it("accepts October once it is October in Kathmandu", () => {
    expect(resolveMonth("2026-10", new Date("2026-09-30T18:15:00.000Z"))).toBe("2026-10");
  });
});

describe("isCurrentMonth", () => {
  it("flips at Kathmandu midnight, not UTC midnight", () => {
    expect(isCurrentMonth("2026-09", new Date("2026-09-30T18:14:59.999Z"))).toBe(true);
    expect(isCurrentMonth("2026-09", new Date("2026-09-30T18:15:00.000Z"))).toBe(false);
    expect(isCurrentMonth("2026-10", new Date("2026-09-30T18:15:00.000Z"))).toBe(true);
  });
});

describe("monthNav", () => {
  const now = new Date("2026-09-26T06:00:00.000Z");

  it("has no next month on the current month", () => {
    expect(monthNav("2026-09", now)).toEqual({ previous: "2026-08", next: null });
  });

  it("steps both ways from a past month", () => {
    expect(monthNav("2026-08", now)).toEqual({ previous: "2026-07", next: "2026-09" });
  });

  it("crosses the year boundary", () => {
    expect(monthNav("2026-01", now)).toEqual({ previous: "2025-12", next: "2026-02" });
  });
});

describe("monthName", () => {
  it.each([
    ["2026-09", "September 2026"],
    ["2027-01", "January 2027"],
  ])("names %s as %s", (month, name) => {
    expect(monthName(month)).toBe(name);
  });
});
```

### Step 2: Display format helpers (commit: `feat: add dashboard format helpers`)

New file `src/lib/format.ts`. Reuse `kathmanduDay`, `daysBetween` and `formatDayMonth`; do not copy them.

```ts
import type { Prisma } from "../generated/prisma/client";
import { kathmanduDay } from "./collections";
import { KATHMANDU_OFFSET_MS } from "./months";
import { daysBetween, formatDayMonth } from "./swaps";

// A fixed table, so the output never depends on the server's locale data
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatMoney(amount: Prisma.Decimal): string {
  const [whole, paisa] = amount.toFixed(2).split(".");
  return `Rs ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${paisa}`;
}

export function formatTime(date: Date): string {
  const local = new Date(date.getTime() + KATHMANDU_OFFSET_MS);
  const hours = local.getUTCHours();
  const minutes = String(local.getUTCMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

export function formatDayLabel(date: Date, now: Date): string {
  const day = kathmanduDay(date);
  const age = daysBetween(day, kathmanduDay(now));
  if (age === 0) return "Today";
  if (age === 1) return "Yesterday";
  const weekday = WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return `${weekday} ${formatDayMonth(day)}`;
}

export function formatWhen(date: Date, now: Date): string {
  const label = formatDayLabel(date, now);
  const joiner = label === "Today" || label === "Yesterday" ? " " : ", ";
  return `${label}${joiner}${formatTime(date)}`;
}

// The bot can store an empty display name, so treat "" as missing
export function displayName(user: { displayName: string | null; username: string | null }): string {
  return user.displayName || user.username || "Someone";
}

export function initials(name: string): string {
  return Array.from(name)[0]?.toUpperCase() ?? "?";
}
```

Callers never pass a negative amount to `formatMoney`. The pot shows a shortfall as "Rs 1,800.00 short".

Tests `src/lib/format.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { Prisma } from "../generated/prisma/browser";
import { displayName, formatDayLabel, formatMoney, formatTime, formatWhen, initials } from "./format";

const d = (value: string) => new Prisma.Decimal(value);
// Thu 24 Sep 2026, 10:42 AM in Kathmandu
const now = new Date("2026-09-24T04:57:00.000Z");

describe("formatMoney", () => {
  it.each([
    ["0", "Rs 0.00"],
    ["200", "Rs 200.00"],
    ["269.5", "Rs 269.50"],
    ["999.99", "Rs 999.99"],
    ["1500", "Rs 1,500.00"],
    ["24700", "Rs 24,700.00"],
    ["1000000", "Rs 1,000,000.00"],
  ])("formats %s as %s", (amount, text) => {
    expect(formatMoney(d(amount))).toBe(text);
  });
});

describe("formatTime", () => {
  it.each([
    ["2026-09-24T02:25:00.000Z", "8:10 AM"],
    ["2026-09-23T12:57:00.000Z", "6:42 PM"],
    ["2026-09-23T18:15:00.000Z", "12:00 AM"],
    ["2026-09-24T06:15:00.000Z", "12:00 PM"],
  ])("shows %s as %s", (utc, text) => {
    expect(formatTime(new Date(utc))).toBe(text);
  });
});

describe("formatDayLabel", () => {
  it.each([
    ["2026-09-24T02:25:00.000Z", "Today"],
    ["2026-09-23T18:15:00.000Z", "Today"],
    ["2026-09-23T18:14:59.000Z", "Yesterday"],
    ["2026-09-23T12:57:00.000Z", "Yesterday"],
    ["2026-09-20T03:30:00.000Z", "Sun 20 Sep"],
  ])("labels %s as %s", (utc, label) => {
    expect(formatDayLabel(new Date(utc), now)).toBe(label);
  });
});

describe("formatWhen", () => {
  it("joins today with a space", () => {
    expect(formatWhen(new Date("2026-09-24T02:25:00.000Z"), now)).toBe("Today 8:10 AM");
  });

  it("joins older days with a comma", () => {
    expect(formatWhen(new Date("2026-09-20T03:30:00.000Z"), now)).toBe("Sun 20 Sep, 9:15 AM");
  });
});

describe("displayName", () => {
  it.each([
    [{ displayName: "Ram", username: "ram_k" }, "Ram"],
    [{ displayName: null, username: "ram_k" }, "ram_k"],
    [{ displayName: "", username: null }, "Someone"],
  ])("names %j as %s", (user, name) => {
    expect(displayName(user)).toBe(name);
  });
});

describe("initials", () => {
  it.each([
    ["mina", "M"],
    ["चिया", "च"],
    ["", "?"],
  ])("takes %s to %s", (name, letter) => {
    expect(initials(name)).toBe(letter);
  });
});
```

### Step 3: Row types and standings (commit: `feat: add pure dashboard standings`)

New file `src/lib/dashboard/rows.ts`. These types are the contract with Phase 3b:

```ts
import type { Collection, Contribution, Expense, Prisma, User } from "../../generated/prisma/client";

// Phase 3b Prisma selects must return exactly these shapes
export type Decimal = Prisma.Decimal;
export type UserRow = Pick<User, "id" | "displayName" | "username">;
export type ExpenseRow = Pick<Expense, "id" | "amount" | "description" | "createdAt"> & { user: UserRow };
export type ContributionRow = Pick<Contribution, "id" | "userId" | "amount" | "paidAt">;
export type CollectionRow = Pick<Collection, "id" | "label" | "month" | "amountPerPerson"> & {
  contributions: ContributionRow[];
};
export type PaymentRow = ContributionRow & {
  user: UserRow;
  collection: Pick<Collection, "label" | "month">;
};
export type PotTotals = { openingBalance: Decimal; paidIn: Decimal; spent: Decimal };
```

New file `src/lib/dashboard/standings.ts`:

```ts
import { Prisma } from "../../generated/prisma/browser";
import { displayName } from "../format";
import type { CollectionRow, Decimal, PotTotals, UserRow } from "./rows";

const DAY_MS = 86_400_000;
const ZERO = new Prisma.Decimal(0);
export const RUNWAY_WINDOW_DAYS = 30;
// A week leaves time to collect before the pot runs dry
const RUNNING_LOW_DAYS = 7;

export type ShareStatus = "paid" | "partial" | "owes" | "extra";
export type PotStatus = "on-track" | "running-low" | "overspent";

export type MemberShare = {
  user: UserRow;
  paid: Decimal;
  due: Decimal;
  status: ShareStatus;
  lastPaidAt: Date | null;
};

export type OwedShare = { user: UserRow; label: string; month: string; amount: Decimal };

export type PotSummary = PotTotals & {
  left: Decimal;
  status: PotStatus;
  runwayDays: number | null;
  shortBy: Decimal | null;
  collectEach: Decimal | null;
};

export function sum(amounts: Decimal[]): Decimal {
  return amounts.reduce((total, amount) => total.plus(amount), ZERO);
}

export function shareStatus(paid: Decimal, due: Decimal): ShareStatus {
  if (paid.isZero()) return "owes";
  if (paid.lt(due)) return "partial";
  return paid.gt(due) ? "extra" : "paid";
}

// No membership table yet: anyone who ever posted counts as a roommate
export function deriveMembers(posters: UserRow[]): UserRow[] {
  const byId = new Map(posters.map((user) => [user.id, user]));
  return [...byId.values()].sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

export function collectionShares(collection: CollectionRow, members: UserRow[]): MemberShare[] {
  return members.map((user) => {
    const payments = collection.contributions.filter((payment) => payment.userId === user.id);
    const paid = sum(payments.map((payment) => payment.amount));
    const lastPaidAt = payments.reduce<Date | null>(
      (latest, payment) => (latest && latest > payment.paidAt ? latest : payment.paidAt),
      null,
    );
    const due = collection.amountPerPerson;
    return { user, paid, due, status: shareStatus(paid, due), lastPaidAt };
  });
}

export function stillOwed(collections: CollectionRow[], members: UserRow[]): OwedShare[] {
  const owed = collections.flatMap((collection) =>
    collectionShares(collection, members)
      .filter((share) => share.paid.lt(share.due))
      .map((share) => ({
        user: share.user,
        label: collection.label,
        month: collection.month,
        amount: share.due.minus(share.paid),
      })),
  );
  return owed.sort(
    (a, b) =>
      a.month.localeCompare(b.month) ||
      a.label.localeCompare(b.label) ||
      displayName(a.user).localeCompare(displayName(b.user)),
  );
}

export function runwayWindowStart(now: Date): Date {
  return new Date(now.getTime() - RUNWAY_WINDOW_DAYS * DAY_MS);
}

export function runwayDays(left: Decimal, spentInWindow: Decimal): number | null {
  if (spentInWindow.lte(0)) return null;
  if (left.lte(0)) return 0;
  return left.div(spentInWindow.div(RUNWAY_WINDOW_DAYS)).floor().toNumber();
}

export function potStatus(left: Decimal, runway: number | null): PotStatus {
  if (left.lt(0)) return "overspent";
  if (left.isZero() || (runway !== null && runway < RUNNING_LOW_DAYS)) return "running-low";
  return "on-track";
}

export function potSummary(totals: PotTotals, spentInWindow: Decimal, memberCount: number): PotSummary {
  const left = totals.openingBalance.plus(totals.paidIn).minus(totals.spent);
  const runway = runwayDays(left, spentInWindow);
  const shortBy = left.lt(0) ? left.neg() : null;
  return {
    ...totals,
    left,
    status: potStatus(left, runway),
    runwayDays: runway,
    shortBy,
    // Whole rupees rounded up, so the gap is always fully covered
    collectEach: shortBy && memberCount > 0 ? shortBy.div(memberCount).ceil() : null,
  };
}
```

Tests `src/lib/dashboard/standings.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { Prisma } from "../../generated/prisma/browser";
import type { CollectionRow, ContributionRow, UserRow } from "./rows";
import {
  collectionShares,
  deriveMembers,
  potStatus,
  potSummary,
  runwayDays,
  shareStatus,
  stillOwed,
} from "./standings";

const d = (value: string) => new Prisma.Decimal(value);
const user = (id: string, name: string): UserRow => ({ id, displayName: name, username: null });
const [jay, mina, ram, sita] = [user("u4", "Jay"), user("u3", "Mina"), user("u1", "Ram"), user("u2", "Sita")];
const members = [jay, mina, ram, sita];
const paid = (userId: string, amount: string, paidAt: string): ContributionRow => ({
  id: `${userId}-${paidAt}`,
  userId,
  amount: d(amount),
  paidAt: new Date(paidAt),
});
const collection = (
  id: string,
  label: string,
  month: string,
  each: string,
  contributions: ContributionRow[],
): CollectionRow => ({ id, label, month, amountPerPerson: d(each), contributions });
const totals = (opening: string, paidIn: string, spent: string) => ({
  openingBalance: d(opening),
  paidIn: d(paidIn),
  spent: d(spent),
});

describe("shareStatus", () => {
  it.each([
    ["0", "1500", "owes"],
    ["3000", "5000", "partial"],
    ["1499.99", "1500", "partial"],
    ["1500", "1500", "paid"],
    ["1700", "1500", "extra"],
  ])("paid %s of %s is %s", (amount, due, status) => {
    expect(shareStatus(d(amount), d(due))).toBe(status);
  });
});

describe("deriveMembers", () => {
  it("dedupes posters and sorts by name", () => {
    expect(deriveMembers([ram, sita, ram, jay])).toEqual([jay, ram, sita]);
  });

  it("is empty before anyone posts", () => {
    expect(deriveMembers([])).toEqual([]);
  });
});

describe("collectionShares", () => {
  const grocery = collection("c1", "grocery", "2026-09", "5000", [
    paid("u3", "2000", "2026-09-12T04:00:00.000Z"),
    paid("u3", "1000", "2026-09-19T12:45:00.000Z"),
  ]);

  it("adds up part payments and keeps the latest date", () => {
    const minaShare = collectionShares(grocery, members)[1];
    expect(minaShare.paid.toFixed(2)).toBe("3000.00");
    expect(minaShare.status).toBe("partial");
    expect(minaShare.lastPaidAt?.toISOString()).toBe("2026-09-19T12:45:00.000Z");
  });

  it("marks members with no payments as owing", () => {
    const ramShare = collectionShares(grocery, members)[2];
    expect(ramShare.status).toBe("owes");
    expect(ramShare.lastPaidAt).toBeNull();
  });
});

describe("stillOwed", () => {
  const augustWifi = collection("c5", "wifi", "2026-08", "1500", [
    paid("u1", "1230.50", "2026-08-19T03:00:00.000Z"),
    paid("u2", "1500", "2026-08-18T03:00:00.000Z"),
    paid("u3", "1500", "2026-08-18T04:00:00.000Z"),
    paid("u4", "1500", "2026-08-18T05:00:00.000Z"),
  ]);
  const septemberGrocery = collection("c1", "grocery", "2026-09", "5000", [
    paid("u1", "5000", "2026-09-16T03:00:00.000Z"),
    paid("u2", "5000", "2026-09-19T03:00:00.000Z"),
    paid("u3", "3000", "2026-09-17T03:00:00.000Z"),
    paid("u4", "5000", "2026-09-10T03:00:00.000Z"),
  ]);
  const septemberWifi = collection("c2", "wifi", "2026-09", "1500", [
    paid("u2", "1500", "2026-09-15T03:00:00.000Z"),
    paid("u3", "1500", "2026-09-14T03:00:00.000Z"),
    paid("u4", "1700", "2026-09-20T03:00:00.000Z"),
  ]);

  it("lists every unpaid share, oldest month first", () => {
    const owed = stillOwed([septemberWifi, septemberGrocery, augustWifi], members);
    expect(owed.map((share) => [share.user.displayName, share.label, share.month, share.amount.toFixed(2)])).toEqual([
      ["Ram", "wifi", "2026-08", "269.50"],
      ["Mina", "grocery", "2026-09", "2000.00"],
      ["Ram", "wifi", "2026-09", "1500.00"],
    ]);
  });

  it("never turns an extra payment into a negative debt", () => {
    expect(stillOwed([septemberWifi], members).map((share) => share.user.id)).toEqual(["u1"]);
  });

  it("is empty with no collections", () => {
    expect(stillOwed([], members)).toEqual([]);
  });
});

describe("runwayDays", () => {
  it.each([
    ["3240", "8100", 12],
    ["1890", "8100", 7],
    ["1889.99", "8100", 6],
    ["0", "8100", 0],
    ["-1800", "8100", 0],
    ["3240", "0", null],
  ])("left %s with %s spent in 30 days lasts %s days", (left, spent, days) => {
    expect(runwayDays(d(left), d(spent))).toBe(days);
  });
});

describe("potStatus", () => {
  it.each([
    ["3240", 12, "on-track"],
    ["1890", 7, "on-track"],
    ["1889.99", 6, "running-low"],
    ["1000", null, "on-track"],
    ["0", null, "running-low"],
    ["-1800", 0, "overspent"],
  ])("left %s with %s days is %s", (left, days, status) => {
    expect(potStatus(d(left), days)).toBe(status);
  });
});

describe("potSummary", () => {
  it("adds opening and paid in, minus spent", () => {
    const pot = potSummary(totals("1000", "24700", "22460"), d("8100"), 4);
    expect(pot.left.toFixed(2)).toBe("3240.00");
    expect(pot.runwayDays).toBe(12);
    expect(pot.shortBy).toBeNull();
  });

  it("splits a shortfall into whole rupees each", () => {
    const pot = potSummary(totals("1000", "20000", "22800"), d("8100"), 4);
    expect(pot.status).toBe("overspent");
    expect(pot.shortBy?.toFixed(2)).toBe("1800.00");
    expect(pot.collectEach?.toFixed(0)).toBe("450");
  });

  it("rounds each share up", () => {
    expect(potSummary(totals("0", "0", "1000"), d("1000"), 3).collectEach?.toFixed(0)).toBe("334");
  });

  it("has no per-person amount without members", () => {
    expect(potSummary(totals("0", "0", "1000"), d("1000"), 0).collectEach).toBeNull();
  });
});
```

### Step 4: Mock data source, fixtures and view builders (commit: `feat: add mock dashboard data source`)

#### 4a. `src/lib/dashboard/source.ts`: the one data seam

```ts
import { monthRange } from "../months";
import { buildDataset, type Dataset } from "./fixtures";
import type { CollectionRow, Decimal, ExpenseRow, PaymentRow, PotTotals, UserRow } from "./rows";
import { deriveMembers, sum } from "./standings";

export type DashboardSource = {
  potTotals(): Promise<PotTotals>;
  spentSince(since: Date): Promise<Decimal>;
  members(): Promise<UserRow[]>;
  allCollections(): Promise<CollectionRow[]>;
  collectionsForMonth(month: string): Promise<CollectionRow[]>;
  latestExpenses(limit: number): Promise<ExpenseRow[]>;
  expensesForMonth(month: string): Promise<ExpenseRow[]>;
  latestPayments(limit: number): Promise<PaymentRow[]>;
  paymentsForMonth(month: string): Promise<PaymentRow[]>;
};

const SCENARIOS = ["default", "empty", "unpaid", "settled", "low", "overspent", "day-one", "slow", "error"] as const;
export type Scenario = (typeof SCENARIOS)[number];

// Preview states are a dev tool; production always shows the default data
export function resolveScenario(preview: string | string[] | undefined): Scenario {
  if (process.env.NODE_ENV === "production") return "default";
  return SCENARIOS.find((scenario) => scenario === preview) ?? "default";
}

export async function dashboardSource(
  preview: string | string[] | undefined,
  now = new Date(),
): Promise<DashboardSource> {
  const scenario = resolveScenario(preview);
  if (scenario === "error") throw new Error("Preview: dashboard data failed to load");
  if (scenario === "slow") await new Promise((resolve) => setTimeout(resolve, 1500));
  return mockSource(buildDataset(scenario === "slow" ? "default" : scenario, now));
}

function newestFirst<T>(rows: T[], at: (row: T) => Date): T[] {
  return [...rows].sort((a, b) => at(b).getTime() - at(a).getTime());
}

function mockSource(data: Dataset): DashboardSource {
  const usersById = new Map(data.users.map((user) => [user.id, user]));
  const payments: PaymentRow[] = data.collections.flatMap((collection) =>
    collection.contributions.map((contribution) => ({
      ...contribution,
      user: usersById.get(contribution.userId)!,
      collection: { label: collection.label, month: collection.month },
    })),
  );

  return {
    async potTotals() {
      return {
        openingBalance: data.openingBalance,
        paidIn: sum(payments.map((payment) => payment.amount)),
        spent: sum(data.expenses.map((expense) => expense.amount)),
      };
    },
    async spentSince(since) {
      return sum(data.expenses.filter((expense) => expense.createdAt >= since).map((expense) => expense.amount));
    },
    async members() {
      return deriveMembers([...data.expenses.map((expense) => expense.user), ...payments.map((payment) => payment.user)]);
    },
    async allCollections() {
      return data.collections;
    },
    async collectionsForMonth(month) {
      return data.collections.filter((collection) => collection.month === month);
    },
    async latestExpenses(limit) {
      return newestFirst(data.expenses, (expense) => expense.createdAt).slice(0, limit);
    },
    async expensesForMonth(month) {
      const { start, end } = monthRange(month);
      const inMonth = data.expenses.filter((expense) => expense.createdAt >= start && expense.createdAt < end);
      return newestFirst(inMonth, (expense) => expense.createdAt);
    },
    async latestPayments(limit) {
      return newestFirst(payments, (payment) => payment.paidAt).slice(0, limit);
    },
    async paymentsForMonth(month) {
      return newestFirst(
        payments.filter((payment) => payment.collection.month === month),
        (payment) => payment.paidAt,
      );
    },
  };
}
```

Each method mirrors one Phase 3b query. `Array.prototype.sort` is stable, so rows from one message keep fixture
order. That matches the real `orderBy: [{ createdAt: "desc" }, { itemIndex: "asc" }]`.

#### 4b. `src/lib/dashboard/fixtures.ts`: scenarios relative to `now`

`buildDataset(name: DatasetName, now: Date): Dataset`, where:

```ts
export type DatasetName = "default" | "empty" | "unpaid" | "settled" | "low" | "overspent" | "day-one";
export type Dataset = { openingBalance: Decimal; users: UserRow[]; expenses: ExpenseRow[]; collections: CollectionRow[] };
```

- `ago(days, hours = 0)` returns `new Date(now.getTime() - (days * 24 + hours) * 3_600_000)`. Timestamps are
  relative to the real clock, so "Today" and the current month always have data.
- `M = monthOf(now)` and `P = shiftMonth(M, -1)`. Collection months are set from these.
- Amounts are `new Prisma.Decimal("…")` from `../../generated/prisma/browser`.

Users: `u1` Ram (`ram_k`), `u2` Sita (no username), `u3` Mina (`mina`), `u4` Jay (`jay_np`). All four have a `displayName`.

Default expenses (the sum is Rs 37,185.00; e1–e9 fall in the last 30 days and sum to Rs 15,735.00):

| id | who | description | amount | at |
|---|---|---|---|---|
| e1 | Ram | milk | 200.00 | ago(0, 2) |
| e2 | Sita | vegetables for the week | 450.00 | ago(0, 3) |
| e3 | Jay | rice 25 kg | 2150.00 | ago(1, 2) |
| e4 | Jay | eggs (30) | 540.00 | ago(1, 2) |
| e5 | Mina | चिया पत्ती | 240.00 | ago(1, 3) |
| e6 | Sita | gas refill | 1950.00 | ago(4, 1) |
| e7 | Mina | toilet paper, dish soap and sponges | 320.00 | ago(4, 2) |
| e8 | Ram | momo masala | 85.00 | ago(4, 3) |
| e9 | Ram | groceries for the month | 9800.00 | ago(9, 1) |
| e10 | Sita | cooking oil 5 L | 1100.00 | ago(35, 2) |
| e11 | Mina | groceries for the month | 12400.00 | ago(38, 1) |
| e12 | Jay | wifi bill | 6000.00 | ago(40, 1) |
| e13 | Ram | gas refill | 1950.00 | ago(45, 1) |

Default collections: `c1` grocery M 5000, `c2` wifi M 1500, `c3` gas M 500, `c4` grocery P 5000,
`c5` wifi P 1500. Default contributions (the sum is Rs 50,430.50):

| id | collection | who | amount | at |
|---|---|---|---|---|
| p1 | c1 | Ram | 5000 | ago(8, 1) |
| p2 | c1 | Sita | 5000 | ago(5, 2) |
| p3 | c1 | Mina | 2000 | ago(12, 3) |
| p4 | c1 | Mina | 1000 | ago(7, 2) |
| p5 | c1 | Jay | 5000 | ago(14, 1) |
| p6 | c2 | Sita | 1500 | ago(9, 2) |
| p7 | c2 | Mina | 1500 | ago(10, 1) |
| p8 | c2 | Jay | 1700 | ago(4, 1) |
| p9 | c3 | Ram | 500 | ago(16, 1) |
| p10 | c3 | Sita | 500 | ago(16, 2) |
| p11 | c3 | Mina | 500 | ago(15, 1) |
| p12 | c3 | Jay | 500 | ago(16, 3) |
| p13 | c4 | Ram | 5000 | ago(38, 2) |
| p14 | c4 | Sita | 5000 | ago(39, 1) |
| p15 | c4 | Mina | 5000 | ago(39, 2) |
| p16 | c4 | Jay | 5000 | ago(40, 2) |
| p17 | c5 | Ram | 1230.50 | ago(36, 1) |
| p18 | c5 | Sita | 1500 | ago(37, 1) |
| p19 | c5 | Mina | 1500 | ago(37, 2) |
| p20 | c5 | Jay | 1500 | ago(37, 3) |

Default opening balance: Rs 1,000.00. Other scenarios are changes to the default:

| Scenario | Change | What it shows |
|---|---|---|
| `empty` | Opening 1000; no users, expenses or collections | Day 0: every list empty; pot is the opening balance |
| `unpaid` | Drop p1–p12; opening 20000 | This month's collections have no payments yet |
| `settled` | Add p21 (c1, Mina, 2000, ago(1, 1)), p22 (c2, Ram, 1500, ago(2, 1)), p23 (c5, Ram, 269.50, ago(3, 1)) | Collections exist, nobody owes |
| `low` | Add e14 (Sita, "gas stove and cylinder", 12245.50, ago(2, 1)) | Rs 2,000.00 left, about 2 days |
| `overspent` | Add e14 (Jay, "fridge repair", 16045.50, ago(2, 1)) | Rs 1,800.00 short, Rs 450.00 each |
| `day-one` | Opening 1000; c1–c3 with no contributions; no expenses | Collections exist, no known roommates |

`slow` returns default data after 1.5 s (previews `loading.tsx`). `error` throws (previews `error.tsx`).

#### 4c. `src/lib/dashboard/views.ts`: rows to display strings

First export the existing `capitalize` in `src/lib/messages.ts`: add the `export` keyword only. Then:

```ts
import { kathmanduDay } from "../collections";
import { displayName, formatDayLabel, formatMoney, formatTime, formatWhen, initials } from "../format";
import { capitalize } from "../messages";
import { monthName } from "../months";
import { formatDayMonth } from "../swaps";
import type { CollectionRow, ExpenseRow, PaymentRow, UserRow } from "./rows";
import {
  collectionShares,
  RUNWAY_WINDOW_DAYS,
  sum,
  type MemberShare,
  type OwedShare,
  type PotStatus,
  type PotSummary,
  type ShareStatus,
} from "./standings";

export type ExpenseView = { id: string; what: string; who: string; at: string; time: string; amount: string };
export type ExpenseDayView = { label: string; expenses: ExpenseView[] };
export type PaymentView = { id: string; who: string; collection: string; when: string; amount: string };
export type OwedView = { id: string; name: string; initials: string; label: string; amount: string };
export type MemberView = { id: string; name: string; initials: string; status: ShareStatus; note: string };
export type CollectionView = {
  id: string;
  name: string;
  each: string;
  paidCount: number;
  memberCount: number;
  collected: string;
  target: string;
  members: MemberView[];
};
export type PotView = {
  status: PotStatus;
  amount: string;
  word: "left" | "short";
  runway: string | null;
  ledger: { startingCash: string; paidIn: string; spent: string; closingLabel: "Left" | "Short"; closing: string };
  overspent: { each: string; command: string } | null;
};

// Past two months an exact day count stops being useful
const RUNWAY_CAP_DAYS = 60;

export function countLabel(count: number): string {
  return count === 1 ? "1 item" : `${count} items`;
}

export function expenseView(row: ExpenseRow, now: Date): ExpenseView {
  return {
    id: row.id,
    what: row.description,
    who: displayName(row.user),
    at: formatWhen(row.createdAt, now),
    time: formatTime(row.createdAt),
    amount: formatMoney(row.amount),
  };
}

// Rows arrive newest first, so one day's rows are already together
export function groupExpensesByDay(rows: ExpenseRow[], now: Date): ExpenseDayView[] {
  const days: ExpenseDayView[] = [];
  for (const row of rows) {
    const label = formatDayLabel(row.createdAt, now);
    const day = days.at(-1);
    if (day?.label === label) day.expenses.push(expenseView(row, now));
    else days.push({ label, expenses: [expenseView(row, now)] });
  }
  return days;
}

export function paymentView(row: PaymentRow, now: Date): PaymentView {
  return {
    id: row.id,
    who: displayName(row.user),
    collection: capitalize(row.collection.label),
    when: formatWhen(row.paidAt, now),
    amount: formatMoney(row.amount),
  };
}

export function owedView(share: OwedShare): OwedView {
  const name = displayName(share.user);
  return {
    id: `${share.user.id}-${share.month}-${share.label}`,
    name,
    initials: initials(name),
    label: `${capitalize(share.label)} · ${monthName(share.month)}`,
    amount: formatMoney(share.amount),
  };
}

export function earlierOwedLine(share: OwedShare): string {
  return `${displayName(share.user)} still owes ${formatMoney(share.amount)} for ${capitalize(share.label)} (${monthName(share.month)}).`;
}

function memberNote(share: MemberShare): string {
  const lastPaid = share.lastPaidAt ? formatDayMonth(kathmanduDay(share.lastPaidAt)) : "";
  switch (share.status) {
    case "paid":
      return `Paid ${lastPaid}`;
    case "partial":
      return `${formatMoney(share.paid)} of ${formatMoney(share.due)} · last paid ${lastPaid}`;
    case "extra":
      return `${formatMoney(share.paid.minus(share.due))} extra · last paid ${lastPaid}`;
    case "owes":
      return `Owes ${formatMoney(share.due)}`;
  }
}

export function collectionView(row: CollectionRow, members: UserRow[]): CollectionView {
  const shares = collectionShares(row, members);
  return {
    id: row.id,
    name: capitalize(row.label),
    each: `${formatMoney(row.amountPerPerson)} each`,
    paidCount: shares.filter((share) => share.status === "paid" || share.status === "extra").length,
    memberCount: members.length,
    collected: formatMoney(sum(row.contributions.map((contribution) => contribution.amount))),
    target: formatMoney(row.amountPerPerson.times(members.length)),
    members: shares.map((share) => {
      const name = displayName(share.user);
      return { id: share.user.id, name, initials: initials(name), status: share.status, note: memberNote(share) };
    }),
  };
}

export function runwayText(days: number | null): string {
  if (days === null) return `No spending in the last ${RUNWAY_WINDOW_DAYS} days`;
  if (days === 0) return "Not enough for another day";
  if (days > RUNWAY_CAP_DAYS) return "Enough for 2+ months";
  return `Enough for about ${days} more ${days === 1 ? "day" : "days"}`;
}

export function potView(pot: PotSummary): PotView {
  const closing = formatMoney(pot.shortBy ?? pot.left);
  return {
    status: pot.status,
    amount: closing,
    word: pot.shortBy ? "short" : "left",
    runway: pot.shortBy ? null : runwayText(pot.runwayDays),
    ledger: {
      startingCash: formatMoney(pot.openingBalance),
      paidIn: formatMoney(pot.paidIn),
      spent: formatMoney(pot.spent),
      closingLabel: pot.shortBy ? "Short" : "Left",
      closing,
    },
    overspent: pot.collectEach
      ? { each: formatMoney(pot.collectEach), command: `/collect extra ${pot.collectEach.toFixed(0)}` }
      : null,
  };
}
```

#### 4d. Tests

`src/lib/dashboard/views.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { Prisma } from "../../generated/prisma/browser";
import type { CollectionRow, ExpenseRow, UserRow } from "./rows";
import { potSummary } from "./standings";
import { collectionView, earlierOwedLine, groupExpensesByDay, potView, runwayText } from "./views";

const d = (value: string) => new Prisma.Decimal(value);
const now = new Date("2026-09-24T04:57:00.000Z");
const user = (id: string, name: string): UserRow => ({ id, displayName: name, username: null });
const [jay, mina, ram, sita] = [user("u4", "Jay"), user("u3", "Mina"), user("u1", "Ram"), user("u2", "Sita")];
const members = [jay, mina, ram, sita];
const totals = (opening: string, paidIn: string, spent: string) => ({
  openingBalance: d(opening),
  paidIn: d(paidIn),
  spent: d(spent),
});

describe("collectionView", () => {
  const wifi: CollectionRow = {
    id: "c2",
    label: "wifi",
    month: "2026-09",
    amountPerPerson: d("1500"),
    contributions: [
      { id: "p8", userId: "u4", amount: d("1700"), paidAt: new Date("2026-09-22T03:00:00.000Z") },
      { id: "p7", userId: "u3", amount: d("1500"), paidAt: new Date("2026-09-16T10:00:00.000Z") },
      { id: "p6", userId: "u2", amount: d("1500"), paidAt: new Date("2026-09-17T13:27:00.000Z") },
    ],
  };

  it("builds the card", () => {
    expect(collectionView(wifi, members)).toEqual({
      id: "c2",
      name: "Wifi",
      each: "Rs 1,500.00 each",
      paidCount: 3,
      memberCount: 4,
      collected: "Rs 4,700.00",
      target: "Rs 6,000.00",
      members: [
        { id: "u4", name: "Jay", initials: "J", status: "extra", note: "Rs 200.00 extra · last paid 22 Sep" },
        { id: "u3", name: "Mina", initials: "M", status: "paid", note: "Paid 16 Sep" },
        { id: "u1", name: "Ram", initials: "R", status: "owes", note: "Owes Rs 1,500.00" },
        { id: "u2", name: "Sita", initials: "S", status: "paid", note: "Paid 17 Sep" },
      ],
    });
  });

  it("notes a part payment", () => {
    const grocery: CollectionRow = {
      id: "c1",
      label: "grocery",
      month: "2026-09",
      amountPerPerson: d("5000"),
      contributions: [
        { id: "p3", userId: "u3", amount: d("2000"), paidAt: new Date("2026-09-12T04:00:00.000Z") },
        { id: "p4", userId: "u3", amount: d("1000"), paidAt: new Date("2026-09-19T12:45:00.000Z") },
      ],
    };
    expect(collectionView(grocery, [mina]).members[0].note).toBe("Rs 3,000.00 of Rs 5,000.00 · last paid 19 Sep");
  });

  it("has an empty roster before anyone posts", () => {
    const view = collectionView(wifi, []);
    expect(view.members).toEqual([]);
    expect(view.target).toBe("Rs 0.00");
  });
});

describe("groupExpensesByDay", () => {
  const expense = (id: string, createdAt: string): ExpenseRow => ({
    id,
    description: "milk",
    amount: d("200"),
    createdAt: new Date(createdAt),
    user: ram,
  });

  it("groups newest-first rows under Kathmandu day labels", () => {
    const days = groupExpensesByDay(
      [
        expense("e1", "2026-09-24T02:25:00.000Z"),
        expense("e2", "2026-09-24T01:47:00.000Z"),
        expense("e3", "2026-09-23T12:57:00.000Z"),
        expense("e6", "2026-09-20T03:30:00.000Z"),
      ],
      now,
    );
    expect(days.map((day) => [day.label, day.expenses.map((row) => row.id)])).toEqual([
      ["Today", ["e1", "e2"]],
      ["Yesterday", ["e3"]],
      ["Sun 20 Sep", ["e6"]],
    ]);
    expect(days[0].expenses[0]).toMatchObject({ who: "Ram", time: "8:10 AM", at: "Today 8:10 AM", amount: "Rs 200.00" });
  });
});

describe("potView", () => {
  it("shows what is left and how long it lasts", () => {
    expect(potView(potSummary(totals("1000", "24700", "22460"), d("8100"), 4))).toMatchObject({
      status: "on-track",
      amount: "Rs 3,240.00",
      word: "left",
      runway: "Enough for about 12 more days",
      overspent: null,
      ledger: {
        startingCash: "Rs 1,000.00",
        paidIn: "Rs 24,700.00",
        spent: "Rs 22,460.00",
        closingLabel: "Left",
        closing: "Rs 3,240.00",
      },
    });
  });

  it("shows the shortfall and the command to cover it", () => {
    expect(potView(potSummary(totals("1000", "20000", "22800"), d("8100"), 4))).toMatchObject({
      status: "overspent",
      amount: "Rs 1,800.00",
      word: "short",
      runway: null,
      ledger: { closingLabel: "Short", closing: "Rs 1,800.00" },
      overspent: { each: "Rs 450.00", command: "/collect extra 450" },
    });
  });
});

describe("runwayText", () => {
  it.each([
    [null, "No spending in the last 30 days"],
    [0, "Not enough for another day"],
    [1, "Enough for about 1 more day"],
    [12, "Enough for about 12 more days"],
    [61, "Enough for 2+ months"],
  ])("words %s days as %s", (days, text) => {
    expect(runwayText(days)).toBe(text);
  });
});

describe("earlierOwedLine", () => {
  it("names the person, amount, collection and month", () => {
    expect(earlierOwedLine({ user: ram, label: "wifi", month: "2026-08", amount: d("269.5") })).toBe(
      "Ram still owes Rs 269.50 for Wifi (August 2026).",
    );
  });
});
```

`src/lib/dashboard/source.test.ts`. These tests prove that each preview scenario really produces its state:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";

import { dashboardSource, resolveScenario } from "./source";
import { potSummary, runwayWindowStart, stillOwed } from "./standings";

const now = new Date("2026-09-24T04:57:00.000Z");

async function load(preview: string) {
  const source = await dashboardSource(preview, now);
  const [totals, spent, members, collections] = await Promise.all([
    source.potTotals(),
    source.spentSince(runwayWindowStart(now)),
    source.members(),
    source.allCollections(),
  ]);
  return {
    source,
    members,
    collections,
    pot: potSummary(totals, spent, members.length),
    owed: stillOwed(collections, members),
  };
}

describe("default data", () => {
  it("has four roommates, three unpaid shares and a healthy pot", async () => {
    const { members, owed, pot } = await load("default");
    expect(members.map((member) => member.displayName)).toEqual(["Jay", "Mina", "Ram", "Sita"]);
    expect(owed.map((share) => [share.user.displayName, share.label, share.month, share.amount.toFixed(2)])).toEqual([
      ["Ram", "wifi", "2026-08", "269.50"],
      ["Mina", "grocery", "2026-09", "2000.00"],
      ["Ram", "wifi", "2026-09", "1500.00"],
    ]);
    expect(pot.left.toFixed(2)).toBe("14245.50");
    expect(pot.runwayDays).toBe(27);
    expect(pot.status).toBe("on-track");
  });

  it("splits rows by Kathmandu month", async () => {
    const { source } = await load("default");
    expect((await source.expensesForMonth("2026-09")).map((row) => row.id)).toEqual([
      "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9",
    ]);
    expect(await source.expensesForMonth("2026-08")).toHaveLength(4);
    expect(await source.expensesForMonth("2026-06")).toEqual([]);
    expect(await source.collectionsForMonth("2026-09")).toHaveLength(3);
    expect((await source.paymentsForMonth("2026-09")).map((row) => row.id)).toEqual([
      "p8", "p2", "p4", "p1", "p6", "p7", "p3", "p5", "p11", "p9", "p10", "p12",
    ]);
    expect((await source.latestPayments(5)).map((row) => row.id)).toEqual(["p8", "p2", "p4", "p1", "p6"]);
    expect((await source.latestExpenses(5)).map((row) => row.id)).toEqual(["e1", "e2", "e3", "e4", "e5"]);
  });
});

describe("preview scenarios", () => {
  it("empty: only the opening balance", async () => {
    const { members, collections, pot } = await load("empty");
    expect(members).toEqual([]);
    expect(collections).toEqual([]);
    expect(pot.left.toFixed(2)).toBe("1000.00");
    expect(pot.runwayDays).toBeNull();
  });

  it("unpaid: this month's collections have no payments", async () => {
    const { source, owed, pot } = await load("unpaid");
    expect(await source.paymentsForMonth("2026-09")).toEqual([]);
    expect(owed).toHaveLength(13);
    expect(pot.left.toFixed(2)).toBe("8545.50");
  });

  it("settled: collections exist and nobody owes", async () => {
    const { collections, owed, pot } = await load("settled");
    expect(collections.length).toBeGreaterThan(0);
    expect(owed).toEqual([]);
    expect(pot.left.toFixed(2)).toBe("18015.00");
  });

  it("low: under a week of spending left", async () => {
    const { pot } = await load("low");
    expect(pot.left.toFixed(2)).toBe("2000.00");
    expect(pot.runwayDays).toBe(2);
    expect(pot.status).toBe("running-low");
  });

  it("overspent: Rs 1,800 short, Rs 450 each", async () => {
    const { pot } = await load("overspent");
    expect(pot.shortBy?.toFixed(2)).toBe("1800.00");
    expect(pot.collectEach?.toFixed(0)).toBe("450");
  });

  it("day-one: collections but no known roommates", async () => {
    const { source, members, owed } = await load("day-one");
    expect(members).toEqual([]);
    expect(await source.collectionsForMonth("2026-09")).toHaveLength(3);
    expect(owed).toEqual([]);
  });

  it("error: loading fails", async () => {
    await expect(dashboardSource("error", now)).rejects.toThrow("Preview");
  });
});

describe("resolveScenario", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["low", "low"],
    ["nope", "default"],
    [undefined, "default"],
    [["low", "empty"], "default"],
  ])("reads %j as %s", (preview, scenario) => {
    expect(resolveScenario(preview)).toBe(scenario);
  });

  it("ignores previews in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(resolveScenario("low")).toBe("default");
  });
});
```

### Step 5: Expenses page on month data (commit: `feat: wire expenses page to month data`)

**`src/components/roomly/month-switcher.tsx`** now takes `{ month, now, preview }` and builds its own links:

```tsx
function monthHref(month: string, preview: string | string[] | undefined) {
  const params = new URLSearchParams({ month });
  if (typeof preview === "string") params.set("preview", preview);
  return `?${params}`;
}

export function MonthSwitcher({ month, now, preview }: { month: string; now: Date; preview?: string | string[] }) {
  const { previous, next } = monthNav(month, now);
  // …same ButtonGroup markup as today. The label is monthName(month).
  // Previous is a Link to monthHref(previous, preview).
  // Next is a Link to monthHref(next, preview) when next is set,
  // else the current disabled <Button>. Keep its existing comment.
}
```

**Change the type imports** in `expense-items.tsx` and `payment-items.tsx`: `Expense` becomes `ExpenseView` and
`Payment` becomes `PaymentView`, both from `@/lib/dashboard/views`. In `status-badge.tsx`, `ContributionStatus`
becomes `ShareStatus` from `@/lib/dashboard/standings`. No markup changes.

**`src/app/(dashboard)/expenses/page.tsx`**:

```tsx
export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const { month: monthParam, preview } = await searchParams;
  const now = new Date();
  const month = resolveMonth(monthParam, now);
  const source = await dashboardSource(preview, now);
  const expenses = await source.expensesForMonth(month);
  const days = groupExpensesByDay(expenses, now);
  const total = formatMoney(sum(expenses.map((expense) => expense.amount)));
  // PageHeader action: <MonthSwitcher month={month} now={now} preview={preview} />
  // Rows: "Spent {total} · {countLabel(expenses.length)}", then the mobile day list (days)
  // and the desktop table (days.flatMap, footer "Month total" = total).
  // Empty: see the table below. The "edit the message in Telegram" Alert stays.
}
```

Empty state (shadcn `Empty`, `IconReceipt`). The copy depends on `isCurrentMonth(month, now)`:

| Month | Title | Description |
|---|---|---|
| Current | No expenses in September 2026 yet | In the group, send `200 milk` |
| Past | No expenses in August 2026 | Nothing was recorded that month. |

### Step 6: Collections page on month data (commit: `feat: wire collections page to month data`)

**`src/app/(dashboard)/collections/page.tsx`**: the same `month`/`preview`/`source` start as Expenses, then:

```tsx
const [collections, allCollections, members, payments] = await Promise.all([
  source.collectionsForMonth(month),
  source.allCollections(),
  source.members(),
  source.paymentsForMonth(month),
]);
const earlier = stillOwed(allCollections, members).filter((share) => share.month < month);
```

- **Banner** (`Alert variant="warning"`, title "Outstanding from earlier months"). Render it only when
  `earlier.length > 0`: a `<ul>` with one `earlierOwedLine(share)` per `<li>`. There is no "nothing outstanding" version.
- **Cards:** `collections.map((row) => collectionView(row, members))` into the existing `CollectionCard`. When
  `memberCount === 0`, hide the `Progress` and show a muted `Item`: **"No roommates yet"** / "Roommates show up
  after they post an expense or a payment."
- **Payments card:** only when `collections.length > 0`. List `payments.map((row) => paymentView(row, now))`,
  or an `Empty` with `IconCash`.
- Keep the footnote "Only roommates who have posted in the group show up here."

| Section | Condition | Title | Description |
|---|---|---|---|
| Cards | current month, none | No collections in September 2026 yet | Create one in the group: `/collect grocery 1500` |
| Cards | past month, none | No collections in August 2026 | None were created that month. |
| Card roster | no known roommates | No roommates yet | Roommates show up after they post an expense or a payment. |
| Payments | collections exist, no payments | No payments yet for September 2026 | Pay with `/paid 1500 grocery` |
| Banner | nothing owed from earlier months | *(not rendered)* | — |

### Step 7: Home page, Pot card redesign, two-way Still owed (commit: `feat: wire home page to dashboard data`)

**Pot card.** Direction: a calm ledger. Status is shown in words and days, and the arithmetic is one tap away.
UX fixes over the current card:
- It drops the "Left" badge, which repeated the title.
- It answers "is this enough?" with the runway.
- The breakdown now closes with a total, so it can be checked at a glance.
- The ledger says "so far", so all-time totals are no longer read as this month.

It keeps the current Card, badge and big-number style. `src/components/roomly/pot-card.tsx` becomes:

```tsx
import { IconAlertTriangle, IconCheck, IconChevronDown, IconHourglassLow } from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { BotCommand } from "@/components/roomly/bot-command";
import { RUNWAY_WINDOW_DAYS } from "@/lib/dashboard/standings";
import type { PotView } from "@/lib/dashboard/views";
import { cn } from "@/lib/utils";

const statuses = {
  "on-track": { label: "On track", icon: IconCheck, variant: "success", tone: "text-success" },
  "running-low": { label: "Running low", icon: IconHourglassLow, variant: "warning", tone: "text-warning" },
  overspent: { label: "Overspent", icon: IconAlertTriangle, variant: "destructive", tone: "text-destructive" },
} as const;

export function PotCard({ pot }: { pot: PotView }) {
  const { label, icon: Icon, variant, tone } = statuses[pot.status];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Shared pot</CardTitle>
        <CardAction>
          <Badge variant={variant}>
            <Icon data-icon="inline-start" />
            {label}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="flex items-baseline gap-2">
            <span className={cn("text-3xl font-semibold tabular-nums", tone)}>{pot.amount}</span>
            <span className="text-muted-foreground">{pot.word}</span>
          </p>
          {pot.runway && <p className="text-sm text-muted-foreground">{pot.runway}</p>}
        </div>
        <Collapsible className="flex flex-col gap-2">
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="self-start" />}>
            How it adds up
            <IconChevronDown
              data-icon="inline-end"
              className="transition-transform group-data-panel-open/button:rotate-180"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="flex flex-col gap-2 text-sm">
            <dl className="flex flex-col gap-2">
              <PotLine label="Starting cash" value={pot.ledger.startingCash} />
              <PotLine sign="+" label="Paid in so far" value={pot.ledger.paidIn} />
              <PotLine sign="−" label="Spent so far" value={pot.ledger.spent} />
            </dl>
            <Separator />
            <dl>
              <PotLine sign="=" label={pot.ledger.closingLabel} value={pot.ledger.closing} />
            </dl>
            {pot.runway && (
              <p className="text-xs text-muted-foreground">
                The day count uses the last {RUNWAY_WINDOW_DAYS} days of spending.
              </p>
            )}
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}

function PotLine({ sign = "", label, value }: { sign?: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">
        <span aria-hidden className="inline-block w-4">
          {sign}
        </span>
        {label}
      </dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export function OverspentAlert({ each, command }: { each: string; command: string }) {
  return (
    <Alert variant="destructive">
      <IconAlertTriangle />
      <AlertTitle>Collect {each} each to fill the gap</AlertTitle>
      <AlertDescription>
        <p>
          Send in the group: <BotCommand>{command}</BotCommand>
        </p>
      </AlertDescription>
    </Alert>
  );
}
```

Wording changes, old to new:

| Old | New |
|---|---|
| "Pot left" | "Shared pot" |
| "Left" badge | "On track", "Running low" or "Overspent" |
| "Over by Rs X" | "Rs X short" |
| Opening / + Paid in / − Spent | Starting cash / + Paid in so far / − Spent so far / = Left (or Short) |
| "Collect Rs X each" | "Collect Rs X each to fill the gap" |

The toggle uses the same style as Supplies' "Show all".

**`src/components/roomly/refresh-button.tsx`** (new, `"use client"`) wires the existing dead button:
`useRouter().refresh()` inside `useTransition`. While pending, the button is disabled, sets `aria-busy`, shows
`Spinner` in place of `IconRefresh`, and reads "Refreshing…".

**`src/app/(dashboard)/page.tsx`** (moved in Step 8):

```tsx
const LATEST_LIMIT = 5;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { preview } = await searchParams;
  const now = new Date();
  const source = await dashboardSource(preview, now);
  const [totals, spentRecently, members, collections, latestExpenses, latestPayments] = await Promise.all([
    source.potTotals(),
    source.spentSince(runwayWindowStart(now)),
    source.members(),
    source.allCollections(),
    source.latestExpenses(LATEST_LIMIT),
    source.latestPayments(LATEST_LIMIT),
  ]);
  const pot = potView(potSummary(totals, spentRecently, members.length));
  const owed = stillOwed(collections, members).map(owedView);
  // Same layout as today. PotCard, then {pot.overspent && <OverspentAlert … />} in its current place,
  // then StillOwedCard hasCollections={collections.length > 0} owed={owed}.
  // Latest cards take view props. SuppliesStrip is unchanged.
  // Footer: "Updated {formatTime(now)}"; header action: <RefreshButton />.
}
```

Home empty states (each different):

| Section | Condition | Treatment |
|---|---|---|
| Still owed | no collections ever | `Empty`, `IconWallet`: **No collections yet** / Start one in the group: `/collect grocery 1500` |
| Still owed | collections exist, nothing owed | muted `Item`, `IconCircleCheck` in `text-success`: **All settled** / No unpaid shares right now. |
| Latest expenses | no expenses ever | **No expenses yet** / In the group, send `200 milk` (existing) |
| Latest payments | no payments ever | `IconCash`: **No payments yet** / Pay into a collection with `/paid 1500 grocery` |
| Shared pot | never empty | Always a number; on day 0 it shows the opening balance |

**`src/lib/mock-data.ts`**: delete everything the dashboard no longer reads. Keep only `Supply`, `SupplyRun`,
`supplies` and `loginError`, plus their icon imports. Supplies and Login stay untouched. The top comment stays.

### Step 8: Loading and error states per route (commit: `feat: add loading and error states per route`)

1. **Move Home into a route group:** `git mv "src/app/(dashboard)/page.tsx" "src/app/(dashboard)/(home)/page.tsx"`.
   The URL stays `/`.
2. **`src/components/roomly/list-skeleton.tsx`**: `ListSkeleton({ rows })` renders `rows` lines. Each line has
   two stacked `Skeleton`s on the left (`h-4 w-2/3`, `h-3 w-1/3`) and one on the right (`h-4 w-20`).
3. **`src/components/roomly/error-state.tsx`** (`"use client"`): the current `(dashboard)/error.tsx` body moves
   here as `ErrorState({ description, retry })`. It shows `Empty` + `IconCloudOff` + "Something went wrong" +
   description, with "Try again" (calls `retry()`) and "Go home".
4. **Loading files** (Server Components). Each one renders `PageHeader`, a
   `<p role="status" className="sr-only">Loading …</p>`, and skeletons shaped like its page:
   - `(home)/loading.tsx`. Its only comment: `// Lives in (home) so this skeleton never shows on sibling routes`.
     Header action: `Skeleton h-11 w-32`. Left column: a Pot card (amount `h-9 w-48`, runway `h-4 w-56`, toggle
     `h-8 w-32`) and a Still owed card with `ListSkeleton rows={3}`. Right column: two cards with
     `ListSkeleton rows={5}`.
   - `expenses/loading.tsx`. Header action: `Skeleton h-11 w-44`. Summary `h-4 w-48`. One card with `ListSkeleton rows={8}`.
   - `collections/loading.tsx`. Same header. Two cards in the page's grid, each with a title, a `h-2 w-full`
     bar and `ListSkeleton rows={4}`.
5. **Error files** (`"use client"`, props `{ error, retry }`, per `error.md`). Each renders `PageHeader` with the route
   title, then `ErrorState` with its own description:
   - `(home)/error.tsx`: "Your data is safe. The pot and latest activity just didn't load."
   - `expenses/error.tsx`: "Your data is safe. This month's expenses just didn't load."
   - `collections/error.tsx`: "Your data is safe. This month's collections just didn't load."
   - `(dashboard)/error.tsx` stays as the fallback for Supplies and now uses `ErrorState` with
     "Your data is safe, this just didn't load."

## Verification

Commands: `npm test`, `npm run lint`, `npm run build`. All must pass.

Manual, with `npm run dev`. Check each URL at 390 px and 1440 px wide:

| URL | Expect |
|---|---|
| `/` | "Rs 14,245.50 left", **On track**, "Enough for about 27 more days". "How it adds up" opens a ledger ending "= Left Rs 14,245.50". Still owed: 3 rows. Latest: 5 + 5. |
| `/?preview=empty` | "Rs 1,000.00 left", "No spending in the last 30 days", **No collections yet**, **No expenses yet**, **No payments yet** |
| `/?preview=settled` | Still owed shows **All settled** with a green check |
| `/?preview=low` | Amber "Rs 2,000.00 left", **Running low**, "Enough for about 2 more days" |
| `/?preview=overspent` | Red "Rs 1,800.00 short", **Overspent**, alert "Collect Rs 450.00 each to fill the gap" + `/collect extra 450`, ledger "= Short" |
| `/?preview=slow` | Home skeleton for about 1.5 s |
| `/?preview=error` | Home error boundary. Dismiss the dev overlay first. "Try again" fails again by design; "Go home" recovers. |
| `/expenses` | Current month; Next disabled; day groups on mobile; table + "Month total" on desktop |
| `/expenses?month=` three months back | Past-month empty copy, with no bot command |
| `/expenses?month=2099-01` and `?month=junk` | Fall back to the current month |
| `/expenses?preview=empty` | Current-month empty copy with `200 milk` |
| `/collections` | Banner "Ram still owes Rs 269.50 for Wifi (…)"; 3 cards; 12 payments |
| `/collections?month=` previous month | No banner; 2 cards |
| `/collections?preview=settled` | No banner |
| `/collections?preview=unpaid` | Cards "0 of 4 paid"; payments empty copy |
| `/collections?preview=day-one` | Cards show "No roommates yet" and no progress bar |
| `/collections?preview=empty` | "No collections in <current month> yet" |
| `/` then the Supplies tab | No Home skeleton flash; Supplies unchanged |
| Keyboard | Tab reaches the month arrows and "How it adds up" (Enter/Space toggles it). Disabled Next is skipped. Stepping months keeps `?preview=`. |
| Refresh | Spinner and "Refreshing…", then the "Updated" time changes |

## Out of scope (do not build)

- **Any database query or Prisma import** in dashboard code. See Deferred: query layer.
- **Changes to Supplies or Login.** They stay as built, on their pre-formatted mock.
- A custom date-range picker.
- BS (Bikram Sambat) calendar support, anywhere.
- Dashboard auth or gating. The Login page stays a mock.
- Any dashboard-side mutation: no forms, no Server Actions, no editing.
- A membership table. Membership stays derived from who posted.
- Design-plan "Later" items: auto-refresh on focus, PWA manifest, dark mode, person filter, a lower bound for the Previous arrow.

## Known limitations

- **Membership proxy.** A roommate who has never posted an expense or a payment does not exist to the
  dashboard. Their shares are missing from Still owed. On day one, a collection created before anyone posts
  shows **All settled** on Home and "No roommates yet" in its card (`?preview=day-one`).
- **Runway is an estimate.** It uses spending from the last 30 days and assumes a full 30 days of history. In
  the first month it reads optimistic.
- **Mock clock.** Fixtures are relative to the real clock, so which mock rows fall in "this month" shifts with
  the date. Early in a month the current month has few rows, and some mock payments can predate their
  collection's month.
- The **Previous arrow never disables**. A floor at the first month with data needs a query (Phase 3b).
- **`?preview=error`** shows Next's dev error overlay above the boundary. Dismiss it to see `error.tsx`.
- Digits are grouped Western style (`Rs 1,000,000.00`), not lakh style (design plan open question 6).
- The Kathmandu offset (+05:45) is fixed in `months.ts`. Nepal has no DST, and tests check it against the Intl-based `monthOf()`.
- Standings are recomputed in JS over all collections on each request. That is fine for 4 users.

## Definition of done

- [ ] `npm test` passes, including the new `months`, `format`, `standings`, `views` and `source` suites.
- [ ] `npm run lint` and `npm run build` are clean.
- [ ] No dashboard file imports `@/lib/prisma`. Row types come only from generated Prisma types.
- [ ] Every row in the Verification table behaves as described.
- [ ] Next is disabled on the current Kathmandu month on Expenses and Collections. Future and invalid `?month=` fall back to the current month.
- [ ] Home, Expenses and Collections each have their own `loading.tsx` and `error.tsx`. The Home skeleton never appears on another route.
- [ ] Every list section has the distinct empty state listed in Steps 5–7.
- [ ] The Pot card matches Step 7 in On track, Running low and Overspent states.
- [ ] Supplies and Login are unchanged. No date-range picker, BS calendar code, auth or mutations.
- [ ] Eight commits, one per step.

## Deferred: query layer (Phase 3b)

Phase 3b implements `DashboardSource` against Prisma (`src/lib/prisma.ts`) and returns it from
`dashboardSource()`. It keeps method names and row shapes, so pages and components do not change. Adjust the
original draft below as follows:

- Keep money as Decimal: use `_sum` values directly, no `Number()`. Reuse `sum`, `deriveMembers` and `stillOwed` from `standings.ts`.
- Select users as `{ id: true, displayName: true, username: true }`. Both names are nullable.
- The schema allows many groups and the dashboard has no picker. Decide how the group is chosen (for example, one env var).
- Add `spentSince`: `prisma.expense.aggregate({ where: { groupId, createdAt: { gte: since } }, _sum: { amount: true } })`.
- `collectionsForMonth` uses `where: { groupId, month }`. `month` is already `"YYYY-MM"`.
- `paymentsForMonth` uses `where: { groupId, collection: { month } }`.
- Order expenses with `[{ createdAt: "desc" }, { itemIndex: "asc" }]`.
- Decide then whether `?preview=` stays as a dev tool.

Original draft, kept as written:

> ## Step 2 — Query layer (commit: `feat: dashboard Prisma queries`)
>
> New files under `lib/queries/`. No UI, no Next.js imports — plain async
> functions taking `groupId` (and sometimes `year`/`month`), returning plain
> data. Adjust field/relation names to match the real schema found in Step 0.
>
> **`lib/queries/pot.ts`** — all-time, never month-scoped:
> ```ts
> export async function getPotLeft(groupId: string) {
>   const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
>   const [contrib, expense] = await Promise.all([
>     prisma.contribution.aggregate({ where: { groupId }, _sum: { amount: true } }),
>     prisma.expense.aggregate({ where: { groupId }, _sum: { amount: true } }),
>   ]);
>   const opening = Number(group.openingBalance);
>   const paidIn = Number(contrib._sum.amount ?? 0);
>   const spent = Number(expense._sum.amount ?? 0);
>   return { opening, paidIn, spent, potLeft: opening + paidIn - spent };
> }
> ```
>
> **`lib/queries/members.ts`**:
> ```ts
> export async function getGroupMembers(groupId: string) {
>   const [fromExpenses, fromContributions] = await Promise.all([
>     prisma.expense.findMany({ where: { groupId }, distinct: ["userId"], select: { user: true } }),
>     prisma.contribution.findMany({ where: { groupId }, distinct: ["userId"], select: { user: true } }),
>   ]);
>   const byId = new Map();
>   [...fromExpenses, ...fromContributions].forEach(r => byId.set(r.user.id, r.user));
>   return [...byId.values()];
> }
> ```
>
> **`lib/queries/still-owed.ts`** — all-time, ignores whatever month is
> selected elsewhere:
> ```ts
> export async function getStillOwed(groupId: string) {
>   const [members, collections] = await Promise.all([
>     getGroupMembers(groupId),
>     prisma.collection.findMany({ where: { groupId }, include: { contributions: true } }),
>   ]);
>
>   const owed: { userId: string; displayName: string; label: string; month: string; amountDue: number }[] = [];
>   for (const c of collections) {
>     for (const member of members) {
>       const paid = c.contributions
>         .filter(ct => ct.userId === member.id)
>         .reduce((sum, ct) => sum + Number(ct.amount), 0);
>       const due = Number(c.amountPerPerson) - paid;
>       if (due > 0.005) { // guard against floating-point dust, not a real threshold
>         owed.push({ userId: member.id, displayName: member.displayName, label: c.label, month: c.month, amountDue: due });
>       }
>     }
>   }
>   return owed.sort((a, b) => a.month.localeCompare(b.month)); // oldest first
> }
> ```
>
> **`lib/queries/expenses.ts`**:
> ```ts
> export async function getExpensesForMonth(groupId: string, year: number, month: number) {
>   const { start, end } = monthRangeUtc(year, month);
>   return prisma.expense.findMany({
>     where: { groupId, createdAt: { gte: start, lt: end } },
>     orderBy: { createdAt: "desc" },
>     include: { user: true },
>   });
> }
>
> export async function getLatestExpenses(groupId: string, limit = 5) {
>   return prisma.expense.findMany({
>     where: { groupId }, orderBy: { createdAt: "desc" }, take: limit, include: { user: true },
>   });
> }
> ```
>
> **`lib/queries/collections.ts`**:
> ```ts
> export async function getCollectionsForMonth(groupId: string, year: number, month: number) {
>   return prisma.collection.findMany({
>     where: { groupId, month: monthLabel(year, month) },
>     include: { contributions: { include: { user: true } } },
>   });
> }
>
> export async function getLatestPayments(groupId: string, limit = 5) {
>   return prisma.contribution.findMany({
>     where: { groupId }, orderBy: { paidAt: "desc" }, take: limit,
>     include: { user: true, collection: true },
>   });
> }
> ```
>
> Note: Collections are queried by the `month` label directly (not a
> `createdAt` range) — the month stepper only ever needs whole-month
> granularity, and `Collection.month` already stores exactly that.
