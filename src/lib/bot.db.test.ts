import type { Update, UserFromGetMe } from "grammy/types";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { addGroup, resetDatabase } from "../test/db";
import { hashPassword } from "./auth/password";
import { createBot } from "./bot";
import { prisma } from "./prisma";
import { createRoomSetup } from "./rooms";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const APP_URL = "https://roomly.app";
const botInfo: UserFromGetMe = {
  id: 42,
  is_bot: true,
  first_name: "Roomly",
  username: "RoomlyBot",
  can_join_groups: true,
  can_read_all_group_messages: true,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};
const admin = { id: 1, is_bot: false, first_name: "Ram" };
const member = { id: 2, is_bot: false, first_name: "Sita" };
const ROOM_CHAT = -100111;

type Call = { method: string; payload: Record<string, unknown> };

/** A bot whose Telegram API calls are recorded instead of sent. */
function testBot() {
  const bot = createBot("123:test", { botInfo, appUrl: APP_URL });
  const calls: Call[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    if (method === "getChatMember") {
      const userId = (payload as { user_id: number }).user_id;
      const status = userId === admin.id ? "administrator" : "member";
      return { ok: true, result: { status, user: userId === admin.id ? admin : member } } as never;
    }
    return { ok: true, result: true } as never;
  });
  const replies = () => calls.filter((call) => call.method === "sendMessage").map((call) => call.payload.text);
  return { bot, calls, replies };
}

let nextId = 0;

function message(text: string, options: { chatId?: number; from?: typeof admin; private?: boolean } = {}): Update {
  const id = ++nextId;
  const chatId = options.chatId ?? ROOM_CHAT;
  const command = text.match(/^\/\S+/)?.[0];
  return {
    update_id: id,
    message: {
      message_id: id,
      date: 1_790_000_000,
      chat: options.private
        ? { id: 555, type: "private", first_name: "Ram" }
        : { id: chatId, type: "supergroup", title: "Room mates" },
      from: options.from ?? admin,
      text,
      entities: command ? [{ type: "bot_command", offset: 0, length: command.length }] : undefined,
    },
  } as Update;
}

async function linkedRoom(slug = "baneshwor-flat") {
  return addGroup(String(ROOM_CHAT), "0", { slug, passwordHash: await hashPassword("flat password") });
}

describe("bot: rooms", () => {
  it("stores nothing from a group that is not linked", async () => {
    const { bot, calls } = testBot();
    await bot.handleUpdate(message("200 milk"));
    expect(await prisma.expense.count()).toBe(0);
    expect(await prisma.group.count()).toBe(0);
    expect(calls).toEqual([]);
  });

  it("saves expenses into the linked room", async () => {
    const room = await linkedRoom();
    const { bot } = testBot();
    await bot.handleUpdate(message("200 milk"));
    expect(await prisma.expense.findMany({ select: { groupId: true, description: true } })).toEqual([
      { groupId: room.id, description: "milk" },
    ]);
  });

  it("links a group when an admin sends a setup code", async () => {
    const code = await createRoomSetup("baneshwor-flat", "flat password");
    const { bot, replies } = testBot();

    await bot.handleUpdate(message(`/start@RoomlyBot ${code}`));

    expect(await prisma.group.findUnique({ where: { telegramChatId: String(ROOM_CHAT) } })).toMatchObject({
      slug: "baneshwor-flat",
      name: "Room mates",
    });
    expect(replies()).toEqual([
      '✅ Roomly is connected. This group is the room "baneshwor-flat".\nLog in: https://roomly.app/login?room=baneshwor-flat\nSend expenses like: 200 milk. Type /help for more.',
    ]);
  });

  it("refuses a setup code from a member without using it up", async () => {
    const code = await createRoomSetup("baneshwor-flat", "flat password");
    const { bot, replies } = testBot();

    await bot.handleUpdate(message(`/start ${code}`, { from: member }));
    expect(replies()).toEqual([
      "Only a group admin can connect Roomly. If you post as an anonymous admin, turn that off and try again.",
    ]);
    expect(await prisma.group.count()).toBe(0);

    await bot.handleUpdate(message(`/start ${code}`, { from: admin }));
    expect(await prisma.group.count()).toBe(1);
  });

  it("points a private chat to the setup page", async () => {
    const { bot, replies } = testBot();
    await bot.handleUpdate(message("/start", { private: true }));
    expect(replies()).toEqual([
      "Hi! I track a room's shared expenses. Add me to your group and connect it here: https://roomly.app/setup",
    ]);
  });

  it("points an unlinked group to the setup page on /help, and ignores its chatter", async () => {
    const { bot, replies } = testBot();
    await bot.handleUpdate(message("/help"));
    await bot.handleUpdate(message("hello everyone"));
    expect(replies()).toEqual([
      "Hi! I track a room's shared expenses. Add me to your group and connect it here: https://roomly.app/setup",
    ]);
  });

  it("sends the room's login link on /dashboard", async () => {
    await linkedRoom();
    const { bot, replies } = testBot();
    await bot.handleUpdate(message("/dashboard"));
    expect(replies()).toEqual(['Dashboard for "baneshwor-flat": https://roomly.app/login?room=baneshwor-flat']);
  });

  it("follows the room when its group becomes a supergroup", async () => {
    const room = await linkedRoom();
    const { bot } = testBot();
    const migrated = message("");
    delete (migrated.message as { text?: string }).text;
    Object.assign(migrated.message!, { migrate_to_chat_id: -1009999 });

    await bot.handleUpdate(migrated);
    await bot.handleUpdate(message("200 milk", { chatId: -1009999 }));

    expect(await prisma.expense.findMany({ select: { groupId: true } })).toEqual([{ groupId: room.id }]);
  });

  it("removes an expense whose message is edited to cancel", async () => {
    const room = await linkedRoom();
    const { bot } = testBot();
    const sent = message("200 milk");
    await bot.handleUpdate(sent);
    expect(await prisma.expense.count({ where: { groupId: room.id } })).toBe(1);

    const edited = { ...sent.message!, text: "cancel", edit_date: 1_790_000_100 };
    await bot.handleUpdate({ update_id: ++nextId, edited_message: edited } as Update);

    expect(await prisma.expense.count({ where: { groupId: room.id } })).toBe(0);
  });

  it("keeps the room's name in step with the group title", async () => {
    const room = await linkedRoom();
    const { bot } = testBot();
    await bot.handleUpdate(message("200 milk"));
    expect((await prisma.group.findUniqueOrThrow({ where: { id: room.id } })).name).toBe("Room mates");
  });
});
