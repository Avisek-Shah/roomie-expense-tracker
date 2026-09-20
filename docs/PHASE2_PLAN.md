# Phase 2 Implementation Plan — Message Parsing & Database Persistence

## Current state (already done, do not redo)
- Next.js app scaffolded, TypeScript.
- Telegram bot created via BotFather; token stored in `.env.local` as `BOT_TOKEN`.
- `grammy` installed. Webhook route exists at `app/api/telegram-webhook/route.ts`, currently only `console.log`s incoming messages.
- ngrok tunnel + `setWebhook` confirmed working — group messages arrive at the route.
- Local PostgreSQL running. Prisma installed and initialized. `prisma/schema.prisma` already migrated against the local DB with three models: `User`, `Group`, `Expense` (see schema below — do not alter it in this phase).
- `DATABASE_URL` set in `.env` (local Postgres connection string). `BOT_TOKEN` set in `.env.local`.

## Existing schema (`prisma/schema.prisma`) — reference only, do not change
```prisma
model User {
  id             String    @id @default(cuid())
  telegramUserId BigInt    @unique
  username       String?
  displayName    String?
  expenses       Expense[]
}

model Group {
  id             String    @id @default(cuid())
  telegramChatId BigInt    @unique
  name           String?
  expenses       Expense[]
}

model Expense {
  id                String   @id @default(cuid())
  amount            Float
  description       String
  telegramMessageId BigInt
  createdAt         DateTime @default(now())
  user              User     @relation(fields: [userId], references: [id])
  userId            String
  group             Group    @relation(fields: [groupId], references: [id])
  groupId           String
}
```

## Goal of this phase
Every valid expense message posted in the Telegram group gets parsed and saved to the database. Non-expense chatter is safely ignored. No dashboard, no aggregation, no auth — those are later phases.

## Explicitly out of scope for this phase
- Dashboard / any frontend UI
- Totals, monthly aggregation, per-person sums
- Settle-up / balance-owed calculations
- Free-text or NLP-based parsing — only the fixed `<amount> <description>` format
- Any change to `schema.prisma` or the existing tables
- Authentication of any kind

## Files to create

### 1. `lib/prisma.ts` — singleton Prisma Client
Prevents exhausting DB connections from Next.js dev-mode hot reloads (each reload would otherwise create a new client instance).
```ts
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

### 2. `lib/parseExpense.ts` — pure parsing function
Must have **zero imports** from Telegram or Prisma — it should be testable with a plain string in, and an object or `null` out.

Signature:
```ts
parseExpenseMessage(text: string): { amount: number; description: string } | null
```

Rules:
- Trim the input first.
- Match against `/^(\d+(?:\.\d+)?)\s+(.+)$/` — a number (optionally decimal), then whitespace, then the rest as description.
- If there's no match, return `null` (caller's signal to ignore the message).
- If the parsed amount is `0` or negative, also return `null` — not a valid expense.
- Trim the description before returning it.

### 3. Modify `app/api/telegram-webhook/route.ts`
Replace the current console-log-only body with:
1. Import `prisma` from `lib/prisma` and `parseExpenseMessage` from `lib/parseExpense`.
2. If `ctx.message.text` is undefined (photo, sticker, etc.), return early — do nothing.
3. Run the parser. If it returns `null`, return early — do nothing.
4. `prisma.user.upsert` keyed on `telegramUserId` (cast `ctx.from.id` to `BigInt`), setting `username`/`displayName` only on create.
5. `prisma.group.upsert` keyed on `telegramChatId` (cast `ctx.chat.id` to `BigInt`). Use a type guard (`'title' in ctx.chat`) before reading `ctx.chat.title`, since private chats don't have a `title` field.
6. `prisma.expense.create` linking `userId`/`groupId` from the two upserts above, with `amount`, `description`, and `telegramMessageId` (cast `ctx.message.message_id` to `BigInt`).
7. Wrap steps 4–6 in try/catch. On error, `console.error` it but still return HTTP 200 — a non-200 response makes Telegram retry the same update indefinitely, and a DB hiccup shouldn't cause a retry storm.
8. On success, `console.log` a short confirmation including the new expense's `id`.

## Acceptance criteria
- [ ] Sending `150 eggs` in the group creates a new row in `Expense` (verify with `npx prisma studio`).
- [ ] Sending a non-expense message (e.g. `hey what's up`) creates no rows and throws no error.
- [ ] Sending `0 test` or `-50 test` creates no rows.
- [ ] A brand-new sender automatically gets a `User` row created — no manual pre-registration required.
- [ ] Sending multiple messages from the same person does not create duplicate `User` or `Group` rows (upsert is working).
- [ ] The route returns HTTP 200 in every case, including when the database write fails.

## Implementation notes
- Keep `parseExpense.ts` dependency-free so it can be unit tested in isolation later.
- Do not add category, currency, or settlement fields/tables yet — out of scope, add only when a later phase needs them.
- Do not touch anything outside the three files listed above.
