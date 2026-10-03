# Real Data Wiring (Phase 3b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, recommended) or superpowers:subagent-driven-development to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every dashboard page shows the room's real Postgres data, only to people who know the room password. The bot accepts genuine Telegram updates from the room chat only, and an offline phone never shows old balances.

**Architecture:** `prismaSource(group)` implements the existing `DashboardSource` interface with one Prisma query per method. `dashboardSource()` returns it whenever no dev `?preview=` is given: `roomSource()` checks the session, finds the group by `ROOM_CHAT_ID`, and returns the Prisma source (or an empty room). A signed cookie, keyed on `SESSION_SECRET` + `ROOM_PASSWORD`, gates pages in `src/proxy.ts` and again at the data seam.

**Tech Stack:** Next.js 16.3.5 (App Router, `proxy.ts`), React 19.2, Prisma 7.10 + `@prisma/adapter-pg`, Postgres, grammY 1.46, Vitest 4.1, Node 24 (runs `.mts` directly).

**Spec:** the Context, Decisions and Design notes sections of this file. Task 0 copies the file to `docs/PHASE3B_REAL_DATA_PLAN.md`.

## Context

Roomly is a Telegram bot + Next.js dashboard for four roommates' shared money. The bot already writes real rows to
Postgres. The local DB today has 1 group ("Room mates"), 2 users, 18 expenses, 3 collections, 4 payments and 2 swaps.
The dashboard still renders fixtures through one seam, `dashboardSource()` in `src/lib/dashboard/source.ts`. That seam
was built for this swap ("Phase 3b" in `docs/PHASE3_DASHBOARD_PLAN.md`). Other gaps:

- Supplies reads pre-formatted mocks (`src/lib/mock-data.ts`), not `Swap` rows.
- `/login` is a mock.
- The webhook accepts any POST, from any chat.
- The uncommitted service worker (`public/sw.js`) caches page HTML, so offline it would show old money data.

## Decisions (from the grill; do not reopen)

1. Scope: Home, Expenses, Collections and Supplies on the DB, a password gate, and the webhook secret. **No deploy.**
2. Room = `ROOM_CHAT_ID` env (the Telegram chat id), matched on `Group.telegramChatId`. No group row yet = empty dashboard.
3. The bot ignores every chat except `ROOM_CHAT_ID`, private chats included.
4. `?preview=<scenario>` keeps the fixtures, in dev only. No preview = DB.
5. Roommates = anyone with an expense, a payment or a `/new` in the room. `/new` is added to today's rule.
6. Offline: the service worker caches `/_next/static` only. A failed page load shows `public/offline.html`. No page HTML is cached.
7. Login: one room password (`ROOM_PASSWORD`) and a 90-day signed httpOnly cookie. A new password logs everyone out.
   After login, return to the page that was asked for. No logout button.
8. `npm run webhook:set -- <https url>` registers the webhook with the secret.
9. Extras: auto-refresh on focus, and the Collections Previous arrow stops at the first month with a collection. No Expenses calendar floor.
10. DB tests run against a separate `_test` database through `npm run test:db`. `npm test` stays pure.
11. The opening balance really is 0, so there is nothing to set.
12. The user commits the in-progress PWA/Supplies work first. This work lands on `feat/dashboard-ui`, one commit per task.
13. Approach A: one Prisma query per `DashboardSource` method (not load-all-then-filter).

## Design notes (my calls; say if you disagree)

- `SESSION_SECRET` (32+ characters) joins `ROOM_PASSWORD` (12+ characters, enforced) in the cookie key, so a stolen
  cookie cannot be brute-forced offline to find the password.
- A missing `ROOM_CHAT_ID` shows the error page. A missing `TELEGRAM_WEBHOOK_SECRET` makes the webhook answer 500 (fail closed).
- Supplies: items sorted A–Z, the swap day counts as day 1, icons are a flame for gas, a bag for rice, and a box for anything else.
- Fixtures: `/new` posters now count as roommates, so the `day-one` scenario can have no swaps. The "first one tracked"
  preview moves to a third default item, `water` (day 1).

## Global Constraints

- Read the Next 16 docs named in each task (under `node_modules/next/dist/docs/01-app/`) before writing that code (AGENTS.md).
- Comments per CLAUDE.md: few, one short line, WHY only. Keep existing comments unless they became wrong.
- Money stays `Prisma.Decimal` until `formatMoney()`. Never `Number()` on money.
- Only plain strings and numbers cross into Client Components. No Decimal, Date or BigInt.
- Row types stay `Pick<>`s of generated models (`src/lib/dashboard/rows.ts`). Prisma `select`s return exactly those shapes.
- Lib files keep relative imports (existing rule), even though Vitest gains an `@` alias.
- No new npm dependencies.
- Never write values into `.env` or `.env.local` without the user's OK. The user chooses `ROOM_PASSWORD`.
- `?preview=` stays ignored when `NODE_ENV === "production"`.
- Before each commit: `npm test` passes; from Task 1 on, `npm run test:db` passes too.
- Commit with the `commit` skill. End messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Another chat's rows reaching the dashboard.** Expect only `ROOM_CHAT_ID`'s group, ever. Test: Task 4 "never reads another group's rows".
2. **A test run wiping the dev DB.** Expect a hard refusal unless the database name ends in `_test`. Tests: Task 1 guard
   table + `current_database()` check before `TRUNCATE`.
3. **BigInt or extra columns leaking into rows** (RSC serialization crash). Expect exactly the `rows.ts` fields. Test:
   Task 4 "returns only the fields the dashboard uses".
4. **Open redirect through `?next=`** (`//evil`, `/\evil`, tab tricks). Expect `/`. Test: Task 5 `safeNextPath` table.
5. **Kathmandu midnight (18:15Z) edges** for expense months and supply day counts. Tests: Task 4 boundary test, Task 2
   "counts the swap day as day 1 in Kathmandu time".

## File map

| File | Responsibility | Task |
|---|---|---|
| `vitest.config.ts` (new) | Unit tests: `@` alias, skip `*.db.test.ts` | 1 |
| `vitest.db.config.ts`, `prisma.test.config.ts` (new) | DB tests: guarded test DB URL, serial files, `migrate deploy` | 1 |
| `src/test/test-database.ts` (+ test) | `readEnvFiles()`, `testDatabaseUrl()` guard | 1 |
| `src/test/db.ts`, `src/test/db-global-setup.ts`, `src/test/db.db.test.ts` | Reset + seed helpers, harness smoke test | 1 |
| `src/lib/dashboard/views.ts` (+ test) | `supplyViews()` | 2 |
| `src/components/roomly/supply-icon.tsx` (new) | Icon per supply item | 2 |
| `src/lib/months.ts` (+ test), `month-switcher.tsx` | Month floor | 3 |
| `src/lib/dashboard/source.ts` (+ test) | Interface, `memorySource`, `resolvePreview`, DB switch | 2, 3, 4 |
| `src/lib/dashboard/prisma-source.ts` (+ db test) | Prisma queries | 4 |
| `src/lib/dashboard/room.ts` (+ db test) | `ROOM_CHAT_ID` group lookup, session check | 4, 5 |
| `src/lib/auth/token.ts` (+ test) | Pure cookie signing, password check, `safeNextPath` | 5 |
| `src/lib/auth/session.ts` | Cookie read/write with `next/headers` | 5 |
| `src/proxy.ts` (+ test) | Redirect to `/login` without a valid session | 5 |
| `src/app/login/{page,login-form,actions}.tsx?` | Real login | 5 |
| `src/lib/room-chat.ts` (+ test), webhook `route.ts` | Room-only bot, secret check | 6 |
| `scripts/set-webhook.mts` (new) | `setWebhook` with the secret | 6 |
| `public/sw.js`, `public/offline.html` (new) | No money cache, offline page | 7 |
| `src/components/roomly/auto-refresh.tsx` (new) | `router.refresh()` on focus | 8 |
| `.env.example` (new), `.gitignore`, `package.json` | Env docs, scripts | 1, 4, 5, 6 |

---

### Task 0: Save the plan

- [ ] **Step 1:** Run `git status --short`. Expected: empty (the user committed their work). If not empty, stop and ask.
- [ ] **Step 2:** Copy this file to `docs/PHASE3B_REAL_DATA_PLAN.md`.
- [ ] **Step 3:** Commit `docs: add real data wiring plan`.

---

### Task 1: DB test harness

**Files:**
- Create: `src/test/test-database.ts`, `src/test/test-database.test.ts`, `vitest.config.ts`, `vitest.db.config.ts`,
  `prisma.test.config.ts`, `src/test/db-global-setup.ts`, `src/test/db.ts`, `src/test/db.db.test.ts`, `.env.example`
- Modify: `package.json` (scripts), `.gitignore`

**Interfaces:**
- Produces: `readEnvFiles(): NodeJS.Dict<string>`, `testDatabaseUrl(env: NodeJS.Dict<string>): string`,
  `resetDatabase(): Promise<void>`, `addGroup(telegramChatId, openingBalance = "0")`,
  `addUser(displayName: string | null, username: string | null = null)`,
  `addExpense(groupId, userId, amount, createdAt, { description?, telegramMessageId?: bigint, itemIndex? })`,
  `addCollection(groupId, label, month, amountPerPerson, createdAt = "<month>-01T03:00:00.000Z")`,
  `addPayment(groupId, collectionId, userId, amount, paidAt)`, `addSwap(groupId, userId, item, swappedAt)`.
  Each `add*` returns the created Prisma row. Dates are ISO strings, amounts are decimal strings.

- [ ] **Step 1: Write the failing guard test** `src/test/test-database.test.ts`

```ts
import { describe, expect, it } from "vitest";

import { testDatabaseUrl } from "./test-database";

const dev = "postgresql://me:pw@localhost:5432/roomly_exp_tracker?schema=public";
const test = "postgresql://me:pw@localhost:5432/roomly_exp_tracker_test?schema=public";

describe("testDatabaseUrl", () => {
  it("accepts a separate _test database", () => {
    expect(testDatabaseUrl({ DATABASE_URL: dev, TEST_DATABASE_URL: test })).toBe(test);
  });

  it("needs TEST_DATABASE_URL", () => {
    expect(() => testDatabaseUrl({ DATABASE_URL: dev })).toThrow("Set TEST_DATABASE_URL");
  });

  it("refuses a database not named _test", () => {
    expect(() => testDatabaseUrl({ DATABASE_URL: dev, TEST_DATABASE_URL: dev })).toThrow('not "roomly_exp_tracker"');
  });

  it("refuses the app's own database even when it ends in _test", () => {
    expect(() => testDatabaseUrl({ DATABASE_URL: test, TEST_DATABASE_URL: test })).toThrow("separate database");
  });
});
```

- [ ] **Step 2:** Run `npx vitest run src/test/test-database.test.ts`. Expected: FAIL, cannot resolve `./test-database`.

- [ ] **Step 3: Implement** `src/test/test-database.ts`

```ts
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

function envFile(name: string): NodeJS.Dict<string> {
  try {
    return parseEnv(readFileSync(name, "utf8"));
  } catch {
    return {};
  }
}

// Same order as Next: shell env beats .env.local, which beats .env
export function readEnvFiles(): NodeJS.Dict<string> {
  return { ...envFile(".env"), ...envFile(".env.local"), ...process.env };
}

// Each DB test run wipes this database, so it must be a copy
export function testDatabaseUrl(env: NodeJS.Dict<string>): string {
  const url = env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to run the DB tests");
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_test") || url === env.DATABASE_URL) {
    throw new Error(`TEST_DATABASE_URL must be a separate database ending in _test, not "${name}"`);
  }
  return url;
}
```

- [ ] **Step 4:** Run `npx vitest run src/test/test-database.test.ts`. Expected: 4 passed.

- [ ] **Step 5: Unit config** `vitest.config.ts`, then run `npm test`. Expected: every existing suite passes.

```ts
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // These wipe a database, so only npm run test:db runs them
    exclude: [...configDefaults.exclude, "**/*.db.test.ts"],
  },
});
```

- [ ] **Step 6: DB config and setup**

`prisma.test.config.ts` (never reads `DATABASE_URL`, so a migration run cannot reach the dev DB even if dotenv overrides):

```ts
import { defineConfig } from "prisma/config";
import { readEnvFiles, testDatabaseUrl } from "./src/test/test-database";

// Only for migrating the test database; never reads DATABASE_URL
export default defineConfig({
  schema: "src/prisma/schema.prisma",
  migrations: { path: "src/prisma/migrations" },
  datasource: { url: testDatabaseUrl(readEnvFiles()) },
});
```

`vitest.db.config.ts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { readEnvFiles, testDatabaseUrl } from "./src/test/test-database";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.db.test.ts"],
    globalSetup: ["src/test/db-global-setup.ts"],
    // All files share one database, so they must take turns
    fileParallelism: false,
    env: { DATABASE_URL: testDatabaseUrl(readEnvFiles()) },
  },
});
```

`src/test/db-global-setup.ts`. It uses `migrate deploy`, not `migrate reset`: Prisma 7.10 blocks `migrate reset` when
it sees `CLAUDECODE` (its AI-agent guard). `deploy` never drops data, and each test truncates the tables instead.

```ts
import { execSync } from "node:child_process";

// Deploy, not reset: Prisma blocks resets run by AI agents
export default function setup() {
  execSync("npx prisma migrate deploy --config prisma.test.config.ts", { stdio: "inherit" });
}
```

`src/test/db.ts`:

```ts
import { prisma } from "../lib/prisma";

let sequence = 0;
const nextId = () => ++sequence;

export async function resetDatabase(): Promise<void> {
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  // Last guard before wiping: only ever a _test database
  if (!name.endsWith("_test")) throw new Error(`Refusing to wipe "${name}"`);
  await prisma.$executeRaw`TRUNCATE "Contribution", "Expense", "Swap", "Collection", "User", "Group" CASCADE`;
}

export function addGroup(telegramChatId: string, openingBalance = "0") {
  return prisma.group.create({ data: { telegramChatId, openingBalance } });
}

export function addUser(displayName: string | null, username: string | null = null) {
  return prisma.user.create({ data: { telegramUserId: `user-${nextId()}`, displayName, username } });
}

type ExpenseOptions = { description?: string; telegramMessageId?: bigint; itemIndex?: number };

export function addExpense(
  groupId: string,
  userId: string,
  amount: string,
  createdAt: string,
  options: ExpenseOptions = {},
) {
  return prisma.expense.create({
    data: {
      groupId,
      userId,
      amount,
      description: options.description ?? "milk",
      telegramMessageId: options.telegramMessageId ?? BigInt(nextId()),
      itemIndex: options.itemIndex ?? 0,
      createdAt: new Date(createdAt),
    },
  });
}

export function addCollection(
  groupId: string,
  label: string,
  month: string,
  amountPerPerson: string,
  createdAt = `${month}-01T03:00:00.000Z`,
) {
  return prisma.collection.create({
    data: { groupId, label, month, amountPerPerson, createdAt: new Date(createdAt) },
  });
}

export function addPayment(groupId: string, collectionId: string, userId: string, amount: string, paidAt: string) {
  return prisma.contribution.create({
    data: { groupId, collectionId, userId, amount, paidAt: new Date(paidAt) },
  });
}

export function addSwap(groupId: string, userId: string, item: string, swappedAt: string) {
  return prisma.swap.create({ data: { groupId, userId, item, swappedAt: new Date(swappedAt) } });
}
```

`package.json` scripts: add `"test:db": "vitest run --config vitest.db.config.ts"`.

- [ ] **Step 7: Env docs.** Create `.env.example`, and add `!.env.example` on the line after `.env*` in `.gitignore`.

```bash
# Postgres used by the app and the bot
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/roomly_exp_tracker?schema=public"
# npm run test:db wipes this one; its name must end in _test
TEST_DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/roomly_exp_tracker_test?schema=public"
# Token from BotFather
BOT_TOKEN=""
```

- [ ] **Step 8: User step.** Ask the user to add `TEST_DATABASE_URL` to `.env`. It is their `DATABASE_URL` with the
  database name `roomly_exp_tracker_test`. Offer to add it for them.

- [ ] **Step 9: Create the test DB.** Run `npx prisma migrate deploy --config prisma.test.config.ts`.
  Expected: the 5 migrations are applied to `roomly_exp_tracker_test`. If Prisma reports that the database does not exist
  (P1003), create it once, then rerun:
  `node -e "const {Client}=require('pg');const u=new URL(process.env.U);u.search='';const c=new Client({connectionString:u.toString()});c.connect().then(()=>c.query('CREATE DATABASE roomly_exp_tracker_test')).then(()=>c.end())"`
  with `U` set to `DATABASE_URL`.
  If Prisma cannot load the `./src/test/test-database` import from its config, inline those two functions in
  `prisma.test.config.ts`.

- [ ] **Step 10: Harness smoke test** `src/test/db.db.test.ts`

```ts
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../lib/prisma";
import { addGroup, resetDatabase } from "./db";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("test database", () => {
  it("is the _test copy, never the dev database", async () => {
    const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    expect(name).toMatch(/_test$/);
  });

  it("starts every test with empty tables", async () => {
    await addGroup("-100111");
    await resetDatabase();
    expect(await prisma.group.count()).toBe(0);
  });
});
```

- [ ] **Step 11:** Run `npm run test:db`. Expected: 2 passed. Then recount the **dev** DB rows (same `pg` query as exploration).
  Expected: still 1 group, 2 users, 18 expenses, 3 collections, 4 contributions, 2 swaps.
- [ ] **Step 12:** Run `npm test` and `npm run lint`, then commit `test: add database test harness`.

---

### Task 2: Supplies from swap rows (fixtures first)

**Files:**
- Create: `src/components/roomly/supply-icon.tsx`
- Modify: `src/lib/dashboard/rows.ts`, `src/lib/dashboard/views.ts`, `src/lib/dashboard/views.test.ts`,
  `src/lib/dashboard/fixtures.ts`, `src/lib/dashboard/source.ts`, `src/lib/dashboard/source.test.ts`,
  `src/app/(dashboard)/(home)/page.tsx`, `src/app/(dashboard)/supplies/page.tsx`, `src/lib/mock-data.ts`

**Interfaces:**
- Produces: `type SwapRow = Pick<Swap, "id" | "item" | "swappedAt">`.
- Produces: `DashboardSource.swaps(): Promise<SwapRow[]>`, oldest first. It replaces `supplies()`.
- Produces: `type SupplyRunView = { id: string; range: string; days: string }` and
  `type SupplyView = { id: string; item: string; name: string; since: string; day: number; history: SupplyRunView[] }`.
- Produces: `supplyViews(swaps: SwapRow[], now: Date): SupplyView[]` and
  `SupplyIcon({ item, className }: { item: string; className?: string })`.
- Produces: `Dataset.swaps: (SwapRow & { user: UserRow })[]`. It replaces `supplies`.
- Consumes: `lastedDays`, `daysBetween`, `formatDayMonth` (`src/lib/swaps.ts`), `kathmanduDay` (`src/lib/collections.ts`) and `capitalize` (`src/lib/messages.ts`).

- [ ] **Step 1: Failing tests.** Append to `src/lib/dashboard/views.test.ts`, add `SwapRow` to the `./rows` type import
  and `supplyViews` to the `./views` import:

```ts
describe("supplyViews", () => {
  const swap = (id: string, item: string, swappedAt: string): SwapRow => ({ id, item, swappedAt: new Date(swappedAt) });

  it("shows the current run and finished runs, newest first", () => {
    const views = supplyViews(
      [
        swap("s1", "gas", "2026-07-15T03:00:00.000Z"),
        swap("s2", "gas", "2026-08-22T03:00:00.000Z"),
        swap("s3", "gas", "2026-09-13T03:00:00.000Z"),
      ],
      now,
    );
    expect(views).toEqual([
      {
        id: "s3",
        item: "gas",
        name: "Gas",
        since: "13 Sep",
        day: 12,
        history: [
          { id: "s2", range: "22 Aug → 13 Sep", days: "22 days" },
          { id: "s1", range: "15 Jul → 22 Aug", days: "38 days" },
        ],
      },
    ]);
  });

  it("counts the swap day as day 1 in Kathmandu time", () => {
    // 18:20Z on 23 Sep is already 24 Sep in Kathmandu
    expect(supplyViews([swap("s1", "rice", "2026-09-23T18:20:00.000Z")], now)[0]).toMatchObject({
      since: "24 Sep",
      day: 1,
      history: [],
    });
  });

  it("sorts items A-Z and keeps each item's runs apart", () => {
    const views = supplyViews(
      [
        swap("r1", "rice", "2026-09-01T03:00:00.000Z"),
        swap("g1", "gas", "2026-09-02T03:00:00.000Z"),
        swap("r2", "rice", "2026-09-03T03:00:00.000Z"),
      ],
      now,
    );
    expect(views.map((view) => [view.name, view.history.map((run) => run.days)])).toEqual([
      ["Gas", []],
      ["Rice", ["2 days"]],
    ]);
  });

  it("says 1 day, not 1 days", () => {
    const [view] = supplyViews(
      [swap("g1", "gas", "2026-09-20T03:00:00.000Z"), swap("g2", "gas", "2026-09-21T03:00:00.000Z")],
      now,
    );
    expect(view.history[0].days).toBe("1 day");
  });

  it("is empty with no swaps", () => {
    expect(supplyViews([], now)).toEqual([]);
  });
});
```

- [ ] **Step 2:** Run `npx vitest run src/lib/dashboard/views.test.ts`. Expected: FAIL, `supplyViews` is not exported.

- [ ] **Step 3: Implement.** In `rows.ts`, add `Swap` to the type import and export
  `export type SwapRow = Pick<Swap, "id" | "item" | "swappedAt">;`. In `views.ts`, import `daysBetween` and `lastedDays`
  from `"../swaps"` (next to `formatDayMonth`) and `SwapRow` from `"./rows"`, then add:

```ts
export type SupplyRunView = { id: string; range: string; days: string };
export type SupplyView = { id: string; item: string; name: string; since: string; day: number; history: SupplyRunView[] };

function dayCount(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

// Rows arrive oldest first; each /new ends the item's previous run
export function supplyViews(swaps: SwapRow[], now: Date): SupplyView[] {
  const byItem = new Map<string, SwapRow[]>();
  for (const swap of swaps) byItem.set(swap.item, [...(byItem.get(swap.item) ?? []), swap]);

  return [...byItem.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([item, runs]) => {
      const days = runs.map((swap) => kathmanduDay(swap.swappedAt));
      const start = days.at(-1)!;
      return {
        id: runs.at(-1)!.id,
        item,
        name: capitalize(item),
        since: formatDayMonth(start),
        // The swap day itself is day 1
        day: daysBetween(start, kathmanduDay(now)) + 1,
        history: lastedDays(runs.map((swap) => swap.swappedAt))
          .map((length, index) => ({
            id: runs[index].id,
            range: `${formatDayMonth(days[index])} → ${formatDayMonth(days[index + 1])}`,
            days: dayCount(length),
          }))
          .reverse(),
      };
    });
}
```

- [ ] **Step 4:** Run `npx vitest run src/lib/dashboard/views.test.ts`. Expected: PASS.

- [ ] **Step 5: Update the source tests** (they fail until Step 6). In `src/lib/dashboard/source.test.ts`, import
  `supplyViews` from `"./views"`, then:
  - Replace `"tracks gas and rice, each with finished runs"` with:

```ts
  it("tracks gas, rice and water from swap rows", async () => {
    const { source } = await load("default");
    const supplies = supplyViews(await source.swaps(), now);
    expect(supplies.map((supply) => [supply.name, supply.since, supply.day, supply.history.map((run) => run.days)])).toEqual([
      ["Gas", "13 Sep", 12, ["38 days", "42 days", "38 days"]],
      ["Rice", "8 Sep", 17, ["29 days", "32 days"]],
      ["Water", "24 Sep", 1, []],
    ]);
  });
```

  - In `"empty: only the opening balance"`, change `source.supplies()` to `source.swaps()`.
  - Delete `"day-one: gas just started, no finished run yet"`. Add `expect(await source.swaps()).toEqual([]);` to
    `"day-one: collections but no known roommates"`.

- [ ] **Step 6: Fixtures and memory source.**

`fixtures.ts`:
- Drop the `../mock-data` import.
- Add `SwapRow` to the `./rows` type import.
- In `Dataset`, replace `supplies: Supply[]` with `swaps: (SwapRow & { user: UserRow })[];`.
- Add:

```ts
type SwapSeed = [id: string, user: UserRow, item: string, at: At];

// Gas and rice have finished runs; water only just started
const SWAPS: SwapSeed[] = [
  ["s1", ram, "gas", [129, 1]],
  ["s2", sita, "gas", [91, 1]],
  ["s3", jay, "gas", [49, 1]],
  ["s4", mina, "gas", [11, 1]],
  ["s5", jay, "rice", [77, 1]],
  ["s6", ram, "rice", [45, 1]],
  ["s7", sita, "rice", [16, 1]],
  ["s8", mina, "water", [0, 1]],
];
```

  Inside `buildDataset`, add `const swap = ([id, user, item, at]: SwapSeed) => ({ id, user, item, swappedAt: ago(at) });`.
  In `base`, set `swaps: SWAPS.map(swap)` in place of `supplies`. In `empty` and `day-one`, set `swaps: []` in place of their `supplies`.

`source.ts`:
- Drop the `../mock-data` import.
- Add `SwapRow` to the `./rows` import.
- In `DashboardSource`, replace the `supplies()` line and its comment with:

```ts
  // Oldest first, so each item's runs come in order
  swaps(): Promise<SwapRow[]>;
```

  In `mockSource`, replace `supplies()` and extend `members()`:

```ts
    async members() {
      return deriveMembers([
        ...data.expenses.map((expense) => expense.user),
        ...payments.map((payment) => payment.user),
        ...data.swaps.map((swap) => swap.user),
      ]);
    },
    // …
    async swaps() {
      return [...data.swaps].sort((a, b) => a.swappedAt.getTime() - b.swappedAt.getTime());
    },
```

- [ ] **Step 7:** Run `npm test`. Expected: all pass. Default members stay Jay, Mina, Ram, Sita.

- [ ] **Step 8: Pages.** Create `src/components/roomly/supply-icon.tsx`:

```tsx
import { IconFlame, IconPackage, IconShoppingBag } from "@tabler/icons-react";

// Items are free text from /new, so unknown ones get a box
export function SupplyIcon({ item, className }: { item: string; className?: string }) {
  if (item === "gas") return <IconFlame className={className} />;
  if (item === "rice") return <IconShoppingBag className={className} />;
  return <IconPackage className={className} />;
}
```

`src/app/(dashboard)/supplies/page.tsx`:
- Remove the `mock-data` import. Import `supplyViews, type SupplyView` from `@/lib/dashboard/views` and `SupplyIcon`.
- Change the page body to:

```tsx
  const { preview } = await searchParams;
  const now = new Date();
  const source = await dashboardSource(preview, now);
  const supplies = supplyViews(await source.swaps(), now);
```

  In `SupplyCard({ supply }: { supply: SupplyView })`:
- Delete `const Icon = supply.icon;`.
- The title icon becomes `<SupplyIcon item={supply.item} className="size-5 text-primary" />`.
- The hint becomes `<BotCommand>/new {supply.item}</BotCommand>`.

`src/app/(dashboard)/(home)/page.tsx`:
- Remove the `mock-data` import. Add `supplyViews, type SupplyView` to the views import, and import `SupplyIcon`.
- In `Promise.all`, `source.supplies()` becomes `source.swaps()` (variable `swaps`). Render `<SuppliesStrip supplies={supplyViews(swaps, now)} … />`.
- `SuppliesStrip` takes `supplies: SupplyView[]` and maps `({ id, item, name, day, history: [last] })` with
  `<ItemMedia variant="icon"><SupplyIcon item={item} /></ItemMedia>`.

`src/lib/mock-data.ts`: delete everything except the top comment and `loginError` (Task 5 deletes the file).

- [ ] **Step 9:** Run `npm test`, `npm run lint` and `npx tsc --noEmit`. Expected: clean. In `npm run dev`, `/supplies` and
  the Home strip show Gas and Rice with history, and Water shows "First one tracked".
- [ ] **Step 10:** Commit `feat: build supplies from swap rows`.

---

### Task 3: Collections month floor

**Files:** Modify `src/lib/months.ts`, `src/lib/months.test.ts`, `src/lib/dashboard/source.ts`,
`src/lib/dashboard/source.test.ts`, `src/components/roomly/month-switcher.tsx`, `src/app/(dashboard)/collections/page.tsx`

**Interfaces:**
- Produces: `monthNav(month: string, now: Date, floor: string | null): { previous: string | null; next: string | null }`.
- Produces: `DashboardSource.firstCollectionMonth(): Promise<string | null>`.
- Produces: `MonthSwitcher({ month, now, floor, preview })`.

- [ ] **Step 1: Failing tests.** Replace the `describe("monthNav", …)` block in `src/lib/months.test.ts`:

```ts
describe("monthNav", () => {
  const now = new Date("2026-09-26T06:00:00.000Z");

  it("has no next month on the current month", () => {
    expect(monthNav("2026-09", now, "2025-01")).toEqual({ previous: "2026-08", next: null });
  });

  it("steps both ways from a past month", () => {
    expect(monthNav("2026-08", now, "2025-01")).toEqual({ previous: "2026-07", next: "2026-09" });
  });

  it("crosses the year boundary", () => {
    expect(monthNav("2026-01", now, "2025-01")).toEqual({ previous: "2025-12", next: "2026-02" });
  });

  it("stops at the first month with a collection", () => {
    expect(monthNav("2026-06", now, "2026-06")).toEqual({ previous: null, next: "2026-07" });
  });

  it("has no earlier month before the first collection", () => {
    expect(monthNav("2026-03", now, "2026-06")).toEqual({ previous: null, next: "2026-04" });
  });

  it("goes nowhere back without any collection", () => {
    expect(monthNav("2026-09", now, null)).toEqual({ previous: null, next: null });
  });
});
```

In `source.test.ts`, add `expect(await source.firstCollectionMonth()).toBe("2026-08");` to `"splits rows by Kathmandu month"`
and `expect(await source.firstCollectionMonth()).toBeNull();` to `"empty: only the opening balance"`.

- [ ] **Step 2:** Run `npm test`. Expected: FAIL on the `monthNav` and `firstCollectionMonth` tests.

- [ ] **Step 3: Implement.** In `months.ts`:

```ts
// Nothing exists before the first collection, so previous stops there
export function monthNav(
  month: string,
  now: Date,
  floor: string | null,
): { previous: string | null; next: string | null } {
  return {
    previous: floor !== null && month > floor ? shiftMonth(month, -1) : null,
    next: isCurrentMonth(month, now) ? null : shiftMonth(month, 1),
  };
}
```

In `source.ts`, add `firstCollectionMonth(): Promise<string | null>;` after `collectionsForMonth` in the interface. In `mockSource`, add:

```ts
    async firstCollectionMonth() {
      return data.collections.map((collection) => collection.month).sort()[0] ?? null;
    },
```

- [ ] **Step 4:** Run `npm test`. Expected: PASS.

- [ ] **Step 5: UI.** Run `grep -rn "monthNav\|MonthSwitcher" src`. Expected: only `months.ts`, its test, `month-switcher.tsx`
  and the Collections page. Replace the body of `month-switcher.tsx` below `monthHref` (keep `monthHref`; add
  `import type { ReactNode } from "react";`):

```tsx
export function MonthSwitcher({
  month,
  now,
  floor,
  preview,
}: {
  month: string;
  now: Date;
  floor: string | null;
  preview?: string | string[];
}) {
  const { previous, next } = monthNav(month, now, floor);

  return (
    <ButtonGroup aria-label="Month">
      <StepButton href={previous && monthHref(previous, preview)} label="Previous month">
        <IconChevronLeft />
      </StepButton>
      <ButtonGroupText aria-live="polite" className="justify-center md:min-w-36">
        {monthName(month)}
      </ButtonGroupText>
      <StepButton href={next && monthHref(next, preview)} label="Next month">
        <IconChevronRight />
      </StepButton>
    </ButtonGroup>
  );
}

// No future months, and none before the first collection
function StepButton({ href, label, children }: { href: string | null; label: string; children: ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="icon-lg" className="size-11" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button
      variant="outline"
      size="icon-lg"
      className="size-11"
      nativeButton={false}
      render={<Link href={href} aria-label={label} />}
    >
      {children}
    </Button>
  );
}
```

Collections page: add `source.firstCollectionMonth()` as the fifth `Promise.all` entry (named `firstMonth`) and pass
`floor={firstMonth}` to `MonthSwitcher`.

- [ ] **Step 6:** Run `npm test`, `npm run lint` and `npx tsc --noEmit`. In `npm run dev`, `/collections?month=<previous month>`
  has Previous disabled (fixture floor = previous month). `/collections?preview=empty` has both arrows disabled.
- [ ] **Step 7:** Commit `feat: stop collections month at first collection`.

---

### Task 4: Read the dashboard from the database

Read first: `node_modules/next/dist/docs/01-app/02-guides/data-security.md`.

**Files:**
- Create: `src/lib/dashboard/prisma-source.ts`, `src/lib/dashboard/prisma-source.db.test.ts`, `src/lib/dashboard/room.ts`,
  `src/lib/dashboard/room.db.test.ts`
- Modify: `src/lib/dashboard/source.ts`, `src/lib/dashboard/source.test.ts`, `.env.example`

**Interfaces:**
- Produces: `prismaSource(room: { id: string; openingBalance: Prisma.Decimal }): DashboardSource`.
- Produces: `findRoomGroup(telegramChatId: string)`, which returns `{ id, openingBalance } | null`.
- Produces: `roomSource(): Promise<DashboardSource>`. It throws `"ROOM_CHAT_ID is not set"`.
- Produces: `resolvePreview(preview): Scenario | null`, which replaces `resolveScenario`.
- Produces: `memorySource(data: Dataset): DashboardSource`, which is `mockSource` renamed and exported.
- Consumes: Task 1 seed helpers, Task 2 `SwapRow` and `swaps()`, and Task 3 `firstCollectionMonth()`.

- [ ] **Step 1: Failing DB tests** `src/lib/dashboard/prisma-source.db.test.ts`

```ts
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { addCollection, addExpense, addGroup, addPayment, addSwap, addUser, resetDatabase } from "../../test/db";
import { monthRange } from "../months";
import { prisma } from "../prisma";
import { prismaSource } from "./prisma-source";
import { potSummary, stillOwed } from "./standings";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function room(openingBalance = "0") {
  const group = await addGroup("-100111", openingBalance);
  return { groupId: group.id, source: prismaSource(group) };
}

describe("prismaSource", () => {
  it("reads an empty room as zeros and empty lists", async () => {
    const { source } = await room("1000");
    const totals = await source.potTotals();
    expect([totals.openingBalance, totals.paidIn, totals.spent].map((amount) => amount.toFixed(2))).toEqual([
      "1000.00",
      "0.00",
      "0.00",
    ]);
    expect(await source.members()).toEqual([]);
    expect(await source.allCollections()).toEqual([]);
    expect(await source.latestExpenses(5)).toEqual([]);
    expect(await source.latestPayments(5)).toEqual([]);
    expect(await source.swaps()).toEqual([]);
    expect(await source.firstCollectionMonth()).toBeNull();
  });

  it("never reads another group's rows", async () => {
    const { groupId, source } = await room();
    const other = await addGroup("-100222");
    const ram = await addUser("Ram");
    const stranger = await addUser("Stranger");
    await addExpense(groupId, ram.id, "200", "2026-09-20T03:00:00.000Z");
    await addExpense(other.id, stranger.id, "999", "2026-09-20T03:00:00.000Z");
    const otherWifi = await addCollection(other.id, "wifi", "2026-09", "1500");
    await addPayment(other.id, otherWifi.id, stranger.id, "1500", "2026-09-21T03:00:00.000Z");
    await addSwap(other.id, stranger.id, "gas", "2026-09-19T03:00:00.000Z");

    const { start, end } = monthRange("2026-09");
    const totals = await source.potTotals();
    expect((await source.members()).map((user) => user.displayName)).toEqual(["Ram"]);
    expect([totals.paidIn.toFixed(2), totals.spent.toFixed(2)]).toEqual(["0.00", "200.00"]);
    expect(await source.expensesBetween(start, end)).toHaveLength(1);
    expect(await source.allCollections()).toEqual([]);
    expect(await source.collectionsForMonth("2026-09")).toEqual([]);
    expect(await source.paymentsForMonth("2026-09")).toEqual([]);
    expect(await source.latestPayments(5)).toEqual([]);
    expect(await source.swaps()).toEqual([]);
    expect(await source.firstCollectionMonth()).toBeNull();
  });

  it("splits expenses at Kathmandu midnight, newest first, items in message order", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    const message = BigInt(500);
    await addExpense(groupId, ram.id, "100", "2026-08-31T18:14:59.999Z", { description: "last of August" });
    // Saved out of order on purpose: itemIndex must decide
    await addExpense(groupId, ram.id, "50", "2026-08-31T18:15:00.000Z", {
      description: "bread",
      telegramMessageId: message,
      itemIndex: 1,
    });
    await addExpense(groupId, ram.id, "200", "2026-08-31T18:15:00.000Z", {
      description: "milk",
      telegramMessageId: message,
      itemIndex: 0,
    });
    await addExpense(groupId, ram.id, "300", "2026-09-02T03:00:00.000Z", { description: "eggs" });

    const september = monthRange("2026-09");
    const august = monthRange("2026-08");
    const names = (rows: { description: string }[]) => rows.map((row) => row.description);
    expect(names(await source.expensesBetween(september.start, september.end))).toEqual(["eggs", "milk", "bread"]);
    expect(names(await source.expensesBetween(august.start, august.end))).toEqual(["last of August"]);
    expect(names(await source.latestExpenses(2))).toEqual(["eggs", "milk"]);
  });

  it("counts anyone who posted an expense, a payment or a /new, once each", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    const sita = await addUser("Sita");
    const mina = await addUser("Mina");
    await addUser("Never Posted");
    await addExpense(groupId, ram.id, "200", "2026-09-20T03:00:00.000Z");
    await addExpense(groupId, ram.id, "300", "2026-09-21T03:00:00.000Z");
    const wifi = await addCollection(groupId, "wifi", "2026-09", "1500");
    await addPayment(groupId, wifi.id, sita.id, "1500", "2026-09-21T03:00:00.000Z");
    await addSwap(groupId, mina.id, "gas", "2026-09-19T03:00:00.000Z");

    expect((await source.members()).map((user) => user.displayName)).toEqual(["Mina", "Ram", "Sita"]);
  });

  it("totals the pot in exact decimals that work with the standings helpers", async () => {
    const { groupId, source } = await room("1000.50");
    const ram = await addUser("Ram");
    const sita = await addUser("Sita");
    await addExpense(groupId, ram.id, "0.10", "2026-09-20T03:00:00.000Z");
    await addExpense(groupId, sita.id, "0.20", "2026-09-20T04:00:00.000Z");
    const wifi = await addCollection(groupId, "wifi", "2026-09", "1500");
    await addPayment(groupId, wifi.id, ram.id, "1500", "2026-09-21T03:00:00.000Z");
    await addPayment(groupId, wifi.id, sita.id, "1000", "2026-09-21T04:00:00.000Z");

    const [totals, members, collections] = await Promise.all([
      source.potTotals(),
      source.members(),
      source.allCollections(),
    ]);
    // A float sum would give 0.30000000000000004
    expect(totals.spent.toString()).toBe("0.3");
    expect(potSummary(totals, members.length).left.toFixed(2)).toBe("3500.20");
    expect(stillOwed(collections, members).map((share) => [share.user.displayName, share.amount.toFixed(2)])).toEqual([
      ["Sita", "500.00"],
    ]);
  });

  it("reads collections by their month label, not by when people paid", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    const augustWifi = await addCollection(groupId, "wifi", "2026-08", "1500");
    await addCollection(groupId, "grocery", "2026-09", "5000", "2026-09-01T03:00:00.000Z");
    const septemberWifi = await addCollection(groupId, "wifi", "2026-09", "1500", "2026-09-02T03:00:00.000Z");
    // Paid in September toward August's wifi
    const late = await addPayment(groupId, augustWifi.id, ram.id, "1500", "2026-09-05T03:00:00.000Z");
    const onTime = await addPayment(groupId, septemberWifi.id, ram.id, "1500", "2026-09-06T03:00:00.000Z");

    expect((await source.collectionsForMonth("2026-09")).map((row) => row.label)).toEqual(["grocery", "wifi"]);
    expect((await source.paymentsForMonth("2026-08")).map((row) => row.id)).toEqual([late.id]);
    expect((await source.paymentsForMonth("2026-09")).map((row) => row.id)).toEqual([onTime.id]);
    expect((await source.latestPayments(5)).map((row) => row.id)).toEqual([onTime.id, late.id]);
    expect(await source.firstCollectionMonth()).toBe("2026-08");
  });

  it("lists swaps oldest first", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    await addSwap(groupId, ram.id, "gas", "2026-09-13T03:00:00.000Z");
    await addSwap(groupId, ram.id, "rice", "2026-09-08T03:00:00.000Z");
    await addSwap(groupId, ram.id, "gas", "2026-08-06T03:00:00.000Z");

    expect((await source.swaps()).map((swap) => swap.swappedAt.toISOString())).toEqual([
      "2026-08-06T03:00:00.000Z",
      "2026-09-08T03:00:00.000Z",
      "2026-09-13T03:00:00.000Z",
    ]);
  });

  it("returns only the fields the dashboard uses", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram", "ram_k");
    await addExpense(groupId, ram.id, "200", "2026-09-20T03:00:00.000Z");
    const wifi = await addCollection(groupId, "wifi", "2026-09", "1500");
    await addPayment(groupId, wifi.id, ram.id, "1500", "2026-09-21T03:00:00.000Z");
    await addSwap(groupId, ram.id, "gas", "2026-09-19T03:00:00.000Z");

    const keys = (row: object) => Object.keys(row).sort();
    const [expense] = await source.latestExpenses(1);
    const [payment] = await source.latestPayments(1);
    const [collection] = await source.allCollections();
    const [swap] = await source.swaps();
    // Telegram ids are BigInt, which cannot be sent to the browser
    expect(keys(expense)).toEqual(["amount", "createdAt", "description", "id", "user"]);
    expect(keys(expense.user)).toEqual(["displayName", "id", "username"]);
    expect(keys(payment)).toEqual(["amount", "collection", "id", "paidAt", "user", "userId"]);
    expect(keys(payment.collection)).toEqual(["label", "month"]);
    expect(keys(collection)).toEqual(["amountPerPerson", "contributions", "id", "label", "month"]);
    expect(keys(collection.contributions[0])).toEqual(["amount", "id", "paidAt", "userId"]);
    expect(keys(swap)).toEqual(["id", "item", "swappedAt"]);
  });
});
```

- [ ] **Step 2:** Run `npm run test:db`. Expected: FAIL, cannot resolve `./prisma-source`.

- [ ] **Step 3: Implement** `src/lib/dashboard/prisma-source.ts`

```ts
import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../prisma";
import type { DashboardSource } from "./source";
import { deriveMembers } from "./standings";

type Room = { id: string; openingBalance: Prisma.Decimal };

const ZERO = new Prisma.Decimal(0);

const userSelect = { id: true, displayName: true, username: true } satisfies Prisma.UserSelect;
const posterSelect = { userId: true, user: { select: userSelect } } as const;
const expenseSelect = {
  id: true,
  amount: true,
  description: true,
  createdAt: true,
  user: { select: userSelect },
} satisfies Prisma.ExpenseSelect;
const contributionSelect = { id: true, userId: true, amount: true, paidAt: true } satisfies Prisma.ContributionSelect;
const collectionSelect = {
  id: true,
  label: true,
  month: true,
  amountPerPerson: true,
  contributions: { select: contributionSelect },
} satisfies Prisma.CollectionSelect;
const paymentSelect = {
  ...contributionSelect,
  user: { select: userSelect },
  collection: { select: { label: true, month: true } },
} satisfies Prisma.ContributionSelect;

// One message can hold several items; keep them in message order
const newestExpensesFirst: Prisma.ExpenseOrderByWithRelationInput[] = [{ createdAt: "desc" }, { itemIndex: "asc" }];

export function prismaSource(room: Room): DashboardSource {
  const groupId = room.id;

  return {
    async potTotals() {
      const [paidIn, spent] = await Promise.all([
        prisma.contribution.aggregate({ where: { groupId }, _sum: { amount: true } }),
        prisma.expense.aggregate({ where: { groupId }, _sum: { amount: true } }),
      ]);
      return {
        openingBalance: room.openingBalance,
        paidIn: paidIn._sum.amount ?? ZERO,
        spent: spent._sum.amount ?? ZERO,
      };
    },
    async members() {
      const [spenders, payers, swappers] = await Promise.all([
        prisma.expense.findMany({ where: { groupId }, distinct: ["userId"], select: posterSelect }),
        prisma.contribution.findMany({ where: { groupId }, distinct: ["userId"], select: posterSelect }),
        prisma.swap.findMany({ where: { groupId }, distinct: ["userId"], select: posterSelect }),
      ]);
      return deriveMembers([...spenders, ...payers, ...swappers].map((row) => row.user));
    },
    async allCollections() {
      return prisma.collection.findMany({ where: { groupId }, orderBy: { createdAt: "asc" }, select: collectionSelect });
    },
    async collectionsForMonth(month) {
      return prisma.collection.findMany({
        where: { groupId, month },
        orderBy: { createdAt: "asc" },
        select: collectionSelect,
      });
    },
    async firstCollectionMonth() {
      const first = await prisma.collection.findFirst({
        where: { groupId },
        orderBy: { month: "asc" },
        select: { month: true },
      });
      return first?.month ?? null;
    },
    async latestExpenses(limit) {
      return prisma.expense.findMany({
        where: { groupId },
        orderBy: newestExpensesFirst,
        take: limit,
        select: expenseSelect,
      });
    },
    async expensesBetween(start, end) {
      return prisma.expense.findMany({
        where: { groupId, createdAt: { gte: start, lt: end } },
        orderBy: newestExpensesFirst,
        select: expenseSelect,
      });
    },
    async latestPayments(limit) {
      return prisma.contribution.findMany({
        where: { groupId },
        orderBy: { paidAt: "desc" },
        take: limit,
        select: paymentSelect,
      });
    },
    async paymentsForMonth(month) {
      return prisma.contribution.findMany({
        where: { groupId, collection: { month } },
        orderBy: { paidAt: "desc" },
        select: paymentSelect,
      });
    },
    async swaps() {
      return prisma.swap.findMany({
        where: { groupId },
        orderBy: { swappedAt: "asc" },
        select: { id: true, item: true, swappedAt: true },
      });
    },
  };
}
```

- [ ] **Step 4:** Run `npm run test:db`. Expected: all `prismaSource` tests pass.

- [ ] **Step 5: Failing room tests** `src/lib/dashboard/room.db.test.ts`

```ts
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addGroup, resetDatabase } from "../../test/db";
import { prisma } from "../prisma";
import { roomSource } from "./room";

beforeEach(resetDatabase);
afterEach(() => vi.unstubAllEnvs());
afterAll(() => prisma.$disconnect());

describe("roomSource", () => {
  it("fails loudly without ROOM_CHAT_ID", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "");
    await expect(roomSource()).rejects.toThrow("ROOM_CHAT_ID is not set");
  });

  it("shows an empty room before the bot has seen the chat", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "-100999");
    const source = await roomSource();
    expect((await source.potTotals()).openingBalance.toFixed(2)).toBe("0.00");
    expect(await source.members()).toEqual([]);
    expect(await source.latestExpenses(5)).toEqual([]);
  });

  it("reads the group whose chat id matches", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "-100111");
    await addGroup("-100222", "999");
    await addGroup("-100111", "250");
    expect((await (await roomSource()).potTotals()).openingBalance.toFixed(2)).toBe("250.00");
  });
});
```

- [ ] **Step 6:** Run `npm run test:db`. Expected: FAIL, cannot resolve `./room`.

- [ ] **Step 7: Implement** `src/lib/dashboard/room.ts`

```ts
import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../prisma";
import type { Dataset } from "./fixtures";
import { prismaSource } from "./prisma-source";
import { memorySource, type DashboardSource } from "./source";

// The bot creates the group on its first message; until then, empty
const EMPTY_ROOM: Dataset = {
  openingBalance: new Prisma.Decimal(0),
  users: [],
  expenses: [],
  collections: [],
  swaps: [],
};

export function findRoomGroup(telegramChatId: string) {
  return prisma.group.findUnique({ where: { telegramChatId }, select: { id: true, openingBalance: true } });
}

export async function roomSource(): Promise<DashboardSource> {
  const chatId = process.env.ROOM_CHAT_ID;
  if (!chatId) throw new Error("ROOM_CHAT_ID is not set");
  const group = await findRoomGroup(chatId);
  return group ? prismaSource(group) : memorySource(EMPTY_ROOM);
}
```

In `source.ts`, rename `mockSource` to an exported `memorySource`, then replace `resolveScenario` and `dashboardSource`:

```ts
// Preview states are a dev tool; production always reads the database
export function resolvePreview(preview: string | string[] | undefined): Scenario | null {
  if (process.env.NODE_ENV === "production") return null;
  return SCENARIOS.find((scenario) => scenario === preview) ?? null;
}

export async function dashboardSource(
  preview: string | string[] | undefined,
  now = new Date(),
): Promise<DashboardSource> {
  const scenario = resolvePreview(preview);
  if (!scenario) {
    // Imported here so the fixture-only tests never load Prisma
    const { roomSource } = await import("./room");
    return roomSource();
  }
  if (scenario === "error") throw new Error("Preview: dashboard data failed to load");
  if (scenario === "slow") await new Promise((resolve) => setTimeout(resolve, 1500));
  return memorySource(buildDataset(scenario === "slow" ? "default" : scenario, now));
}
```

In `source.test.ts`, the `resolveScenario` block becomes:

```ts
describe("resolvePreview", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["low", "low"],
    ["default", "default"],
    ["nope", null],
    [undefined, null],
    [["low", "empty"], null],
  ])("reads %j as %s", (preview, scenario) => {
    expect(resolvePreview(preview)).toBe(scenario);
  });

  it("ignores previews in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(resolvePreview("low")).toBeNull();
  });
});
```

Run `grep -rn "resolveScenario\|mockSource" src`. Expected: no hits.

- [ ] **Step 8:** Run `npm test` and `npm run test:db`. Expected: all pass.

- [ ] **Step 9: Env.** Append to `.env.example`:

```bash
# The room's Telegram chat id, like -1001234567890
ROOM_CHAT_ID=""
```

  Read the local group's id with `SELECT "telegramChatId" FROM "Group";` (use the `pg` one-liner pattern). Ask the user
  before adding `ROOM_CHAT_ID=<that id>` to `.env.local`.

- [ ] **Step 10: Manual check.** Run `npm run lint` and `npx tsc --noEmit`, then `npm run dev`:
  - `/` shows the pot, still owed, and the latest 5 expenses and payments. They match the SQL in Verification. `/expenses`,
    `/collections` and `/supplies` show the real rows.
  - `/?preview=overspent` still shows the fixtures.
  - With `ROOM_CHAT_ID` removed, `/` shows the error page and the log says `ROOM_CHAT_ID is not set`. Restore it afterwards.
- [ ] **Step 11:** Commit `feat: read dashboard data from the database`.

---

### Task 5: Room password gate

Read first, in `node_modules/next/dist/docs/01-app/`:
- `02-guides/authentication.md`
- `03-api-reference/03-file-conventions/proxy.md`
- `03-api-reference/04-functions/cookies.md`
- `03-api-reference/04-functions/redirect.md`
- `02-guides/forms.md`
- `03-api-reference/01-directives/use-server.md`

Next 16.3.5 ships `unstable_doesMiddlewareMatch` (the docs' `unstable_doesProxyMatch` does not exist in this version).

**Files:**
- Create: `src/lib/auth/token.ts`, `src/lib/auth/token.test.ts`, `src/lib/auth/session.ts`, `src/proxy.ts`,
  `src/proxy.test.ts`, `src/app/login/actions.ts`, `src/app/login/login-form.tsx`
- Modify: `src/app/login/page.tsx`, `src/lib/dashboard/room.ts`, `src/lib/dashboard/room.db.test.ts`, `.env.example`
- Delete: `src/lib/mock-data.ts`

**Interfaces:**
- Produces from `token.ts`: `SESSION_COOKIE = "roomly_session"`, `SESSION_MAX_AGE_S` (90 days),
  `type AuthConfig = { password: string; key: Buffer }` and `authConfig(env: NodeJS.Dict<string>): AuthConfig`.
- Produces from `token.ts`: `signSession(issuedAtMs: number, key: Buffer): string`,
  `verifySession(token: string | undefined, key: Buffer, nowMs: number): boolean`,
  `passwordMatches(input: string, password: string): boolean` and `safeNextPath(next: unknown): string`.
- Produces from `session.ts`: `hasSession(): Promise<boolean>`, `requireSession(): Promise<void>` (redirects to `/login`)
  and `startSession(config: AuthConfig): Promise<void>`.
- Produces from `actions.ts`: `type LoginState = { error: string | null }` and `logIn(state: LoginState, formData: FormData): Promise<LoginState>`.

- [ ] **Step 1: Failing tests** `src/lib/auth/token.test.ts`

```ts
import { describe, expect, it } from "vitest";

import { authConfig, passwordMatches, safeNextPath, SESSION_MAX_AGE_S, signSession, verifySession } from "./token";

const env = { ROOM_PASSWORD: "correct horse battery", SESSION_SECRET: "s".repeat(32) };
const { key } = authConfig(env);
const now = Date.parse("2026-09-27T06:00:00.000Z");
const DAY_MS = 86_400_000;

describe("authConfig", () => {
  it.each([
    [{ ...env, ROOM_PASSWORD: "short" }],
    [{ ...env, SESSION_SECRET: "short" }],
    [{}],
  ])("refuses a weak or missing setup: %j", (bad) => {
    expect(() => authConfig(bad)).toThrow("ROOM_PASSWORD (12+ characters) and SESSION_SECRET (32+ characters)");
  });
});

describe("verifySession", () => {
  it("accepts its own fresh token", () => {
    expect(verifySession(signSession(now, key), key, now + DAY_MS)).toBe(true);
  });

  it("expires after 90 days", () => {
    const token = signSession(now, key);
    expect(verifySession(token, key, now + SESSION_MAX_AGE_S * 1000 - 1)).toBe(true);
    expect(verifySession(token, key, now + SESSION_MAX_AGE_S * 1000)).toBe(false);
  });

  it("ends every session when the password changes", () => {
    const { key: newKey } = authConfig({ ...env, ROOM_PASSWORD: "a brand new passphrase" });
    expect(verifySession(signSession(now, key), newKey, now)).toBe(false);
  });

  it("allows a little clock drift but not a far-future date", () => {
    expect(verifySession(signSession(now + 30_000, key), key, now)).toBe(true);
    expect(verifySession(signSession(now + DAY_MS, key), key, now)).toBe(false);
  });

  it("rejects a token whose date was changed", () => {
    const [, mac] = signSession(now, key).split(".");
    expect(verifySession(`${now + DAY_MS}.${mac}`, key, now + DAY_MS)).toBe(false);
  });

  it.each([[undefined], [""], ["garbage"], [`${now}`], [`${now}.`], ["abc.def"], [`${now}.sig.extra`]])(
    "rejects %j",
    (token) => {
      expect(verifySession(token, key, now)).toBe(false);
    },
  );
});

describe("passwordMatches", () => {
  it("matches only the exact password", () => {
    expect(passwordMatches("correct horse battery", env.ROOM_PASSWORD)).toBe(true);
    expect(passwordMatches("correct horse battery ", env.ROOM_PASSWORD)).toBe(false);
    expect(passwordMatches("", env.ROOM_PASSWORD)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/collections?month=2026-08", "/collections?month=2026-08"],
    ["/", "/"],
    ["/expenses#top", "/expenses#top"],
    [undefined, "/"],
    [["/expenses", "/"], "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["/\t/evil.example", "/"],
    ["/login", "/"],
    ["/login?next=%2F", "/"],
  ])("reads %j as %s", (next, path) => {
    expect(safeNextPath(next)).toBe(path);
  });
});
```

`src/proxy.test.ts`:

```ts
import { NextRequest } from "next/server";
import { getRedirectUrl, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authConfig, SESSION_COOKIE, signSession } from "./lib/auth/token";
import { config, proxy } from "./proxy";

const env = { ROOM_PASSWORD: "correct horse battery", SESSION_SECRET: "s".repeat(32) };

beforeEach(() => {
  vi.stubEnv("ROOM_PASSWORD", env.ROOM_PASSWORD);
  vi.stubEnv("SESSION_SECRET", env.SESSION_SECRET);
});
afterEach(() => vi.unstubAllEnvs());

describe("proxy matcher", () => {
  it.each(["/", "/expenses", "/collections?month=2026-08", "/supplies"])("guards %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each([
    "/login",
    "/api/telegram_webhook",
    "/_next/static/chunks/app.js",
    "/sw.js",
    "/offline.html",
    "/manifest.webmanifest",
    "/icons/icon-192.png",
    "/apple-icon.png",
    "/roomly-mark.png",
    "/favicon.ico",
  ])("leaves %s public", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });
});

describe("proxy", () => {
  it("sends visitors without a session to login, remembering the page", () => {
    const response = proxy(new NextRequest("https://roomly.test/collections?month=2026-08"));
    expect(getRedirectUrl(response)).toBe("https://roomly.test/login?next=%2Fcollections%3Fmonth%3D2026-08");
  });

  it("lets a valid session through", () => {
    const request = new NextRequest("https://roomly.test/expenses");
    request.cookies.set(SESSION_COOKIE, signSession(Date.now(), authConfig(env).key));
    expect(getRedirectUrl(proxy(request))).toBeNull();
  });

  it("sends a forged session to login", () => {
    const request = new NextRequest("https://roomly.test/expenses");
    request.cookies.set(SESSION_COOKIE, `${Date.now()}.forged`);
    expect(getRedirectUrl(proxy(request))).toBe("https://roomly.test/login?next=%2Fexpenses");
  });
});
```

- [ ] **Step 2:** Run `npx vitest run src/lib/auth src/proxy.test.ts`. Expected: FAIL, the modules are missing.

- [ ] **Step 3: Implement** `src/lib/auth/token.ts`

```ts
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "roomly_session";
export const SESSION_MAX_AGE_S = 90 * 24 * 60 * 60;

const MIN_PASSWORD_LENGTH = 12;
const MIN_SECRET_LENGTH = 32;
// Servers' clocks can differ a little, so allow a minute of drift
const CLOCK_SKEW_MS = 60_000;
const SAFE_PATH = /^\/(?![/\\])[\x21-\x7E]*$/;
const LOGIN_PATH = /^\/login(?:[/?#]|$)/;

export type AuthConfig = { password: string; key: Buffer };

export function authConfig(env: NodeJS.Dict<string>): AuthConfig {
  const password = env.ROOM_PASSWORD ?? "";
  const secret = env.SESSION_SECRET ?? "";
  if (password.length < MIN_PASSWORD_LENGTH || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `Set ROOM_PASSWORD (${MIN_PASSWORD_LENGTH}+ characters) and SESSION_SECRET (${MIN_SECRET_LENGTH}+ characters)`,
    );
  }
  // Keyed on the password too, so a new password ends every session
  return { password, key: createHmac("sha256", secret).update(password).digest() };
}

function signature(issuedAt: string, key: Buffer): string {
  return createHmac("sha256", key).update(issuedAt).digest("base64url");
}

// Hashing first gives equal lengths, which timingSafeEqual needs
function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function signSession(issuedAtMs: number, key: Buffer): string {
  const issuedAt = String(issuedAtMs);
  return `${issuedAt}.${signature(issuedAt, key)}`;
}

export function verifySession(token: string | undefined, key: Buffer, nowMs: number): boolean {
  const [issuedAt, mac, ...rest] = token?.split(".") ?? [];
  if (!issuedAt || !mac || rest.length > 0 || !/^\d+$/.test(issuedAt)) return false;
  const age = nowMs - Number(issuedAt);
  if (age < -CLOCK_SKEW_MS || age >= SESSION_MAX_AGE_S * 1000) return false;
  return sameText(mac, signature(issuedAt, key));
}

export function passwordMatches(input: string, password: string): boolean {
  return sameText(input, password);
}

// Only local paths, so login never sends people to another site
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !SAFE_PATH.test(next) || LOGIN_PATH.test(next)) return "/";
  return next;
}
```

`src/proxy.ts`:

```ts
import { NextResponse, type NextRequest } from "next/server";
import { authConfig, SESSION_COOKIE, verifySession } from "@/lib/auth/token";

export function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (verifySession(token, authConfig(process.env).key, Date.now())) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  // Login, the Telegram webhook and files with an extension stay public
  matcher: ["/((?!login|api/telegram_webhook|_next/static|_next/image|.*\\..*).*)"],
};
```

- [ ] **Step 4:** Run `npx vitest run src/lib/auth src/proxy.test.ts`. Expected: PASS.

- [ ] **Step 5: Session helpers and login.** Create `src/lib/auth/session.ts`:

```ts
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  authConfig,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  signSession,
  verifySession,
  type AuthConfig,
} from "./token";

export async function hasSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token, authConfig(process.env).key, Date.now());
}

// Also checked at the data, in case the proxy matcher misses a path
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) redirect("/login");
}

export async function startSession(config: AuthConfig): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, signSession(Date.now(), config.key), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}
```

`src/app/login/actions.ts`:

```ts
"use server";

import { redirect } from "next/navigation";
import { startSession } from "@/lib/auth/session";
import { authConfig, passwordMatches, safeNextPath } from "@/lib/auth/token";

export type LoginState = { error: string | null };

export async function logIn(_state: LoginState, formData: FormData): Promise<LoginState> {
  const config = authConfig(process.env);
  const password = formData.get("password");
  if (typeof password !== "string" || !passwordMatches(password, config.password)) {
    return { error: "Wrong password. Try again." };
  }
  await startSession(config);
  redirect(safeNextPath(formData.get("next")));
}
```

`src/app/login/login-form.tsx`:

```tsx
"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { logIn, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(logIn, initialState);

  return (
    <form action={formAction}>
      <input type="hidden" name="next" value={next} />
      <FieldGroup>
        <Field data-invalid={state.error ? true : undefined}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={state.error ? true : undefined}
            className="h-11 text-base md:text-base"
          />
          {state.error && <FieldError>{state.error}</FieldError>}
        </Field>
        <Button type="submit" size="lg" className="h-12 w-full" disabled={pending} aria-busy={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </FieldGroup>
    </form>
  );
}
```

`src/app/login/page.tsx`. It keeps the card markup; the mock form and `loginError` go.

```tsx
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RoomlyLogo } from "@/components/roomly/roomly-logo";
import { hasSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/token";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = safeNextPath((await searchParams).next);
  if (await hasSession()) redirect(next);

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="justify-items-center text-center">
          <RoomlyLogo size={64} />
          <CardTitle>Roomly</CardTitle>
          <CardDescription>Enter the room password to continue.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm next={next} />
        </CardContent>
      </Card>
    </main>
  );
}
```

Run `git rm src/lib/mock-data.ts`, then `grep -rn "mock-data" src`. Expected: no hits.

- [ ] **Step 6: Session check at the data seam.** In `room.ts`, add `import { requireSession } from "../auth/session";`
  and make `await requireSession();` the first line of `roomSource()`. In `room.db.test.ts`:
  - Add `vi.mock("../auth/session", () => ({ requireSession: vi.fn() }));` below the imports.
  - Import `{ requireSession } from "../auth/session"`.
  - Make `afterEach` call `vi.unstubAllEnvs(); vi.clearAllMocks();`.
  - Add:

```ts
  it("checks the session before reading anything", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "-100111");
    await roomSource();
    expect(requireSession).toHaveBeenCalledOnce();
  });
```

- [ ] **Step 7:** Run `npm test` and `npm run test:db`. Expected: all pass.

- [ ] **Step 8: Env.** Append to `.env.example`:

```bash
# Shared dashboard password, 12+ characters; changing it logs everyone out
ROOM_PASSWORD=""
# Signs login cookies, 32+ characters: node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=""
```

  Ask the user to put `ROOM_PASSWORD` (their choice) in `.env.local`. Offer to generate `SESSION_SECRET` and add it.

- [ ] **Step 9: Manual check** (`npm run dev`, fresh private window):
  - `/collections?month=<a past month>` redirects to `/login?next=…`.
  - A wrong password shows "Wrong password. Try again." under the field, and the field is marked invalid.
  - The right password lands back on `/collections?month=<that month>`.
  - Visiting `/login` while logged in redirects to `/`.
  - Change `ROOM_PASSWORD` and restart. The next page load goes to `/login`. Restore the password.
- [ ] **Step 10:** Run `npm run lint` and `npx tsc --noEmit`, then commit `feat: gate the dashboard behind a room password`.

---

### Task 6: Webhook secret and room-only bot

Read first: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`.

**Files:**
- Create: `src/lib/room-chat.ts`, `src/lib/room-chat.test.ts`, `scripts/set-webhook.mts`
- Modify: `src/app/api/telegram_webhook/route.ts`, `package.json`, `.env.example`

**Interfaces:** Produces `isRoomChat(chatId: number | undefined, roomChatId: string | undefined): boolean`.

- [ ] **Step 1: Failing test** `src/lib/room-chat.test.ts`

```ts
import { describe, expect, it } from "vitest";

import { isRoomChat } from "./room-chat";

describe("isRoomChat", () => {
  it.each([
    [-100123, "-100123", true],
    [-100123, "-100999", false],
    [-100123, undefined, false],
    [-100123, "", false],
    [undefined, "-100123", false],
  ])("chat %j with ROOM_CHAT_ID %j is %s", (chatId, roomChatId, expected) => {
    expect(isRoomChat(chatId, roomChatId)).toBe(expected);
  });
});
```

- [ ] **Step 2:** Run `npx vitest run src/lib/room-chat.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** `src/lib/room-chat.ts`

```ts
export function isRoomChat(chatId: number | undefined, roomChatId: string | undefined): boolean {
  return chatId !== undefined && Boolean(roomChatId) && String(chatId) === roomChatId;
}
```

- [ ] **Step 4:** Run `npx vitest run src/lib/room-chat.test.ts`. Expected: PASS.

- [ ] **Step 5: Route.** In `src/app/api/telegram_webhook/route.ts`, import `isRoomChat` from `@/lib/room-chat`.
  Register this directly under `const bot = new Bot(...)`, before `bot.command("help")`:

```ts
// Runs before every handler, so other chats never reach the database
bot.use(async (ctx, next) => {
  if (isRoomChat(ctx.chat?.id, process.env.ROOM_CHAT_ID)) return next();
  // Logged so the owner can find the room's chat id at setup
  console.warn(`Ignoring update from chat ${ctx.chat?.id ?? "unknown"}`);
});
```

  Replace the last line (`export const POST = webhookCallback(bot, "std/http");`) with:

```ts
const handleUpdate = webhookCallback(bot, "std/http", { secretToken: process.env.TELEGRAM_WEBHOOK_SECRET });

export async function POST(request: Request): Promise<Response> {
  // Fail closed: without a secret anyone could post fake updates
  if (!process.env.TELEGRAM_WEBHOOK_SECRET) {
    console.error("TELEGRAM_WEBHOOK_SECRET is not set");
    return new Response("Webhook not configured", { status: 500 });
  }
  return handleUpdate(request);
}
```

- [ ] **Step 6: Script** `scripts/set-webhook.mts`. Add `"webhook:set": "node scripts/set-webhook.mts"` to the
  `package.json` scripts.

```ts
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const WEBHOOK_PATH = "/api/telegram_webhook";
// Telegram's rule for secret_token: 1-256 of these characters
const SECRET_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

function envFile(name: string): NodeJS.Dict<string> {
  try {
    return parseEnv(readFileSync(name, "utf8"));
  } catch {
    return {};
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Same order as Next: shell env beats .env.local, which beats .env
const env = { ...envFile(".env"), ...envFile(".env.local"), ...process.env };
const baseUrl = process.argv[2];
const token = env.BOT_TOKEN;
const secret = env.TELEGRAM_WEBHOOK_SECRET;

if (!baseUrl?.startsWith("https://")) fail("Usage: npm run webhook:set -- https://<public host>");
if (!token) fail("BOT_TOKEN is not set");
if (!secret || !SECRET_PATTERN.test(secret)) {
  fail("TELEGRAM_WEBHOOK_SECRET must be 1-256 characters of A-Z, a-z, 0-9, _ or -");
}

const api = `https://api.telegram.org/bot${token}`;

async function call(method: string, body: object = {}) {
  const response = await fetch(`${api}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!data.ok) fail(`${method} failed: ${data.description}`);
  return data.result;
}

await call("setWebhook", {
  url: new URL(WEBHOOK_PATH, baseUrl).toString(),
  secret_token: secret,
  // The bot only handles new and edited messages
  allowed_updates: ["message", "edited_message"],
});
const info = await call("getWebhookInfo");
console.log(`Webhook: ${info.url}`);
console.log(`Pending updates: ${info.pending_update_count}`);
if (info.last_error_message) console.log(`Last error: ${info.last_error_message}`);
```

- [ ] **Step 7: Env.** Append to `.env.example`:

```bash
# Telegram sends this with every update: node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
TELEGRAM_WEBHOOK_SECRET=""
```

  Offer to generate the secret and add it to `.env.local` (ask first).

- [ ] **Step 8:** Run `npm test`, `npm run lint` and `npx tsc --noEmit`. Expected: clean, and the `.mts` script type-checks.

- [ ] **Step 9: Manual check** (`npm run dev` + the user's ngrok tunnel):
  - Run `curl -i -X POST http://localhost:3000/api/telegram_webhook -H "Content-Type: application/json" -d '{"update_id":1}'`.
    Expected: `401`.
  - Run `npm run webhook:set -- https://<ngrok host>`. Expected: `Webhook: https://<ngrok host>/api/telegram_webhook`
    and no "Last error".
  - Send `20 tea` in the room group. Expected: 👍 and a new row on `/`.
  - Send the curl below, with the real secret in the header, for a stranger's chat. Expected: `200`, the log line
    `Ignoring update from chat -100999`, and no new `Group` row.

```bash
curl -i -X POST http://localhost:3000/api/telegram_webhook -H "Content-Type: application/json" \
  -H "X-Telegram-Bot-Api-Secret-Token: <secret>" \
  -d '{"update_id":2,"message":{"message_id":1,"date":1790000000,"chat":{"id":-100999,"type":"supergroup","title":"Other"},"from":{"id":42,"is_bot":false,"first_name":"Stranger"},"text":"200 milk"}}'
```

- [ ] **Step 10:** Commit `feat: verify webhook secret and serve only the room chat`.

---

### Task 7: Offline page, no cached money

Read first: `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`.

**Files:** Create `public/offline.html`. Modify `public/sw.js`.

- [ ] **Step 1:** Create `public/offline.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#f4f5f6" />
    <title>Offline · Roomly</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f5f6; color: #111827; font-family: system-ui, sans-serif; }
      main { max-width: 22rem; padding: 1.5rem; text-align: center; }
      h1 { margin: 0 0 0.5rem; font-size: 1.25rem; }
      p { margin: 0 0 1.25rem; color: #4b5563; line-height: 1.5; }
      button { min-height: 44px; padding: 0 1.25rem; border: 0; border-radius: 0.5rem; background: #3958fa; color: #fff; font: inherit; font-weight: 600; }
    </style>
  </head>
  <body>
    <main>
      <h1>You're offline</h1>
      <p>Roomly needs a connection to show current numbers.</p>
      <button type="button" onclick="location.reload()">Try again</button>
    </main>
  </body>
</html>
```

- [ ] **Step 2:** Edit `public/sw.js`:
  - Replace `PAGE_CACHE` with `const OFFLINE_CACHE = "roomly-offline-v1";` and `const OFFLINE_URL = "/offline.html";`.
  - Use `keep = [STATIC_CACHE, OFFLINE_CACHE]` in `activate`, with the comment `// Also drops the old page cache, which held money data`.
  - For navigations, call `offlineFallback(event.request)`.
  - Delete `networkFirst`. Keep `cacheFirst` and `save`.

```js
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting())
  );
});

// Pages show live money data, so they are never cached
async function offlineFallback(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const offline = await caches.match(OFFLINE_URL);
    if (offline) return offline;
    throw error;
  }
}
```

- [ ] **Step 3: Manual check.** Run `npm run build && npm start`, log in and open `/`. In DevTools → Application:
  - Service Workers shows the new worker activated.
  - Cache Storage lists only `roomly-static-v1` and `roomly-offline-v1`.
  - With Network set to Offline, reloading `/expenses` shows the offline page. Back online, "Try again" loads live data.

  The Playwright MCP browser tools can drive this check.
- [ ] **Step 4:** Commit `feat: show an offline page instead of cached money data`.

---

### Task 8: Auto-refresh on focus

Read first: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-router.md`.

**Files:** Create `src/components/roomly/auto-refresh.tsx`. Modify `src/app/(dashboard)/layout.tsx`.

- [ ] **Step 1:** Create `src/components/roomly/auto-refresh.tsx`:

```tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Coming back to the app should never show hours-old numbers
export function AutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [router]);

  return null;
}
```

- [ ] **Step 2:** In `(dashboard)/layout.tsx`, import it and render `<AutoRefresh />` right after `<BottomNav />`.
- [ ] **Step 3: Manual check.** Open `/`, send `30 biscuits` in the group, switch to another tab and back. Expected: the
  expense appears and "Updated" changes without pressing Refresh.
- [ ] **Step 4:** Run `npm test` and `npm run lint`, then commit `feat: refresh dashboard when the app regains focus`.

---

## Verification (end to end)

1. `npm test`, `npm run test:db`, `npm run lint` and `npm run build`. All clean.
2. Check the numbers against SQL (run with the `pg` one-liner; `<chat>` = `ROOM_CHAT_ID`):

```sql
SELECT g."openingBalance"
  + COALESCE((SELECT SUM(amount) FROM "Contribution" c WHERE c."groupId" = g.id), 0)
  - COALESCE((SELECT SUM(amount) FROM "Expense" e WHERE e."groupId" = g.id), 0) AS pot
FROM "Group" g WHERE g."telegramChatId" = '<chat>';

SELECT e.description, e.amount FROM "Expense" e JOIN "Group" g ON g.id = e."groupId"
WHERE g."telegramChatId" = '<chat>'
  AND (e."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kathmandu')
      >= date_trunc('month', now() AT TIME ZONE 'Asia/Kathmandu')
ORDER BY e."createdAt" DESC, e."itemIndex";
```

3. Check each page:

| Check | Expect |
|---|---|
| `/` logged in | Pot equals the SQL pot. If it is negative: "Overspent" plus the `/collect extra` alert, split by the roommate count. Latest 5 match the DB order. |
| `/expenses` | This Kathmandu month's rows match the second query, with a per-roommate split. |
| `/collections` | Real cards and payments. Previous is disabled at the first collection month. |
| `/supplies` | The 2 real swaps: item, "In use since", day count, and history if there are 2+ of one item. |
| `/?preview=low` (dev) | Fixtures still render. |
| Logged out | Every page goes to `/login?next=…`; static files, the manifest and the webhook stay reachable. |
| Webhook | No secret gives 401. A stranger's chat is ignored. The room chat saves rows. |
| Offline (prod build) | The offline page shows, never old numbers. |
| Refocus | The page refreshes on its own. |

## Known limitations

- Roommates = posters. A silent roommate is missing from dues, and someone who moved out stays.
- No login throttling. The 12+ character password is the defence.
- The cookie lasts a fixed 90 days. There is no logout button: clear the cookie or change the password.
- A group upgraded to a supergroup gets a new chat id. The bot ignores it (the log shows the new id) until `ROOM_CHAT_ID`
  changes, and old rows stay under the old `Group` row. That last part is existing bot behavior.
- grammY calls Telegram's `getMe` once per boot, before it checks the secret.
- An installed phone needs one online visit before the offline page is cached.
- `?preview=` still needs a login in dev.

## Out of scope

Deploy and hosted Postgres, a logout button, a members table, an Expenses calendar floor, edits from the UI,
an `/opening` command, lakh digit grouping, and the BS calendar.

## Execution

Recommended: **Native** (superpowers:executing-plans), because 9 sequential tasks share one `DashboardSource` contract
and a mistake shows up at once in the next task's tests. Subagent-driven costs a fresh context per task and per review.
Finish with superpowers:verification-before-completion and a whole-branch review.
