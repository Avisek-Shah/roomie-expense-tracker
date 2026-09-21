# SWAPS_PLAN.md: track how many days an item lasts (`/new <item>`)

## Context

Roomly is a Telegram bot + Next.js app for four roommates' shared money. `Roomly_context.md` summarises the project;
**`prisma/schema.prisma` is the source of truth for the data model. If anything in this plan conflicts with the code,
the code wins: stop and report, do not guess.**

Already built and working: expense parsing, `/collect`, `/paid`, edit-to-fix and `cancel` (expenses and `/paid`),
`/help`, duplicate protection (unique keys + `createMany skipDuplicates`), the Kathmandu month helper, `messages.ts`.

The roommates want to know how many days a gas cylinder or a rice bag lasts. Items are sometimes bought on loan, or
bought in advance and stored, so the purchase date is useless for this. The only event that matters is:
**a fresh one went into use.**

## Goal

A generic `/new <item>` command. Each use records a `Swap` (which item, when). For one item, "days lasted" =
whole Kathmandu calendar days from one swap to the next. Days are **computed, never stored**.

Bot side only. No dashboard in this plan.

## Rules

- The parser understands **structure** (number of words, letters), never **meaning**. No list of known items.
- **Never guess.** Unclear input gets a reply with a hint; nothing is silently saved or silently dropped.
  A `/new` message ends in exactly one outcome: saved (with an informative reply) or answered (a hint, nothing saved).
- Days are computed from the stored timestamps every time. No `days` column.
- Timestamps are stored in UTC from the message time (`message.date`). Day counting uses `Asia/Kathmandu` calendar days.
- Bot text is plain text and lives in `messages.ts`. Error hints use placeholders (`<item>`), not specific items.
- Pure functions (parsing, day maths) are separate from Telegram/Prisma code and have unit tests.
- The webhook always returns 200. A failed reply never breaks it.
- Reuse existing code (user/group upsert, command registration, edit handling). Do not copy-paste it.
- Do not add an index, an items table, categories, or any column not listed below. Add a constraint only if you can name the failure it prevents.
- No money is involved. Do not touch `Expense`, `Collection`, `Contribution`, or `Group.openingBalance`.

## Step 0: Inspect (read-only)

Change nothing. Read the code and write a short report answering each point. If any answer contradicts this plan, stop and ask.

1. `prisma/schema.prisma`: the `id` type style used by every model, how `Contribution` declares its relations
   (`onDelete: Restrict`), how `telegramMessageId` and the `@@unique` keys are written, and whether a model named `Swap` already exists.
2. Where the `/collect` and `/paid` handlers live and how they are registered in grammY. How each one gets its argument text
   (for example `ctx.match`), and how the `/command@BotName` form is handled.
3. How the sender's `User` and the `Group` are upserted. Is there a shared helper?
4. How `/paid` implements **edit-to-fix and `cancel`**: which update event, how the saved row is found from the edited message,
   what happens on an unreadable edit, and what happens when an edit changes the *kind* of message
   (for example an expense edited into a `/paid` command). Report exactly what it does today.
5. The Kathmandu month helper: file, function names, how it converts to Kathmandu time, and where its tests live.
   Also the test runner and the exact command that runs tests.
6. How a message is recognised as a bot command so the expense parser ignores it. Confirm that `/new gas2`
   (a command whose text contains a digit) can never become an expense.
7. `messages.ts` structure, the current `/help` text, and how replies are sent (reply-to the message or plain send).
8. How `createMany skipDuplicates` is used elsewhere, and how the code tells a genuinely new row from a redelivered one.
9. Any rule `/collect` applies to its label (max length, allowed characters). `/new` should mirror it if one exists.

Report format: a numbered list matching the points above, plus a "Conflicts with the plan" section (or "none").

## Steps

Each step is its own commit.

### Step 1: Schema (commit: `add Swap model`)

Add to `prisma/schema.prisma`, following the id and relation style found in Step 0:

```prisma
model Swap {
  id                ...        // same style as the other models
  item              String     // lowercase, one word: "gas", "rice"
  swappedAt         DateTime   // message time (UTC), set from message.date
  telegramMessageId Int?       // NULL for rows typed by hand in Prisma Studio
  groupId           ...        // relation to Group, onDelete: Restrict
  userId            ...        // relation to User, onDelete: Restrict
  group             Group      @relation(...)
  user              User       @relation(...)

  @@unique([groupId, telegramMessageId])
}
```

Also add `swaps Swap[]` to `Group` and `User`.

Why each choice exists (do not add more):
- lowercase `item`: "Gas" and "gas" must not become two items
- `@@unique([groupId, telegramMessageId])`: Telegram redelivering a message must not create a second swap
- nullable `telegramMessageId`: the owner can add the real start date of an item already in use, by hand, without a fake message id (Postgres allows many NULLs under a unique key)
- `Restrict`: same rule as every other table
- no index: the table stays tiny

Run `npx prisma migrate dev --name add_swap` and `npx prisma generate`. Confirm the table exists in Prisma Studio.

### Step 2: Pure helpers and unit tests (commit: `add swap day helpers`)

New pure functions. No Telegram or Prisma imports. Put `kathmanduDay` beside the existing Kathmandu month helper if that is where the
Kathmandu conversion lives; put the rest in a new file next to it. Follow the repo's test layout from Step 0.

```ts
kathmanduDay(date: Date): string                 // "YYYY-MM-DD" in Asia/Kathmandu
daysBetween(fromDay: string, toDay: string): number   // signed whole days: toDay minus fromDay
lastedDays(swapDates: Date[]): number[]          // input ascending; N dates -> N-1 gaps; 0 or 1 dates -> []
formatDayMonth(day: string): string              // "2026-10-01" -> "1 Oct" (fixed English month table, no Intl month names)
parseSwapArgs(args: string):
  | { ok: true; item: string }
  | { ok: false; reason: "missing" | "too_many" | "no_letter" }
```

Implementation notes:
- `kathmanduDay`: `new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit" }).format(date)`
  gives `YYYY-MM-DD`. If the existing month helper already converts to Kathmandu time, reuse its approach. The tests decide.
- `daysBetween`: split both strings, use `Date.UTC(y, m - 1, d)` for each, subtract, divide by 86,400,000. Never subtract raw timestamps.
- `lastedDays`: map each date through `kathmanduDay`, then `daysBetween` on neighbouring pairs.
- `formatDayMonth`: a constant array `["Jan", ..., "Dec"]`, output `${Number(day)} ${MONTHS[Number(month) - 1]}`.
- `parseSwapArgs`: trim, split on whitespace. 0 tokens -> `missing`. More than 1 -> `too_many`. Token with no Unicode letter (`/\p{L}/u`) -> `no_letter`.
  Otherwise `item = token.toLowerCase()`. Token count is checked before the letter check. If `/collect` has a label length rule (Step 0, point 9), apply the same rule and reuse its reason.

Exact test fixtures (Kathmandu is UTC+5:45):

`kathmanduDay`

| Input (UTC) | Expected | Note |
|---|---|---|
| `2026-10-01T00:15:00Z` | `2026-10-01` | 06:00 Kathmandu |
| `2026-11-07T23:15:00Z` | `2026-11-08` | 05:00 Kathmandu, UTC date is one day earlier |
| `2026-10-01T18:14:59Z` | `2026-10-01` | 23:59:59 Kathmandu |
| `2026-10-01T18:15:00Z` | `2026-10-02` | 00:00:00 Kathmandu |

`daysBetween`

| From | To | Expected |
|---|---|---|
| `2026-10-01` | `2026-11-08` | `38` |
| `2026-12-20` | `2027-01-10` | `21` |
| `2026-11-08` | `2026-11-08` | `0` |
| `2028-02-28` | `2028-03-01` | `2` (leap year) |
| `2026-11-08` | `2026-10-01` | `-38` |

`lastedDays`

| Input (UTC) | Expected | Note |
|---|---|---|
| `[]` | `[]` | |
| `["2026-10-01T00:15:00Z"]` | `[]` | one swap, nothing to measure |
| `["2026-10-01T00:15:00Z", "2026-11-07T23:15:00Z"]` | `[38]` | early-morning swap; UTC dates would give 37 |
| `["2026-11-08T00:15:00Z", "2026-11-08T03:15:00Z"]` | `[0]` | same Kathmandu day |
| `["2026-12-20T04:15:00Z", "2027-01-10T04:15:00Z"]` | `[21]` | year boundary |
| `["2026-10-01T17:45:00Z", "2026-10-01T18:45:00Z"]` | `[1]` | 23:30 then 00:30 Kathmandu; UTC dates would give 0 |
| `["2026-09-01T04:15:00Z", "2026-10-01T04:15:00Z", "2026-10-31T04:15:00Z"]` | `[30, 30]` | three swaps, two gaps |

`formatDayMonth`

| Input | Expected |
|---|---|
| `2026-10-01` | `1 Oct` |
| `2026-11-08` | `8 Nov` |
| `2026-09-30` | `30 Sep` |

`parseSwapArgs`

| Input | Expected |
|---|---|
| `gas` | ok, item `gas` |
| `  Gas  ` | ok, item `gas` |
| `RICE` | ok, item `rice` |
| `gas2` | ok, item `gas2` |
| `चामल` | ok, item `चामल` |
| `` (empty) | `missing` |
| `   ` (spaces only) | `missing` |
| `gas cylinder` | `too_many` |
| `200 gas` | `too_many` (token count wins) |
| `200` | `no_letter` |

### Step 3: `/new` command (commit: `add /new command`)

Register `/new` the same way `/collect` and `/paid` are registered, with the same guards (group/supergroup only, non-bot sender).

Flow:
1. `parseSwapArgs(argumentText)`. On failure, reply with the matching hint and save nothing.
2. Upsert `User` and `Group` using the existing helper.
3. `createMany({ data: [{ item, swappedAt: new Date(message.date * 1000), telegramMessageId, groupId, userId }], skipDuplicates: true })`.
   If nothing was created (Telegram redelivery), stop silently. No second reply.
4. Load the swap dates for this `groupId` and `item` where `swappedAt <= this swap's swappedAt`, ordered ascending. Run `lastedDays`.
5. Reply (reply-to the message, the same way the other commands reply):
   - no gaps: `swapFirst`
   - last gap is 0: `swapSameDay`
   - otherwise: `swapLasted`, using the last gap and `formatDayMonth(kathmanduDay(...))` of the last two dates
6. All reply/reaction calls are wrapped so a failure never breaks the webhook.

Add to `messages.ts` (plain text, exact wording can adapt to the file's style):

```
swapFirst(item):    "<item>: first record saved. Send /new <item> again when the next one starts."
swapLasted(item, days, from, to):
                    "<item>: new one started. The previous one lasted <days> day(s) (<from> to <to>)."
                    // "1 day" when days is 1, otherwise "N days"
swapSameDay(item):  "<item>: same day as the previous one. Saved, 0 days. If that was a mistake, edit your message to: cancel"
swapHintMissing:    "Use: /new <item>"
swapHintTooMany:    "Use one word: /new <item>"
swapHintNoLetter:   "The item needs a letter: /new <item>"
```

(In the first three, `<item>` stands for the actual item word, for example `gas`. In the hints it is a literal placeholder.)

Update the `/help` text with one line for `/new <item>`: a fresh one went into use today; send it on the day you start it, not the day you buy it.

### Step 4: Edit-to-fix and `cancel` (commit: `support editing /new`)

A saved `Swap` mirrors the current text of its message, exactly like `/paid`. Hook into the existing edit handling found in Step 0. Do not copy it.
If extracting a small shared piece removes real duplication, do that. Do not refactor beyond what this needs.

- Edited to a valid `/new <item>`: update `item` only. `swappedAt` stays the original message time.
- Edited to `cancel`: delete the row.
- Edited to something unreadable: keep the old values and reply with the matching hint.
- Edit that changes the *kind* of message (for example a `/new` edited into an expense, or the reverse): do exactly what `/paid` does today
  (Step 0, point 4). If `/paid` has no defined behaviour for this, **stop and ask** before deciding.

No stored durations exist, so nothing else needs fixing after an edit or a cancel.

## Verification (manual, in the real test group with ngrok)

1. `/new gas` -> reply "first record saved". Prisma Studio: one `Swap` row, `item = gas`, `swappedAt` = message time in UTC.
2. `/new gas` again the same day -> same-day reply with 0 days. Edit that message to `cancel` -> row gone.
3. In Prisma Studio set the first row's `swappedAt` to a date a few weeks ago, then send `/new gas` -> reply shows the correct
   Kathmandu calendar-day gap and the two dates.
4. `/new`, `/new gas cylinder`, `/new 200` -> each gets its hint. No row saved.
5. `/new gass` -> "first record". Edit to `/new gas` -> the row's `item` becomes `gas`.
6. `/new Rice` -> saved as `rice`.
7. `/new gas2` -> saved as an item, and **no `Expense` row** is created.
8. Regressions: `200 milk` still saves; `/collect`, `/paid`, `/help` still work; `/help` shows the new line.
9. Optional: replay the same captured webhook update twice with `curl` -> one row, one reply.
10. Run the unit tests and a type-check/build. All green.

## Out of scope (do not build)

- Dashboard card (Phase 4: one row per finished item with dates and days, plus the current one as "in use since ...")
- A `/done` command, a spare-stock counter, cost per day, averages
- An allowed-items list or an items table
- Back-dating (`/new gas yesterday`), multi-item commands
- Reminders, an index on `Swap`

## Known limitations

- Days lasted means start to start. If there is a gap with no item before the next one starts, those days are counted.
- The first swap for an item has no duration. The first result appears at the second swap. The owner can insert the real earlier start date by hand in Prisma Studio (`telegramMessageId` left empty).
- Nothing is back-dated. Posting late makes the count late by the same amount. The owner can fix `swappedAt` in Prisma Studio.
- A typo (`gass`, `gas.`) creates a separate item. The "first record" reply is the alarm; editing the message fixes it.
- Two people posting the same swap on the same day get the same-day warning (or a 1-day gap across midnight). Cancel one by editing it to `cancel`.
- Deleting a Telegram message is invisible to bots, so it does not cancel a swap.

## Definition of done

- [ ] Step 0 report delivered, with no unresolved conflicts
- [ ] `Swap` model migrated; four separate commits
- [ ] All unit-test fixtures above pass exactly
- [ ] Manual verification 1 to 10 pass
- [ ] No changes to money tables or existing behaviour
- [ ] Final report: per-commit summary, test output, and anything that deviated from this plan
