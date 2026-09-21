# Roomly: Collections & Payments Plan (schema + `/collect` and `/paid` commands)

## Context

Roomly is a Telegram expense tracker for 4 roommates (grammY + Next.js + Prisma + local Postgres).
Already done: expense parsing and saving, schema hardening, and the message parser with
multi-item messages, reactions/replies, `/help`, and edit-to-fix (`PHASE2_PLAN.md`,
`SCHEMA_HARDENING_PLAN.md`, `PARSER_PLAN.md`). Read them if they exist in the repo.

Fixed stack (do not deviate): Next.js App Router + TypeScript, grammY, local PostgreSQL + Prisma,
ngrok for local webhook testing, plain REST. No LLM, no NLP.

## The money model (read this first)

The roommates run a **single shared pot**. Each month everyone pays a fixed amount per purpose
(grocery 1500 each, wifi 269.5 each), and sometimes an extra collection (gas cylinder, rice bag,
or a top-up when over budget). Expenses come out of the pot.

- **Pot = a running balance, not a cash box.**
  `pot left = openingBalance + all contributions − all expenses` (all-time; leftovers carry over).
  The app does not know who physically holds the cash.
- **Collection** = "a round of collecting": a label, a month, and an amount **per person**.
- **Contribution** = "I paid my share (or part of it) toward a collection." **It does not matter who
  received the cash**: the pot holder, or a roommate who fronted the bill and is being repaid.
- **A roommate who fronts a shared bill** (e.g. pays the whole wifi for everyone) posts it as a normal
  expense (`1078 wifi`) and the others record `/paid` for their shares. No special feature is needed.
- Their own personal costs (own rent, etc.) are **not** recorded.

Computing the balance, dues grid, and dashboard is **Phase 3/4 work. Do not build it here.** The
formula above is for context only.

## Rules for this task

- KISS / DRY / SOLID. New parsing, month, and collection-choosing logic are **pure functions**
  (no Telegram, Prisma, or I/O imports) with unit tests.
- **Reuse the existing expense parser** (`parseSegment` and its amount validation) for command arguments.
  Do not duplicate number logic. If amount validation is not already a separate reusable function,
  extract it **without changing expense-parsing behaviour**; all existing tests must still pass.
- **Money is never a JS `number`.** Use strings for parsed amounts and `Prisma.Decimal` for math and comparison.
- **Do not modify** existing expense messages or hint text in `messages.ts` (the owner customized them,
  e.g. a shared `FORMAT` placeholder). Add new text alongside it and reuse the same placeholder style
  (`<amount>`, `<label>`) in new hints.
- **Do not build ahead**: no dashboard, no `/pot` or `/status` commands, no aggregation, no reminders.
- The owner is learning. For each change, explain **what** and **why** in one or two plain sentences.
- **Ask before any destructive command** (database reset, deleting data).
- Two parts, separate commits: **Part A (schema)**, then **Part B (commands)**. Step B6 (edits) is its own commit.

# PART A: Schema

## Step 0: Inspect (no changes yet)

Report what you find:

1. `prisma/schema.prisma`: current models and relations on `Group` and `User`.
2. Where the parser lives: is `parseSegment` (or equivalent) exported, and is amount validation a separate function?
3. `messages.ts`: existing exports (`HELP_TEXT`, hints, `FORMAT`, formatters).
4. `app/api/telegram-webhook/route.ts`: how handlers are registered (`bot.command("help")`, text handler,
   `edited_message:text`), and how User/Group are upserted (is it a shared helper?).
5. The test runner in use, and the grammY version.

## Step A1: Schema changes (`prisma/schema.prisma`)

Add to the existing models (keep everything else as is):

```prisma
model Group {
  // ...existing fields...
  openingBalance Decimal        @default(0) @db.Decimal(12, 2) // cash in the pot before Roomly's first record; set once by hand
  collections    Collection[]
  contributions  Contribution[]
}

model User {
  // ...existing fields...
  contributions Contribution[]
}

// A "round of collecting": grocery for September, wifi for September, a gas cylinder mid-month...
model Collection {
  id                Int            @id @default(autoincrement())
  groupId           Int
  label             String         // stored lowercase, trimmed, single spaces
  month             String         // "YYYY-MM" in Asia/Kathmandu: a label, not a timestamp
  amountPerPerson   Decimal        @db.Decimal(12, 2)
  telegramMessageId Int?           // set when created via /collect; only used to ignore redelivered messages
  createdAt         DateTime       @default(now())
  group             Group          @relation(fields: [groupId], references: [id], onDelete: Restrict)
  contributions     Contribution[]

  @@unique([groupId, month, label])
}

// One payment by one person toward a collection. Partial payments are separate rows.
model Contribution {
  id                Int        @id @default(autoincrement())
  groupId           Int
  collectionId      Int
  userId            Int
  amount            Decimal    @db.Decimal(12, 2)
  paidAt            DateTime   @default(now())
  telegramMessageId Int?       // set when created via /paid; NULL for rows typed by hand
  group             Group      @relation(fields: [groupId], references: [id], onDelete: Restrict)
  collection        Collection @relation(fields: [collectionId], references: [id], onDelete: Restrict)
  user              User       @relation(fields: [userId], references: [id], onDelete: Restrict)

  @@unique([groupId, telegramMessageId])
}
```

| Choice | Why (real failure it prevents) |
|---|---|
| `@@unique([groupId, month, label])` on `Collection` | Creating "grocery" twice for a month would double everyone's dues. Labels are stored lowercase so "Grocery" and "grocery" cannot both exist. |
| No unique on `(collection, user)` for `Contribution` | People pay in parts (1000 now, 500 later). Amounts are summed. |
| `groupId` on `Contribution` (also derivable via the collection) | Needed for `@@unique([groupId, telegramMessageId])`, which stops a redelivered `/paid` from being saved twice, exactly like `Expense`. Postgres allows many NULLs, so hand-typed rows are fine. |
| `month` is a `String` label | Collections are named by humans. This avoids timezone bucketing for collections. |
| `Decimal(12,2)` everywhere | 269.5 must be stored exactly. |
| `onDelete: Restrict` | Deleting a user, group, or collection that has payments must fail loudly. |
| `openingBalance` on `Group` | One-time number for pre-existing pot cash. Later months' leftovers are computed. |

## Step A2: Migration

1. Clean git tree, or commit first.
2. `npx prisma migrate dev --name add_collections_contributions`.
3. This only adds tables and a defaulted column, so **no reset should be needed**. If Prisma proposes a reset, **stop and ask the owner**.

## Step A3: Sanity check by hand (`npx prisma studio`)

1. Create a `Collection` row (label `grocery`, month `2026-09`, 1500). Try creating a second identical one; it must fail.
2. Create a `Contribution` for it (no `telegramMessageId`). Create a second one with no `telegramMessageId`; it must succeed.
3. Try deleting the collection; it must be refused. Remove the test rows afterwards.

**Commit Part A here.**

# PART B: Commands

Behaviour in one glance:

```
You:  /collect grocery 1500
Bot:  Created: grocery, 1500 each for 2026-09

A:    /paid 1500 grocery
Bot:  A: grocery (2026-09), 1500 of 1500, paid in full

D:    /paid 1000 grocery
Bot:  D: grocery (2026-09), 1000 of 1500, 500 still to pay
```

Both commands: work only in `group`/`supergroup` chats and only for messages with `ctx.from` that are not
from a bot (same guard as the expense flow); are registered **before** the generic text handler; and
use `ctx.match` for the argument string. Replies quote the original message. **Replies must never break
the webhook:** wrap in `try/catch`, log failures, and always return HTTP 200.

## Step B1: Shared argument parser (pure): `parseCommandArgs(args: string)`

Both commands use the same structural rule as expenses: **exactly one number is the amount, the
remaining words are the label**, in either order. So `/paid 1500 grocery` and `/paid grocery 1500` both work.

- Build it on `parseSegment` (reuse, don't copy). Its `description` becomes the **label**.
- Normalize the label: lowercase, trim, collapse whitespace. Reject labels longer than 40 characters (`label_too_long`).
- Empty arguments: reject with a usage reply.
- **One collection per command** in v1. `1500 grocery, 269.5 wifi` is rejected (it has two numbers).

```ts
type CommandArgsResult =
  | { ok: true; amount: string; label: string }
  | { ok: false; reason: ProblemReason | "label_too_long" | "empty" };
```

**Fixtures (write as unit tests):**

| args | Expected |
|---|---|
| `grocery 1500` and `1500 grocery` | `{ label: "grocery", amount: "1500" }` |
| `Gas Cylinder 500` | `{ label: "gas cylinder", amount: "500" }` |
| `wifi 269.5` | `{ label: "wifi", amount: "269.5" }` |
| `1,500 grocery` and `Rs 1500 grocery` | amount `1500` |
| `grocery` | reject `no_amount` |
| `1500` | reject `no_description` (missing label) |
| `2 kg rice 600` | reject `multiple_numbers` |
| `1500 grocery, 269.5 wifi` | reject `multiple_numbers` |
| `grocery 0` | reject `zero_or_negative` |
| `grocery 12.505` | reject `too_many_decimals` |
| (empty) | reject `empty` |
| label of 41+ characters | reject `label_too_long` |

## Step B2: Month helper (pure): `monthOf(date: Date): string`

Returns `"YYYY-MM"` in **Asia/Kathmandu (UTC+5:45)**, for example via
`Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit" })`.
Always pass the **message's own date** (`new Date(message.date * 1000)`), not `new Date()`, so a
redelivered message lands in the right month.

| Instant (UTC) | Expected |
|---|---|
| `2026-09-30T18:14:59Z` (23:59:59 in Kathmandu) | `"2026-09"` |
| `2026-09-30T18:15:00Z` (00:00:00 Oct 1 in Kathmandu) | `"2026-10"` |

## Step B3: Choose the collection for a payment (pure): `pickCollection`

Labels repeat every month, so a late payment (September's grocery paid on Oct 3) must not be credited
to October. Rule, given all collections with the sender's label and how much the sender has paid to each:

1. Pick the **oldest month where the sender still owes** (paid < `amountPerPerson`).
2. If they owe nowhere, pick the **most recent** collection with that label.
3. If no collection has that label, return "not found".

Use `Prisma.Decimal` for comparisons. Unit-test: one collection; September unpaid and October exists
(picks September); September paid in full and October unpaid (picks October); all paid in full (picks latest); none.

## Step B4: Messages (`messages.ts`, add only; do not edit existing text)

Define shared formats: `COLLECT_FORMAT = "/collect <label> <amount each>"` and
`PAID_FORMAT = "/paid <amount> <label>"`. Format amounts with `Decimal#toFixed()` with no argument (no
trailing zeros: `1500`, `269.5`).

| Situation | Reply |
|---|---|
| `/collect` created | `Created: grocery, 1500 each for 2026-09` |
| `/collect` label already exists this month | `There's already a "grocery" collection for 2026-09 (1500 each). Nothing changed.` |
| `/paid` recorded | `<displayName>: grocery (2026-09), 1000 of 1500, 500 still to pay` |
| `/paid` fully paid | `<displayName>: grocery (2026-09), 1500 of 1500, paid in full` |
| `/paid` more than due | `<displayName>: grocery (2026-09), 1600 of 1500, paid in full (100 extra)` |
| `/paid` label not found | `I don't see a "<label>" collection. Open collections: grocery (2026-09), wifi (2026-09). To create one: /collect <label> <amount each>` |
| No collections this month | `There are no collections for 2026-09 yet. Create one with: /collect <label> <amount each>` |
| Parse problem | `Nothing was saved. <hint>. Format: <COLLECT_FORMAT or PAID_FORMAT>` |

Parse-problem hints reuse the existing hint map, **except** override for commands: `no_amount` (`no amount found`),
`no_description` (`missing the collection name`), plus `empty` (`nothing after the command`) and
`label_too_long` (`the name is too long (max 40 characters)`).

**Extend `HELP_TEXT`** by appending this section (keep everything already in it):

```
Collections and payments:
- One person creates the month's collection (amount is per person): /collect grocery 1500
- Everyone records their own payment: /paid 1500 grocery   (partial payments add up)
- Paid a shared bill for everyone? Post it as a normal expense (1078 wifi); the others then /paid their share.
- Typo in /paid? Edit the message. To remove it, edit it to "cancel".
```

## Step B5: Handlers

**`/collect`**: parse args, upsert User and Group (reuse the existing helper), compute
`month = monthOf(messageDate)`, then create the `Collection` (label, month, `amountPerPerson`,
`telegramMessageId`).

- On unique violation `(groupId, month, label)`: load the existing row. If its `telegramMessageId`
  equals this message's id, it is a **redelivery, so do nothing silently**. Otherwise reply "already exists". **Never change an existing collection.**
- Reply "Created: ...".

**`/paid`**: parse args, upsert User and Group, find all collections in this group with the label, sum what
the sender has paid to each, run `pickCollection`.

- "Not found": reply with the current month's open collections (or the no-collections message). Save nothing.
- Otherwise:
  ```ts
  const { count } = await prisma.contribution.createMany({
    data: [{ groupId, collectionId, userId, amount, paidAt: messageDate, telegramMessageId }],
    skipDuplicates: true,
  });
  if (count === 0) return; // redelivered message: already saved, do not reply twice
  ```
  then reply with the sender's updated status for that collection (sum of their contributions vs `amountPerPerson`).

## Step B6: Edits for `/paid` (separate commit)

Same rule as expenses: **saved rows mirror the current text of the message.** In the existing
`edited_message:text` handler (same chat/sender guards), add before the expense logic. Extract the
command with a small pure `extractCommand(text)` returning `{ name, args }` or `null` (must handle
`/paid@botname`). Use the message's original `date`, not `edit_date`. Look up the contribution by
`(groupId, telegramMessageId)`.

- New text is a valid `/paid ...`: in **one transaction**, delete this message's old contribution (if any) and create the new one. Reply `Updated: ` followed by the status line.
- New text is an invalid `/paid ...`: keep the old row. Reply `Edit not applied, old values kept.` plus the problem.
- New text is **not** a `/paid` command (for example `cancel`) and a contribution existed: delete it. Reply `Removed your payment of <amount> for <label>.` If none existed, say nothing.
- An edited `/collect` message: change nothing. Reply once: `Collections can't be changed by editing. Ask the person who runs Roomly to fix it.`

Existing expense edit logic must keep working: messages starting with `/` already parse as `ignore`
for expenses; make sure that path does not break.

## Step B7: Verify

1. Type-check (`npx tsc --noEmit`) and all unit tests pass (new and existing).
2. In the real group, in order: `/collect grocery 1500` (created), the same again (already exists), `/collect wifi 269.5`, `/paid 1000 grocery` (500 still to pay), `/paid 500 grocery` (paid in full), `/paid 100 grocry` (not found, lists collections), `/paid grocery` (no amount), `/paid 2 kg rice 600` (multiple numbers).
3. **Duplicate test:** replay a `/paid` webhook request from the ngrok inspector (`http://127.0.0.1:4040`). Row count is unchanged and there is no second reply. Do the same for `/collect`.
4. **Edit test:** edit `/paid 1000 grocery` to `/paid 1200 grocery` (row updates), then edit another to `cancel` (row removed).
5. Confirm a normal expense (`200 milk`) still saves with 👍 and its edits still work.
6. Send `/paid 100 grocery` in a private chat to the bot and confirm nothing is saved.
7. **Optional, ask the owner first:** register the command menu so members see the commands after typing `/`
   (one-time, e.g. `curl` to `setMyCommands` with `collect`, `paid`, and `help`).

**Commit Part B here (edits as their own commit).**

## Out of scope: do NOT add

Dashboard or any aggregation (pot balance, dues grid), `/pot` or `/status` commands, multi-item
commands (`/paid 1500 grocery, 269.5 wifi`), editing collections from chat, deleting collections from
chat, refunds or negative contributions, recording a payment on behalf of another person,
reminders or notifications, auto-created recurring collections, a membership table, a "paid from
own pocket" flag, a reimbursements table, LLM anything.

## Known limitations (document only, do not fix)

- Payments are self-reported; the bot cannot verify that money moved. Every message is visible to the group.
- A payment goes to the oldest month in which the sender still owes for that label (otherwise the latest). Over-payments show as "extra".
- A mistyped `/collect` is fixed by the owner in Prisma Studio.
- Deleting a message in Telegram is invisible to bots. To remove a `/paid`, edit it to `cancel`.
- The pot is a virtual balance. The app does not know who holds the cash or who fronted a bill.
- Months follow the message time in Kathmandu.

## Definition of done

- [ ] Part A committed: tables, `openingBalance`, migration applied, manual sanity check passed
- [ ] `parseCommandArgs`, `monthOf`, `pickCollection` are pure and pass all fixtures
- [ ] Expense parsing behaviour unchanged; all earlier tests still pass
- [ ] `/collect` and `/paid` work as specified, with the reply table above
- [ ] Duplicate deliveries are ignored silently (no second row, no second reply)
- [ ] `HELP_TEXT` extended; existing text and hints untouched
- [ ] `/paid` edits work (own commit)
- [ ] All Step B7 checks pass
- [ ] Short report: what changed and why, any tests changed, and anything skipped or unclear
