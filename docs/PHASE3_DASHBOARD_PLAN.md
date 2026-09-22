# Phase 3: Read-only Dashboard — Implementation Plan

## Context

Roomly is a Telegram-bot expense/collection tracker for 4 roommates (Next.js App
Router + TypeScript, grammY, local Postgres + Prisma). Phases 1–2 and the
collections/contributions system are done and working. Phase 3 (dashboard) has
not been started. This plan implements it, based on three reviewed UI mockups:
**Home**, **Expenses**, **Collections**.

`prisma/schema.prisma` is the source of truth for the data model. If anything
below conflicts with it, the schema wins — stop and flag the mismatch rather
than guessing.

## Goal

Ship three read-only routes — `/` (Home), `/expenses`, `/collections` — as
Server Components querying Prisma directly, styled with shadcn/ui, matching
the reviewed mockups. Includes month-based navigation and graceful
loading/error/empty states.

## Rules

- Query Prisma directly from Server Components (`export const dynamic =
  "force-dynamic"`). No REST layer for this phase.
- All money values are `Decimal` in the DB. Convert to `Number` only at the
  point of display/aggregation, and round to 2 decimals for display
  (`.toFixed(2)`). At this scale (4 users, low-thousands amounts) plain
  `Number` arithmetic is fine — no need for `Prisma.Decimal` chained math.
  Revisit only if amounts or user count grow by orders of magnitude.
- All "month" boundaries are **Gregorian (AD) calendar months, computed using
  Kathmandu local time (UTC+5:45)**. This is a deliberate decision, not an
  oversight — do **not** add a BS (Bikram Sambat) calendar library or BS month
  conversion anywhere in this phase.
- Date/range math must be pure functions, unit-tested, and separate from any
  Prisma or component code — same principle as the message parser.
- No auth on the dashboard (documented decision, small trusted group).
- No membership table exists yet (deliberately deferred). Where "who are the
  group's members" is needed, derive it as the distinct set of users who have
  ever posted an `Expense` or a `Contribution` in that group. This is a
  pragmatic proxy, not a new feature — do not build a real membership table
  for this.
- This is a **read-only** dashboard. No mutations from any page. Fixing a
  mistaken `Collection` is still done in Prisma Studio, per existing decision.
- Separate commits per concern (see numbered steps).

## Step 0: Inspect (read-only)

Before writing anything, report back on:

1. `prisma/schema.prisma` — confirm actual field names/types for `User`,
   `Group`, `Expense`, `Collection`, `Contribution` match what this plan
   assumes (see Context/Rules above and the queries below). Flag any
   difference instead of proceeding.
2. Does a Prisma singleton client already exist (e.g. `lib/prisma.ts`)? Reuse
   it — don't create a second one.
3. Is shadcn/ui already initialized (`components.json`)? Which components are
   already installed (`button`, `card`, `table`, `skeleton`, `badge`,
   `progress`, etc.)? Install only what's missing.
4. Does an `app/` layout / sidebar nav already exist? If not, it needs to be
   built (Home / Expenses / Collections — **not** Supplies, see Out of scope).
5. Confirm Node/Next.js versions and the App Router is in use (not Pages
   Router).

Stop and ask before proceeding if the real schema meaningfully differs from
what's assumed here.

## Step 1 — Date/range helpers (commit: `feat: pure date-range helpers for Kathmandu month boundaries`)

New file: `lib/date-range.ts`. Pure functions, no Prisma/Next imports.

```ts
const KTM_OFFSET_MIN = 5 * 60 + 45;

// Midnight of the given AD year/month/day, in Kathmandu local time, as a UTC Date.
export function ktmMidnightUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day) - KTM_OFFSET_MIN * 60_000);
}

// [start, end) UTC boundaries for one AD calendar month, Kathmandu-local.
export function monthRangeUtc(year: number, month: number) {
  const start = ktmMidnightUtc(year, month, 1);
  const endMonth = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
  const end = ktmMidnightUtc(endMonth.y, endMonth.m, 1);
  return { start, end };
}

export function nextMonth({ year, month }: { year: number; month: number }) {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export function prevMonth({ year, month }: { year: number; month: number }) {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

// Given any instant, what AD year/month is it in Kathmandu local time?
export function ktmYearMonth(instant: Date): { year: number; month: number } {
  const shifted = new Date(instant.getTime() + KTM_OFFSET_MIN * 60_000);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 };
}

// Is {year, month} the current AD month in Kathmandu, relative to `now`?
export function isCurrentMonth(year: number, month: number, now: Date): boolean {
  const current = ktmYearMonth(now);
  return current.year === year && current.month === month;
}

// "2026-09" style label, matching Collection.month's stored format.
export function monthLabel(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}
```

### Exact test fixtures (`lib/date-range.test.ts`)

```ts
describe("monthRangeUtc", () => {
  it("Sept 2026: start = Aug 31 18:15 UTC, end = Sep 30 18:15 UTC", () => {
    const { start, end } = monthRangeUtc(2026, 9);
    expect(start.toISOString()).toBe("2026-08-31T18:15:00.000Z");
    expect(end.toISOString()).toBe("2026-09-30T18:15:00.000Z");
  });

  it("December rolls into next year's January", () => {
    const { end } = monthRangeUtc(2026, 12);
    expect(end.toISOString()).toBe("2026-12-31T18:15:00.000Z"); // Jan 1 2027 00:00 KTM
  });
});

describe("boundary classification", () => {
  const { end } = monthRangeUtc(2026, 9);
  it("18:14:59.999Z on the boundary day is still September", () => {
    const t = new Date("2026-09-30T18:14:59.999Z");
    expect(t < end).toBe(true);
  });
  it("18:15:00.000Z on the boundary day is already October", () => {
    const t = new Date("2026-09-30T18:15:00.000Z");
    expect(t < end).toBe(false);
  });
});

describe("nextMonth / prevMonth wraparound", () => {
  it("December -> next -> January of next year", () => {
    expect(nextMonth({ year: 2026, month: 12 })).toEqual({ year: 2027, month: 1 });
  });
  it("January -> prev -> December of previous year", () => {
    expect(prevMonth({ year: 2026, month: 1 })).toEqual({ year: 2025, month: 12 });
  });
});

describe("ktmYearMonth / isCurrentMonth", () => {
  it("18:14 UTC on the 30th is still September in Kathmandu", () => {
    expect(ktmYearMonth(new Date("2026-09-30T18:14:00.000Z"))).toEqual({ year: 2026, month: 9 });
  });
  it("18:16 UTC on the 30th is already October in Kathmandu", () => {
    expect(ktmYearMonth(new Date("2026-09-30T18:16:00.000Z"))).toEqual({ year: 2026, month: 10 });
  });
  it("isCurrentMonth is false for a past month regardless of day-of-month", () => {
    const now = new Date("2026-10-15T06:00:00.000Z");
    expect(isCurrentMonth(2026, 9, now)).toBe(false);
    expect(isCurrentMonth(2026, 10, now)).toBe(true);
  });
});
```

## Step 2 — Query layer (commit: `feat: dashboard Prisma queries`)

New files under `lib/queries/`. No UI, no Next.js imports — plain async
functions taking `groupId` (and sometimes `year`/`month`), returning plain
data. Adjust field/relation names to match the real schema found in Step 0.

**`lib/queries/pot.ts`** — all-time, never month-scoped:
```ts
export async function getPotLeft(groupId: string) {
  const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
  const [contrib, expense] = await Promise.all([
    prisma.contribution.aggregate({ where: { groupId }, _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { groupId }, _sum: { amount: true } }),
  ]);
  const opening = Number(group.openingBalance);
  const paidIn = Number(contrib._sum.amount ?? 0);
  const spent = Number(expense._sum.amount ?? 0);
  return { opening, paidIn, spent, potLeft: opening + paidIn - spent };
}
```

**`lib/queries/members.ts`**:
```ts
export async function getGroupMembers(groupId: string) {
  const [fromExpenses, fromContributions] = await Promise.all([
    prisma.expense.findMany({ where: { groupId }, distinct: ["userId"], select: { user: true } }),
    prisma.contribution.findMany({ where: { groupId }, distinct: ["userId"], select: { user: true } }),
  ]);
  const byId = new Map();
  [...fromExpenses, ...fromContributions].forEach(r => byId.set(r.user.id, r.user));
  return [...byId.values()];
}
```

**`lib/queries/still-owed.ts`** — all-time, ignores whatever month is
selected elsewhere:
```ts
export async function getStillOwed(groupId: string) {
  const [members, collections] = await Promise.all([
    getGroupMembers(groupId),
    prisma.collection.findMany({ where: { groupId }, include: { contributions: true } }),
  ]);

  const owed: { userId: string; displayName: string; label: string; month: string; amountDue: number }[] = [];
  for (const c of collections) {
    for (const member of members) {
      const paid = c.contributions
        .filter(ct => ct.userId === member.id)
        .reduce((sum, ct) => sum + Number(ct.amount), 0);
      const due = Number(c.amountPerPerson) - paid;
      if (due > 0.005) { // guard against floating-point dust, not a real threshold
        owed.push({ userId: member.id, displayName: member.displayName, label: c.label, month: c.month, amountDue: due });
      }
    }
  }
  return owed.sort((a, b) => a.month.localeCompare(b.month)); // oldest first
}
```

**`lib/queries/expenses.ts`**:
```ts
export async function getExpensesForMonth(groupId: string, year: number, month: number) {
  const { start, end } = monthRangeUtc(year, month);
  return prisma.expense.findMany({
    where: { groupId, createdAt: { gte: start, lt: end } },
    orderBy: { createdAt: "desc" },
    include: { user: true },
  });
}

export async function getLatestExpenses(groupId: string, limit = 5) {
  return prisma.expense.findMany({
    where: { groupId }, orderBy: { createdAt: "desc" }, take: limit, include: { user: true },
  });
}
```

**`lib/queries/collections.ts`**:
```ts
export async function getCollectionsForMonth(groupId: string, year: number, month: number) {
  return prisma.collection.findMany({
    where: { groupId, month: monthLabel(year, month) },
    include: { contributions: { include: { user: true } } },
  });
}

export async function getLatestPayments(groupId: string, limit = 5) {
  return prisma.contribution.findMany({
    where: { groupId }, orderBy: { paidAt: "desc" }, take: limit,
    include: { user: true, collection: true },
  });
}
```

Note: Collections are queried by the `month` label directly (not a
`createdAt` range) — the month stepper only ever needs whole-month
granularity, and `Collection.month` already stores exactly that.

## Step 3 — Shared UI: EmptyState + loading/error (commit: `feat: empty state, loading and error boundaries`)

**`components/empty-state.tsx`**:
```tsx
export function EmptyState({
  icon: Icon, title, description, action, tone = "neutral",
}: {
  icon: LucideIcon; title: string; description: string;
  action?: { label: string; onClick?: () => void };
  tone?: "neutral" | "positive";
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
      <Icon className={`h-8 w-8 mb-2 ${tone === "positive" ? "text-green-600" : "text-muted-foreground"}`} />
      <h3 className="font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-sm">{description}</p>
      {action && <Button variant="outline" size="sm" className="mt-2" onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}
```

**`components/month-nav.tsx`** — shared prev/next stepper for
Expenses/Collections, reading/writing `?y=&m=` search params, `Next` disabled
via `isCurrentMonth`.

For every route (`app/page.tsx`, `app/expenses/page.tsx`,
`app/collections/page.tsx`), add sibling `loading.tsx` (shadcn `Skeleton`)
and `error.tsx` (`EmptyState` with an "Try again" action calling `reset()`).

## Step 4 — Expenses page (commit: `feat: expenses page`)

`app/expenses/page.tsx`: reads `y`/`m` search params (default to current
Kathmandu month via `ktmYearMonth(new Date())`), calls
`getExpensesForMonth`, renders `MonthNav` + a table + a "Month total" row
(sum of the fetched rows, displayed with `.toFixed(2)`).

Empty branch (`expenses.length === 0`):
> **No expenses for {Month Year}** — "They'll show up here as soon as
> someone posts one in the Telegram group, e.g. \"200 milk\"."

## Step 5 — Collections page (commit: `feat: collections page`)

`app/collections/page.tsx`: same `y`/`m` pattern, calls
`getCollectionsForMonth`. Per collection, render a card with a progress bar
(`amountPerPerson × members.length` vs sum of contributions) and each
member's status (Paid / Partial / Owes / Extra — derive from
paid-vs-`amountPerPerson` per member, using the same members list as
`getStillOwed`).

The "Outstanding from earlier months" banner uses `getStillOwed` filtered to
entries whose `month` differs from the currently selected month — render the
whole banner block conditionally; there is no "nothing outstanding" version
of it, it simply doesn't render.

Empty branch (`collections.length === 0`):
> **No collections created for {Month Year}** — "Run \"/collect grocery
> 1500\" in the Telegram group to start one."

## Step 6 — Home page (commit: `feat: home page`)

`app/page.tsx`, no month stepper (all cards here are all-time or
"most recent," by design — see Known limitations if this is ever revisited).

- **Pot left**: `getPotLeft` — never has an empty state, always renders a
  number (even Day 0, with just the opening balance).
- **Still owed**: `getStillOwed`, with a two-way branch:
  - zero `Collection` rows ever → **"No collections yet"** /
    "Run \"/collect grocery 1500\" in Telegram to start tracking shared
    costs."
  - collections exist but nothing currently owed → **"All settled"**
    (green check, `tone="positive"`) / "No unpaid shares right now."
  - otherwise → render the list.
- **Latest expenses** / **Latest payments**: `getLatestExpenses` /
  `getLatestPayments`, each with their own simple empty branch
  ("No expenses yet" / "No payments yet").

## Out of scope (for this plan)

- **Supplies page/nav item.** It appears in the mockups' sidebar but its
  schema/feature (gas & rice lasting-days tracking) isn't confirmed in the
  current context doc. Do not add a "Supplies" link or route in this pass —
  ship the sidebar with Home / Expenses / Collections only.
- **Custom date-range picker** (e.g. Sept 3 → Oct 17). Discussed but not
  confirmed as a real recurring need — only the month stepper ships now.
- **BS (Bikram Sambat) calendar support**, anywhere. Explicit decision: AD
  months only, Kathmandu-timezone-aware.
- **Dashboard auth.** Documented existing decision to defer.
- Any dashboard-side mutation (editing an expense/collection from the UI).

## Known limitations

- "Still owed" derives group membership from historical activity (anyone
  who's ever posted an expense or a contribution), since no membership table
  exists yet. A person who has genuinely never sent a single message won't
  appear as a member, even if they're meant to be part of the household.
- `isCurrentMonth` (used to disable the `Next >` button) compares against the
  server's real clock at request time — fine at this scale; the pure
  function itself takes `now` as a parameter so it stays unit-testable
  without depending on the real clock.
- Empty-state copy is generic and doesn't distinguish "this month predates
  the bot" from any other zero-row cause — decided against building that
  detection; the message is honest either way.
- No caching/memoization — every page load re-runs all queries fresh, per
  the project's "derived, not typed" principle. Fine at 4-user scale.

## Definition of done

- [ ] `lib/date-range.ts` exists with all fixtures above passing.
- [ ] `/`, `/expenses`, `/collections` render against real local Postgres
      data, matching the reviewed mockups.
- [ ] Each route has a working `loading.tsx` (skeleton) and `error.tsx`
      (retry button).
- [ ] Every list-rendering section (Expenses table, Collections cards,
      Still owed, Latest expenses, Latest payments) has a correct, distinct
      empty-state message per Steps 4–6.
- [ ] `Next >` is disabled on the current Kathmandu month on both Expenses
      and Collections.
- [ ] No Supplies route/nav link, no date-range picker, no BS calendar code,
      no auth — confirmed absent.
- [ ] Six separate commits, one per step above.
