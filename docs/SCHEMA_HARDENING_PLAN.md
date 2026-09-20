# Roomly: Schema Hardening Plan (between Phase 2 and Phase 3)

## Context

Roomly is a Telegram-based expense tracker for 4 roommates. A grammY bot receives
group messages like `200 milk`, saves them to Postgres via Prisma, and a dashboard
will show totals later.

Fixed stack (do not deviate): Next.js App Router + TypeScript, grammY, local
PostgreSQL + Prisma, ngrok for local webhook testing, plain REST, Recharts later.

Existing models: `User`, `Group`, `Expense` (already migrated locally).
Read `PHASE2_PLAN.md` first if it exists in the repo.

## Goal

Make the three existing tables **reject bad or duplicate data at the database level**,
so a bug in app code cannot corrupt the data. This is a small hardening pass, not a redesign.

## Rules for this task

- **No new tables, columns, or indexes** beyond what is listed below. If you think
  something else is needed, say so and ask. Do not add it.
- **Do not build ahead.** No dashboard, aggregation, or settle-up code.
- Follow KISS / DRY / SOLID. Prefer the simplest change that solves the listed problem.
- The owner is learning Prisma and Postgres. For every change, explain in one or two
  plain sentences **what** it does and **why** it is needed.
- **Ask before any destructive command** (database reset, dropping data).

## Step 0: Inspect (make no changes yet)

Read these and report back what you find:

1. `prisma/schema.prisma`: the current types of `telegramUserId`, `telegramChatId`,
   `amount`, and `createdAt`; whether `username` and `Group.name` are required or optional;
   which unique constraints already exist.
2. `app/api/telegram-webhook/route.ts`: how User/Group are saved (upsert or not),
   how `createdAt` is set, and whether the handler always returns HTTP 200.
3. `parseExpense.ts` (locate it): what it returns for `amount`, and how it treats
   zero, negative, and many-decimal-place amounts.
4. The Prisma client singleton file (locate it) so imports stay consistent.

## Step 1: Schema changes (`prisma/schema.prisma`)

Target schema. Keep any generator/datasource blocks as they are.

```prisma
model User {
  id             Int       @id @default(autoincrement())
  telegramUserId String    @unique
  username       String?
  displayName    String
  expenses       Expense[]
}

model Group {
  id             Int       @id @default(autoincrement())
  telegramChatId String    @unique
  name           String?
  expenses       Expense[]
}

model Expense {
  id                Int      @id @default(autoincrement())
  amount            Decimal  @db.Decimal(12, 2)
  description       String
  telegramMessageId Int
  createdAt         DateTime @default(now())
  userId            Int
  groupId           Int
  user              User     @relation(fields: [userId], references: [id], onDelete: Restrict)
  group             Group    @relation(fields: [groupId], references: [id], onDelete: Restrict)

  @@unique([groupId, telegramMessageId])
}
```

| Change | Why (real failure it prevents) |
|---|---|
| `telegramUserId`, `telegramChatId` become `String` | Supergroup chat IDs look like `-1001234567890`, which overflows a 32-bit `Int`. We never do math on them. `String` also avoids the `BigInt` + `JSON.stringify` problem in the future dashboard API. |
| `@unique` on both Telegram IDs | Prisma `upsert` needs a unique field in `where`. Also prevents two rows for the same person or chat. |
| `username` optional (`String?`) | Many Telegram users have no `@username`; a required column would crash on their first message. |
| `Group.name` optional (`String?`) | Group title may be missing; do not crash on it. |
| `amount` becomes `Decimal(12, 2)` | Floats cannot represent money exactly (`0.1 + 0.2 != 0.3`). 12 digits total, 2 after the point. |
| `@@unique([groupId, telegramMessageId])` | Telegram redelivers webhooks when it does not get a 200 in time. Without this, the same message becomes two expenses. Message IDs are unique per chat, not globally, so the key is the pair. |
| `onDelete: Restrict` on both relations | Deleting a user or group that has expenses must fail loudly instead of wiping financial history. (This is Prisma's default for required relations; it is written out so the intent is visible.) |

## Step 2: Migration

1. Make sure the git working tree is clean, or commit first, so this is easy to roll back.
2. Run:
   ```bash
   npx prisma migrate dev --name harden_schema
   ```
3. Changing a column type (for example `Int` to `String`) may make Prisma warn about data
   loss and offer to **reset the database**. This is a local dev database that only holds
   test data, but **stop and ask the owner to confirm before accepting a reset**.
4. Never run a reset against any non-local database.

## Step 3: Webhook changes (`app/api/telegram-webhook/route.ts`)

Adjust to the new schema. Keep the changes minimal and in the existing structure.

**3a. IDs are strings.** Convert before use:
`String(ctx.from.id)`, `String(ctx.chat.id)`.

**3b. Upsert User and Group** using the now-unique Telegram ID as `where`. On every
message, also **update** the mutable fields (users rename themselves):

- `username`: `ctx.from.username ?? null`
- `displayName`: first name, plus last name if present
- Group `name`: `ctx.chat.title ?? null` when the chat has a title

**3c. `createdAt` is the time the message was sent**, not the time we processed it:
`new Date(message.date * 1000)` (`message.date` is unix seconds). Otherwise, if the
server was down and Telegram replays messages later, they land in the wrong month.

**3d. A duplicate delivery is a success, not an error.** Wrap the expense creation:

```ts
try {
  await prisma.expense.create({ data: { /* ... */ } });
} catch (e) {
  // P2002 = unique constraint violated -> this message was already saved.
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    return; // safe to ignore a redelivered message
  }
  throw e;
}
```

Match the `Prisma` import to how the project already imports the client.

**3e. The webhook must still respond HTTP 200 on the duplicate path**, so Telegram stops
retrying. If "always return 200" from `PHASE2_PLAN.md` is not implemented yet, note it in
your report, and make sure at least this path returns 200. Do not redesign error handling
beyond that.

## Step 4: Parser (`parseExpense.ts`): small, targeted checks only

`amount` is now `Decimal(12, 2)`. Verify, and add a check plus a unit test only if missing:

- Zero and negative amounts are rejected.
- More than 2 decimal places is rejected (otherwise the DB would silently round `200.505`).
- Amounts of 10,000,000,000 or more are rejected (otherwise the DB throws a numeric overflow).
- All existing parser tests still pass.

"Rejected" means handled the same way the parser already handles any invalid message.

## Step 5: Verify

1. `npx tsc --noEmit` and the existing unit tests pass.
2. Send `200 milk` in the Telegram group. Confirm one `Expense` row via `npx prisma studio`.
3. **Duplicate test:** open the ngrok inspector at `http://127.0.0.1:4040`, pick that
   webhook request, click **Replay**. Confirm there is still exactly one row and the
   webhook returned 200.
4. Test with a Telegram account that has no `@username`. Confirm it saves without error.
5. Confirm the row's `createdAt` matches when the message was sent.

## Out of scope: do NOT add these

- Group membership table (needed only in Phase 5, settle-up)
- Categories, currency, settlements, soft-delete, raw message text, audit log
- Extra indexes (the unique constraint already provides one; the data is tiny)
- A `CHECK (amount > 0)` database constraint (the parser guards this)
- Handling edited or deleted Telegram messages

## Known limitations (document only, do not fix)

- Telegram never notifies bots about deleted messages, so a mistyped expense cannot be
  removed by deleting the message.
- Edits arrive as `edited_message` updates, which are currently ignored. The unique key
  above keeps the door open to handle them later.
- Monthly totals (Phase 4) must be bucketed in `Asia/Kathmandu` (UTC+5:45), not UTC.
  Store timestamps as UTC as now.
- If a basic Telegram group upgrades to a supergroup, its chat ID changes and a second
  `Group` row would be created.

## Definition of done

- [ ] `prisma/schema.prisma` matches the target schema above
- [ ] Migration `harden_schema` created and applied locally
- [ ] Webhook uses String IDs, upserts with updates, sets `createdAt` from `message.date`
- [ ] Duplicate delivery is ignored and returns 200
- [ ] Parser checks verified (and tests added only where something was missing)
- [ ] All Step 5 checks pass
- [ ] Short summary reported: what changed, why, and anything skipped or unclear
