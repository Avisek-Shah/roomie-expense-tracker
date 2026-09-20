# Roomly: Parser & Group Messaging Plan (Phase 2.6, before the Phase 3 dashboard)

## Context

Roomly is a Telegram expense tracker for 4 roommates. A grammY bot receives group
messages, saves expenses to Postgres via Prisma, and a dashboard comes later (Phase 3).

Fixed stack (do not deviate): Next.js App Router + TypeScript, grammY, local PostgreSQL + Prisma,
ngrok for local webhook testing, plain REST. **No LLM, no NLP** in this task (deliberate decision).

Already done: `PHASE2_PLAN.md` (parsing + persistence) and `SCHEMA_HARDENING_PLAN.md`
(String Telegram IDs, `Decimal(12,2)` amount, `@@unique([groupId, telegramMessageId])`, etc.).
Read both if they exist in the repo.

## Goal

The roommates write expenses naturally (in English or romanized Nepali). **Every message ends in
exactly one of three outcomes. There are no silent failures:**

1. **Saved**: the bot reacts with a 👍 to the message.
2. **Ignored**: no digit anywhere, so it is normal chat. The bot says nothing.
3. **Answered**: the bot replies saying what it could not read. **Nothing** from that message is saved.

Design principle: **the parser understands structure (numbers, separators), never meaning (words).**
Never guess with money: when unsure, ask.

## Rules for this task

- KISS / DRY / SOLID. The parser is **pure functions**: no Telegram, Prisma, or I/O imports.
- **Do not add**: dashboard code, aggregation, `/total` commands, date-word parsing (e.g. "aasti",
  "hijo"), categories, or anything not listed here. If you think something is missing, say so and ask.
- The owner is learning. For each change, explain **what** and **why** in one or two plain sentences.
- **Ask before any destructive command** (database reset, deleting data).
- Keep all user-facing bot text in **one module** (`messages.ts`) so `/help` and error replies share one source.

## Step 0: Inspect (make no changes yet)

Report what you find:

1. The existing `parseExpense.ts` (locate it) and its tests: current signature, current rules.
2. `app/api/telegram-webhook/route.ts`: which handlers are registered (`message:text`?), how
   User/Group are upserted, how expenses are created, whether the bot ever replies or reacts.
3. The grammY version installed (needed for `ctx.react`).
4. How the webhook was registered: run `getWebhookInfo` and check whether `allowed_updates` is set
   and whether it excludes `edited_message`.

## Step 1: Real-message audit (owner input)

Ask the owner to paste **20 to 30 real messages from the group**: both real expense messages and
ordinary chat. These become test fixtures (Step 3), in both directions: must-parse and must-ignore.
Also note whether members use `Rs`, `रु`, `/-`, or Devanagari digits (`२००`). Support Devanagari
digits (map `०-९` to `0-9`) **only if the audit shows them**. If the owner has no messages to
share, proceed with the fixture table in Step 3 and say so in your report.

## Step 2: Schema change (`prisma/schema.prisma`)

One message can now create several expenses, so the old unique key would reject the 2nd item.
Add an index of the item within its message:

```prisma
model Expense {
  // ...existing fields...
  itemIndex Int @default(0)   // 0 for the first item in a message, 1 for the second...

  @@unique([groupId, telegramMessageId, itemIndex])   // replaces @@unique([groupId, telegramMessageId])
}
```

- Existing rows get `itemIndex = 0`. No data loss.
- Run `npx prisma migrate dev --name add_item_index`. **Ask the owner before accepting a database reset.**
- Duplicate protection is preserved: a redelivered message produces the same indexes, and the database rejects them.

## Step 3: The parser (`parseMessage`, pure)

```ts
type ProblemReason =
  | "no_amount" | "multiple_numbers" | "no_description"
  | "zero_or_negative" | "too_many_decimals" | "too_large";

type ParsedItem = { index: number; amount: string; description: string }; // amount is a STRING like "1200.50"
type Problem    = { segment: string; reason: ProblemReason };

type ParseResult =
  | { kind: "ignore" }
  | { kind: "expenses"; items: ParsedItem[] }
  | { kind: "reject"; problems: Problem[] };

parseMessage(text: string): ParseResult
```

Keep a small `parseSegment(segment)` for a single piece and let `parseMessage` compose it (SRP).
Keep `amount` as a **string** (never a JS float); Prisma accepts strings for `Decimal`.

### Algorithm

1. **Ignore** if the text starts with `/` (bot command) or contains no digit `0-9`.
2. **Split into segments** on newlines (`\r?\n`) and on commas, **except a comma directly between two
   digits** (that is a thousands separator, so `1,200` stays one number). Hint: `/\r?\n|(?<!\d),|,(?!\d)/`.
   Trim each segment and drop empty ones (a trailing comma or a blank line is fine). Zero segments means ignore.
3. **Per segment:**
   1. Remove currency markers: `Rs`, `Rs.`, `NPR`, `रु` directly before a number, and `/-` directly after a number.
      They are removed from the description too.
   2. Split on whitespace into tokens. A token is a **standalone number** if, after stripping trailing
      `.` `!` `?`, it matches `^-?\d+(,\d+)*(\.\d+)?$`. So `5kg` and `2kg` are **not** numbers; `1,200`, `12.50`, `-50` are.
   3. Count number tokens: `0` gives `no_amount`; `2+` gives `multiple_numbers`. **Exactly one** is the amount, wherever it sits.
   4. Validate the amount (string checks, no float math): remove thousands commas; must be `> 0`
      (`zero_or_negative`); at most 2 decimal places (`too_many_decimals`); below `10,000,000,000`
      (`too_large`, so it fits `Decimal(12,2)`).
   5. **Description** = the segment without the amount token, whitespace collapsed, with leading and
      trailing `- : ; . ,` and spaces trimmed. Empty means `no_description`.
4. **Message result:** if every segment is ok, return `expenses` (`index` = position of the segment,
   0-based). If any segment has a problem, return `reject` with **all** problems. Never return a partial result.

### Test fixtures (write these as unit tests; add the owner's real messages from Step 1)

| Input | Expected |
|---|---|
| `200 milk` | expenses: `[200 "milk"]` |
| `110 sabji, 200 chicken, 10 dhaniya` | 3 items, indexes 0, 1, 2 |
| `110 sabji` newline `200 chicken` newline `10 dhaniya` | same 3 items |
| `110 sabji,` newline (blank) newline `200 chicken` | 2 items |
| `sabji 110` | `[110 "sabji"]` |
| `aasti ko 200 ko aalu` | `[200 "aasti ko ko aalu"]` |
| `1,200 rice` | `[1200 "rice"]` |
| `12.50 tea` | `[12.50 "tea"]` |
| `Rs 200 milk`, `Rs.200 milk`, `200/- milk`, `रु 200 milk` | `[200 "milk"]` |
| `2kg aalu 200` | `[200 "2kg aalu"]` |
| `200 milk (amul)` | `[200 "milk (amul)"]` |
| `2 kg aalu 200` | reject: `multiple_numbers` |
| `110 sabji, chicken` | reject: `"chicken"` is `no_amount` |
| `200` | reject: `no_description` |
| `0 milk`, `-50 milk` | reject: `zero_or_negative` |
| `200.505 milk` | reject: `too_many_decimals` |
| `99999999999 milk` | reject: `too_large` |
| `haha ok` | ignore |
| `/help`, `/help@roomly_bot` | ignore |
| `coming in 5 min` | expenses `[5 "coming in min"]`. **Known false positive**; document it in a test comment. |

Existing tests that asserted "amount must be first" may now legitimately change. **List each one you
change in your report.**

## Step 4: User-facing text (`messages.ts`)

Plain text only (no Markdown parse mode). Export:

- `HELP_TEXT`: exactly the text below.
- `describeProblem(problem)`: maps each `ProblemReason` to a short fix hint.
- `formatReject(problems)`: the reply for rejected messages.
- `formatUpdated(items)`: e.g. `Updated: 200 aalu, 110 sabji`.

**HELP_TEXT (use verbatim):**

```
Roomly: how to add expenses

Type the amount and what it was for:
200 milk

Several items? Use commas or new lines:
110 sabji, 200 chicken, 10 dhaniya

The amount can also come last or in the middle:
sabji 110
aasti ko 200 ko aalu

Good to know:
- One price per item. Write units together (2kg aalu 200, not 2 kg aalu 200).
- 1,200 and 12.50 both work.
- 👍 on your message = saved. If I reply with a problem, nothing was saved: fix it and send the whole message again.
- Made a typo? Edit your message and I'll update it. To cancel an expense, edit the message to "cancel". (Deleting a message does not cancel it.)
- Expenses are dated when you send the message. Words like "aasti" are just notes.
- Please keep chat out of this group: a message with a single number in it (like "coming in 5 min") is saved as an expense.
```

**Reject reply format** (quote each segment, truncated to 60 characters):

```
Nothing was saved. I couldn't read:
• "chicken": no amount found (write it like: 200 chicken)
• "2 kg aalu 200": more than one number (write units together: 2kg aalu 200)
Fix it and send the whole message again.
```

Hints per reason: `no_amount` (write it like `200 chicken`), `multiple_numbers` (write units
together: `2kg aalu 200`), `no_description` (what was it for? e.g. `200 milk`), `zero_or_negative`
(amounts must be above 0; refunds are not supported yet), `too_many_decimals` (max 2 decimals),
`too_large` (that amount looks too big; check for a typo).

## Step 5: Webhook wiring (`app/api/telegram-webhook/route.ts`)

1. Register `bot.command("help")` **before** the text handler; it replies with `HELP_TEXT`.
2. In the text handler, **only handle** chats of type `group` or `supergroup`, and only messages that
   have `ctx.from` and are not from a bot. Otherwise a private message to the bot would create a bogus `Group` row.
3. Call `parseMessage(text)` and switch on `kind`:
   - `ignore`: return, do nothing.
   - `expenses`: upsert User and Group (as today), then one call:
     `prisma.expense.createMany({ data: items.map(...), skipDuplicates: true })`, with `createdAt` from
     `new Date(message.date * 1000)` and `itemIndex` from the item. Then react 👍.
   - `reject`: reply to the original message with `formatReject(problems)`. Save nothing.
4. `skipDuplicates: true` **replaces** the earlier `try/catch` for Prisma error `P2002`. A duplicate
   delivery is now simply skipped. Remove the old try/catch and explain why in your report.
5. React with `ctx.react("👍")` (grammY 1.21+; otherwise `ctx.api.setMessageReaction`). Telegram allows
   only a fixed set of reaction emoji (✅ is not one). **Reactions and replies must never break the
   webhook:** wrap them in `try/catch` and log failures. If the reaction fails (for example the group
   disables reactions), fall back to a short reply, `Saved ✓`. The webhook must still return HTTP 200.
6. Reply using the original message as the reply target (use the option your grammY version supports).

## Step 6: Edits (separate commit, so it is easy to review or revert)

Members will edit typos, and Telegram sends those as `edited_message` updates. Rule: **the saved
items always mirror the current text of the message.** Handle `edited_message:text` (same chat and
sender checks as Step 5) using `groupId + telegramMessageId`. Use the message's original `date` for
`createdAt`, **not** `edit_date`. If Step 0 showed `allowed_updates` excludes `edited_message`, fix
the webhook registration and tell the owner the exact command you ran.

- Result `expenses`: in **one transaction**, `deleteMany` this message's old items, then `createMany`
  the new ones. Reply `formatUpdated(items)`.
- Result `ignore` (for example edited to "cancel"): `deleteMany` this message's items. If any were
  deleted, reply `Removed N expense(s) from that message.` If none existed, say nothing.
- Result `reject`: keep the old items. Reply with `formatReject(problems)`, prefixed with
  `Edit not applied, old values kept.`

## Step 7: Verify

1. `npx tsc --noEmit` and all unit tests pass.
2. In the real group, send each of these and check Prisma Studio and the bot's reaction or reply:
   `110 sabji, 200 chicken, 10 dhaniya` (3 rows, 👍); the same on 3 lines; `aasti ko 200 ko aalu`;
   `2 kg aalu 200` (reply, 0 rows); `110 sabji, chicken` (reply, 0 rows); `haha ok` (nothing).
3. **Duplicate test:** replay a webhook request from the ngrok inspector (`http://127.0.0.1:4040`).
   Row count must not change and the webhook must return 200.
4. **Edit test:** edit a saved message to change the amount, then edit another to `cancel`. Rows update or are removed.
5. Send `/help` in the group and confirm the reply. Send `200 milk` to the bot in a private chat and confirm nothing is saved.

## Out of scope: do NOT add

LLM parsing, date-word parsing (`aasti`, `hijo`, `aaja`), refunds or negative amounts, photo
captions, `/total` or any reporting command, group-membership table, categories, currency, and
dashboard or auth work.

## Known limitations (document only)

- Any chat message containing exactly one number is saved as an expense (see the `coming in 5 min`
  fixture). If this becomes a problem, tighten the rule to "amount must be the first or last word":
  a one-line change in `parseSegment`.
- Deleting a Telegram message is invisible to bots. To cancel an expense, edit the message.
- Expenses are dated by the message time. "aasti" in the text does not back-date anything.

## Definition of done

- [ ] `itemIndex` migration applied; unique key is `(groupId, telegramMessageId, itemIndex)`
- [ ] `parseMessage` implemented as pure functions; all fixtures pass as unit tests
- [ ] `messages.ts` holds `HELP_TEXT` and all reply formatters (single source)
- [ ] Saved messages get 👍; rejected messages get a reply and save nothing; chat is ignored
- [ ] `createMany` with `skipDuplicates` replaces the old `P2002` try/catch
- [ ] Only group/supergroup chats are handled
- [ ] Edits update, cancel, or keep old values as specified (separate commit)
- [ ] All Step 7 checks pass
- [ ] Short report: what changed and why, tests you changed, and anything skipped or unclear
