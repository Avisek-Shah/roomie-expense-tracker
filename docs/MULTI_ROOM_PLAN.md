# Multi-Room Roomly (Approach A: one shared bot) — Plan

## Context

Today Roomly serves **one** room, set up by hand in env: `ROOM_CHAT_ID` (which Telegram group), `ROOM_PASSWORD`
(dashboard password), plus the owner's `BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `SESSION_SECRET`. Nobody else can use
the app without editing the server's env.

Goal: **anyone** can open the site, create a room (room name + password), add the shared `@RoomlyBot` to their
Telegram group with one tap, and get a private dashboard. No BotFather, no chat ids, no secrets typed by users.

Good news from the code: the data layer is already multi-room. Every `Expense`, `Collection`, `Contribution`, `Swap`
has a `groupId`, every dashboard query filters by it (`src/lib/dashboard/prisma-source.ts`), and a DB test already
proves one group never reads another's rows. Only four spots assume a single room:

| Spot | Single-room assumption | Becomes |
|---|---|---|
| `src/app/api/telegram_webhook/route.ts:40` + `src/lib/room-chat.ts` | only `ROOM_CHAT_ID` may talk | any **linked** group (DB lookup) |
| `src/lib/dashboard/room.ts:23` | dashboard shows `ROOM_CHAT_ID`'s room | the room in the login cookie |
| `src/lib/auth/token.ts:15` | one `ROOM_PASSWORD` for all | a hashed password per room |
| `src/app/login/*` | password only | room name + password |

Decisions: **Approach A** (one shared bot), **room name + password** login, **open sign-up** (anyone can create a room).

---

## How it works (the big picture)

### Which values live where

| Value | Where | Who sets it |
|---|---|---|
| `DATABASE_URL`, `BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `SESSION_SECRET` | env (unchanged) | you, once |
| `APP_URL` (e.g. `https://roomly.app`), `BOT_USERNAME` (e.g. `RoomlyBot`) | env (**new**) | you, once |
| `ROOM_CHAT_ID`, `ROOM_PASSWORD` | **deleted** from env | — |
| room's chat id | `Group.telegramChatId` | discovered by the bot automatically |
| room name, password hash | `Group.slug`, `Group.passwordHash` | the room's admin, on `/setup` |

### Flow 1 — create a room

```
 Browser /setup                      Server                       Telegram group
 ─────────────────                   ──────                       ──────────────
 room name: baneshwor-flat  ──►  hash password (scrypt)
 password:  ********              make random code (24 bytes)
                                  store RoomSetup{sha256(code),
                                    name, passwordHash, +15 min}
 ◄── page shows button:
     t.me/RoomlyBot?startgroup=<code>
 user taps it, picks the group ──────────────────────────────►  bot is added; Telegram
                                                                sends "/start@RoomlyBot <code>"
                                  ◄──────── webhook ───────────
                                  1. sender is a group admin? (getChatMember)
                                  2. code valid, not expired? delete it (single use)
                                  3. create Group{chatId, slug, passwordHash}
                                  ──────── reply ─────────────►  "✅ Connected as baneshwor-flat.
                                                                 Dashboard: APP_URL/login?room=baneshwor-flat"
```

The **password never enters Telegram**; only a one-time, 15-minute code does. The **chat id is never typed**.
Being an **admin of the Telegram group** is the proof of ownership.

### Flow 2 — log in

`/login?room=baneshwor-flat` (name prefilled from the bot's link) → type password → server finds the room by name,
checks the scrypt hash, checks the lockout → sets a signed cookie holding `groupId + sessionVersion + issuedAt`.
`/dashboard` in the group re-sends the link anytime.

### Flow 3 — forgot / change password (same page, no extra UI)

An admin opens `/setup` again with the **same room name** and a new password, and sends the code in the same group.
The bot sees "this group is already `baneshwor-flat`" → replaces the hash and bumps `sessionVersion`, which logs
everyone out. One page + one bot handler serve create, reset, and claiming your current room.

### What the bot decides on `/start <code>` (from a group admin)

| This chat is… | Name in the code is… | Result |
|---|---|---|
| not known | free | **created** — new Group |
| not known | taken by another room | **nameTaken** — "pick another name" |
| known, no name yet (your current room today) | free | **claimed** — name + password set, history kept |
| known as the same name | — | **reset** — new password, everyone logged out |
| known as a different name | — | **otherRoom** — "this group is already `<name>`" |
| code unknown / used / expired | — | **expired** — "make a new link at APP_URL/setup" |

Non-admins are refused *before* the code is used, so they can't burn it.

### Flow 4 — group upgrades to supergroup

Telegram changes the chat id and sends a service message with `migrate_to_chat_id` (old chat) /
`migrate_from_chat_id` (new chat). The bot moves `Group.telegramChatId` to the new id, so the room keeps working
and keeps its history. (Promoting the bot to admin can trigger this, so it's common.)

---

## Security design

1. **Tenant isolation.** `groupId` comes from only two trusted places: the signed cookie (web) and the chat lookup
   (bot). Never from a URL, form field, or query param. Existing test "never reads another group's rows" stays; add a
   session-level one.
2. **Passwords:** `crypto.scrypt` with a random 16-byte salt, stored as `scrypt$<salt>$<hash>`, compared with
   `timingSafeEqual`. Min 8 characters. Never logged. No new dependency.
3. **Setup codes:** 24 random bytes (base64url, fits Telegram's 64-char `start` limit). DB stores only `sha256(code)`,
   so a DB leak exposes no live code. 15-minute expiry, single use (`DELETE … RETURNING`), admin-only.
4. **Cookie:** `groupId.version.issuedAt.mac`, HMAC-SHA256 with `SESSION_SECRET`; httpOnly, Secure, SameSite=Lax,
   90 days (unchanged). The proxy checks only the signature (no DB). The data layer checks `sessionVersion`, so a
   password reset ends old sessions. The password is no longer part of the MAC, so a stolen cookie reveals nothing.
5. **Login throttle (per room, in Postgres, no Redis):** 10 wrong passwords → room login blocked for 15 minutes.
   Same error text for unknown room and wrong password.
6. **Webhook:** secret header check stays (fails closed). Updates from unlinked chats and private chats are dropped
   before touching data, so strangers adding the public bot to random groups can't fill the DB. The
   "Ignoring update from chat …" log is removed (it existed to find `ROOM_CHAT_ID`; with a public bot it's log spam).
7. **CSRF:** Next server actions already check the request origin.
8. **Accepted (KISS):** room names are not secret (like usernames); `/setup` relies on the host's firewall for
   request flooding.

## Scalability notes

- One bot, one webhook, stateless handlers: works the same for 1 or 10,000 rooms.
- Per bot update: one unique-index lookup by `telegramChatId`. It **replaces** today's `Group` upsert, so DB work per
  message goes down (a read instead of a write).
- Per page view: HMAC check in the proxy (CPU only) + one primary-key lookup, which **replaces** today's
  `findRoomGroup(chatId)`. No added queries.
- All per-room queries already filter by `groupId`, and every composite unique index starts with `groupId`, so
  queries stay fast as rooms grow. No new indexes needed.
- scrypt costs ~50 ms, but only at login and setup, never per request.
- When you deploy: use a **pooled** Postgres URL (Neon/Supabase pooler or PgBouncer), since serverless opens many
  connections. Telegram limits (≈20 msgs/min per group, 30/s overall) are far above what reply-on-command needs.

## KISS choices (and what's left out on purpose)

- One `/setup` page and one bot handler cover create + reset + claim. No settings page, no email, no accounts.
- Lockout and setup codes live in Postgres: no Redis, no cron (expired codes are deleted whenever a new one is made).
- `APP_URL` and `BOT_USERNAME` in env instead of runtime `getMe` calls.
- **Not in this plan:** logout/switch-room button, deleting a room, Telegram login, per-room bots, a web
  "change password" form, one person seeing several rooms at once.

---

## Implementation

Work on a new branch `feat/multi-room` after the current BS-date work is committed. TDD per task; one commit per task.

### Task 0 — Plan doc
Copy this plan to `docs/MULTI_ROOM_PLAN.md` (matches the existing `docs/*_PLAN.md` habit).

### Task 1 — Schema
`src/prisma/schema.prisma`:
- `Group` gains: `slug String? @unique` (room name people type at login; null until claimed), `passwordHash String?`,
  `sessionVersion Int @default(1)`, `failedLogins Int @default(0)`, `loginBlockedUntil DateTime?`.
- New `RoomSetup { id, codeHash String @unique, slug String, passwordHash String, expiresAt DateTime }`.
- Migration `add_rooms` via `prisma migrate dev --name add_rooms`.
- `src/test/db.ts`: add `"RoomSetup"` to the `TRUNCATE`; `addGroup` takes optional `slug`/`passwordHash`.

### Task 2 — Password hashing
New `src/lib/auth/password.ts`: `hashPassword(pw)`, `verifyPassword(pw, stored)`. Reuses the `timingSafeEqual`
approach of `sameText()` in `src/lib/auth/token.ts`.
Tests: round-trip, wrong password, different salts per hash, malformed stored value → false.

### Task 3 — Session token v2
- `src/lib/auth/token.ts`: replace `authConfig()` (needs `ROOM_PASSWORD`) with `sessionKey(env)` (only
  `SESSION_SECRET`, 32+ chars). `signSession({ groupId, version }, issuedAtMs, key)` and
  `verifySession(token, key, nowMs)` → `{ groupId, version } | null`. Keep `safeNextPath`, clock-skew and 90-day rules.
  Remove `passwordMatches` (moves to Task 2).
- `src/lib/auth/session.ts`: `readSession()`, `startSession(group)`, `requireRoom()` → loads the Group by id and
  redirects to `/login` if it's missing or `sessionVersion` differs.
- `src/proxy.ts`: use `sessionKey`; add `setup` to the public matcher.
- Tests (`token.test.ts`): tampered groupId/version fails, old-format cookie fails, expiry and skew still work.

### Task 4 — Rooms library (the core; pure logic + DB)
New `src/lib/rooms.ts`:
- `parseRoomName(input)`: trim, lowercase, spaces → `-`; valid = `^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$`.
- `createRoomSetup(name, password, now)` → `{ code }`. Deletes expired setups and stores the hashed code.
- `roomNameTaken(name)`, a soft warning for the setup page.
- `linkRoom(chat, code, now)` → `created | claimed | reset | nameTaken | otherRoom | expired`. Use one interactive
  transaction (delete setup + create/update Group) so a failed write never burns the code.
- `logInToRoom(name, password, now)` → `{ ok, groupId, version } | wrong | blocked`, including the lockout.
- `findLinkedGroup(telegramChatId)` and `moveChat(oldChatId, newChatId)`.

New `src/lib/rooms.db.test.ts`: every row of the decision table above, single-use code, expiry, lockout after 10,
success resets failures, reset bumps `sessionVersion`, `moveChat` keeps the group's rows.
Unit test `parseRoomName` in `src/lib/rooms.test.ts`, pure with no Prisma import (keep the DB parts testable in
`*.db.test.ts` only, or split the pure helpers into `src/lib/room-name.ts`).

### Task 5 — Dashboard reads the session's room
`src/lib/dashboard/room.ts`: `roomSource()` = `prismaSource(await requireRoom())`. Remove `ROOM_CHAT_ID`,
`findRoomGroup`, and the now-unreachable `EMPTY_ROOM`. `dashboardSource()` in `src/lib/dashboard/source.ts` is unchanged.
DB test: a session for room A + data in room B → only A's data.

### Task 6 — Login page
`src/app/login/{page,login-form,actions}.tsx`: add a "Room name" field, prefilled from `?room=`, plus a link to
`/setup` ("New room? Set it up"). `logIn` calls `logInToRoom` and shows "Wrong room name or password." or
"Too many tries. Wait 15 minutes.". Only skip the form when a session exists *and* no `?room=` is given.
Reuse the existing `Field`/`Input`/`Button`/`Spinner` pattern from `login-form.tsx`.

### Task 7 — Setup page
New `src/app/setup/{page,setup-form,actions}.tsx` (same Card layout as `/login`):
1. Form: room name, password, confirm password. If the name is taken, show a soft note: "This room exists. Continue
   only to reset its password, from its own group."
2. On submit (server action → `createRoomSetup`), show:
   - a big button `https://t.me/${BOT_USERNAME}?startgroup=${code}` ("Add Roomly to your group");
   - fallback, copyable: `/start@RoomlyBot <code>` ("bot already in the group? send this there");
   - "You must be a group admin. This link works for 15 minutes."

### Task 8 — Bot
`src/app/api/telegram_webhook/route.ts`, in this order:
1. **Migration** handlers (`message:migrate_to_chat_id`, `message:migrate_from_chat_id`) → `moveChat`. These run
   before the guard.
2. **`/start`** before the guard:
   - private chat or no code → setup hint with `APP_URL/setup`;
   - group → admin check via `ctx.getChatMember(ctx.from.id)`, then `linkRoom`, then reply per result.
   - Anonymous admins appear as a bot, so the "admins only" reply says to turn anonymity off.
3. **Guard** replaces `isRoomChat`: `findLinkedGroup(chat.id)`, or stop silently. Set `ctx.roomId` (grammY context
   flavor `Context & { roomId: string }`). Refresh `Group.name` only when the title changed.
4. **`/dashboard`** → `APP_URL/login?room=<slug>`.
5. Existing handlers use `ctx.roomId`:
   - `upsertParticipants` shrinks to `upsertUser(from)`;
   - `removeEditedPayment`, `removeEditedSwap`, and the edit "ignore" branch filter by `groupId` instead of
     `group.telegramChatId`.
- Delete `src/lib/room-chat.ts` and its test.
- `src/lib/messages.ts` and its test: new texts for the 6 link results, the setup hint, admins-only, and the dashboard
  link. Add `/dashboard` to `HELP_TEXT`.
- Wrap guard DB errors in try/catch and log them. Never rethrow (same rule as the existing handlers, to avoid
  Telegram retry storms).

### Task 9 — Env and setup docs
- `.env.example`: remove `ROOM_CHAT_ID` and `ROOM_PASSWORD`; add `APP_URL` and `BOT_USERNAME` with one-line comments.
  The user fills `.env` (never written by Claude).
- `scripts/set-webhook.mts` is unchanged: migration events arrive as `message` updates, which are already allowed.
- BotFather (you, once): `/setjoingroups` Enable, `/setprivacy` Disable (already off), `/setcommands` with
  help, dashboard, collect, paid, new.

### Task 10 — Claim your current room
After deploy, open `/setup` and choose a name and password. Send the code in your **existing** group as admin →
**claimed**. All history is kept, because that `Group` row already exists.

## Risks to check during build

- **Supergroup message ids:** after a migration, new message ids could overlap old ones in the same `groupId`. Then
  `skipDuplicates` would silently drop a new expense. Check with a real test group in the e2e step. If overlap
  happens, follow up by adding the chat id to the unique keys (out of scope here).
- **Redelivered `/start`:** the code is already used, so the bot replies "expired". This is harmless but noisy;
  accepted.
- **Old cookies:** the cookie format changes, so everyone logs in once after deploy.
- **Deep link check:** confirm `?startgroup=` really sends `/start@Bot <code>` in the group. The copyable fallback
  covers it if not.

## Global constraints

- Read the Next 16 docs before coding (AGENTS.md):
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (Proxy runs on Node by
    default);
  - `02-guides/server-actions.md` and `02-guides/data-security.md`.
- Comments per CLAUDE.md: few, one short line, WHY only.
- No new npm dependencies (scrypt, randomBytes, and createHash are in `node:crypto`).
- `npm test` and `npm run test:db` pass before each commit; commit with the `commit` skill.

## Verification

1. `npm test`, `npm run test:db`, `npm run lint`, `npm run build`: all green.
2. End-to-end with a real test bot and two test groups (tunnel + `npm run webhook:set -- https://<tunnel>`):
   - Room A: `/setup` → tap the button → pick group A → bot says "Connected" with a login link → log in → send
     `200 milk` → 👍 → it shows on the dashboard.
   - Room B in group B: its dashboard shows none of A's data. A's cookie can't see B's data.
   - A non-admin sends a valid code → refused, and the code still works for an admin.
   - Wait 15 minutes, or reuse a code → "expired".
   - Reset A's password via `/setup` → A's old browser session is sent to `/login`.
   - 10 wrong passwords → "Too many tries".
   - Messages in an unlinked group and in a private chat → nothing stored.
   - Upgrade group A to a supergroup (e.g. toggle chat history visibility) → `200 milk` still saves into room A.
     Watch for message-id overlap.
3. Claim your real room (Task 10) and confirm the old data appears on the dashboard.
