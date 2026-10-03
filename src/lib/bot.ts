import { Bot, Composer, type BotConfig, type Context } from "grammy";
import type { Chat, User } from "grammy/types";

import { Prisma } from "../generated/prisma/client";
import { bsMonthOf } from "./bs";
import { pickCollection } from "./collections";
import {
  ADMINS_ONLY_TEXT,
  COLLECT_FORMAT,
  COLLECTION_EDIT_TEXT,
  formatCollectionCreated,
  formatCollectionExists,
  formatCollectionNotCreated,
  formatCommandReject,
  formatDashboardLink,
  formatEditNotApplied,
  formatEditReject,
  formatLinkResult,
  formatPaymentRemoved,
  formatPaymentStatus,
  formatPaymentUpdated,
  formatRemoved,
  formatReject,
  formatSetupHint,
  formatSwapHint,
  formatSwapRemoved,
  formatSwapSaved,
  formatSwapUpdated,
  formatUnknownCollection,
  formatUpdated,
  HELP_TEXT,
  PAID_FORMAT,
  SAVED_FALLBACK_TEXT,
} from "./messages";
import { type Command, extractCommand, parseCommandArgs } from "./parseCommand";
import { parseMessage, type ParsedItem } from "./parseMessage";
import { prisma } from "./prisma";
import { findLinkedGroup, linkRoom, moveChat } from "./rooms";
import { parseSwapArgs } from "./swaps";

type LinkedRoom = NonNullable<Awaited<ReturnType<typeof findLinkedGroup>>>;
// `room` is set by the room check, so only handlers after it may read it
type BotContext = Context & { appUrl: string; room: LinkedRoom };

const updates = new Composer<BotContext>();

// Telegram gives a group a new chat id when it becomes a supergroup
updates.on("message:migrate_to_chat_id", async (ctx) => {
  await moveRoom(String(ctx.chat.id), String(ctx.msg.migrate_to_chat_id));
});

updates.on("message:migrate_from_chat_id", async (ctx) => {
  await moveRoom(String(ctx.msg.migrate_from_chat_id), String(ctx.chat.id));
});

// Before the room check, because this is how a group becomes a room
updates.command("start", async (ctx, next) => {
  const code = ctx.match.trim();
  if (!code || (ctx.chat.type !== "group" && ctx.chat.type !== "supergroup")) return next();

  try {
    if (!ctx.from || ctx.from.is_bot || !(await isGroupAdmin(ctx, ctx.from))) {
      await replySafely(ctx, ADMINS_ONLY_TEXT);
      return;
    }
    const result = await linkRoom(ctx.chat, code);
    await replySafely(ctx, formatLinkResult(result, ctx.appUrl));
  } catch (error) {
    console.error("Failed to link room:", error);
  }
});

// Runs before the room handlers, so other chats never reach the database
updates.use(async (ctx, next) => {
  const chat = ctx.chat;
  if (!chat) return;

  let room: LinkedRoom | null = null;
  try {
    room = chat.type === "private" ? null : await findLinkedGroup(String(chat.id));
    if (room && "title" in chat && chat.title !== room.name) {
      await prisma.group.update({ where: { id: room.id }, data: { name: chat.title } });
    }
  } catch (error) {
    console.error("Failed to find room:", error);
    return;
  }

  if (room) {
    ctx.room = room;
    return next();
  }
  // Commands only, so an unlinked group's chatter gets no replies
  if (ctx.hasCommand(["start", "help"])) await replySafely(ctx, formatSetupHint(ctx.appUrl));
});

async function moveRoom(oldChatId: string, newChatId: string): Promise<void> {
  try {
    await moveChat(oldChatId, newChatId);
  } catch (error) {
    console.error("Failed to move room to its new chat:", error);
  }
}

const ADMIN_STATUSES = new Set(["creator", "administrator"]);

async function isGroupAdmin(ctx: Context, from: User): Promise<boolean> {
  const member = await ctx.getChatMember(from.id);
  return ADMIN_STATUSES.has(member.status);
}

type RoomChat = Chat.GroupChat | Chat.SupergroupChat;
type RoomSender = { chat: RoomChat; from: User };

/**
 * Only real people writing in the shared room count. A private chat with the
 * bot would otherwise create a Group row for a chat that is not a room.
 */
function roomSenderOf(ctx: Context): RoomSender | null {
  const chat = ctx.chat;
  if (!chat || (chat.type !== "group" && chat.type !== "supergroup")) return null;
  if (!ctx.from || ctx.from.is_bot) return null;
  return { chat, from: ctx.from };
}

/**
 * Replies to the message we are handling. A failed reply must never bubble up:
 * a non-200 response makes Telegram retry the same update indefinitely.
 */
async function replySafely(ctx: Context, text: string): Promise<void> {
  try {
    const replyTo = ctx.msg?.message_id;
    await ctx.reply(
      text,
      replyTo ? { reply_parameters: { message_id: replyTo } } : undefined,
    );
  } catch (error) {
    console.error("Failed to reply:", error);
  }
}

/**
 * Confirms a save with 👍. Telegram allows only a fixed set of reaction emoji
 * and a group can disable reactions, so fall back to a short reply.
 */
async function confirmSaved(ctx: Context): Promise<void> {
  try {
    await ctx.react("👍");
    return;
  } catch (error) {
    console.error("Failed to react:", error);
  }

  await replySafely(ctx, SAVED_FALLBACK_TEXT);
}

function displayNameOf(from: User): string {
  return [from.first_name, from.last_name].filter(Boolean).join(" ");
}

/** Creates the User row if new, and refreshes names people change. */
async function upsertUser(from: User): Promise<string> {
  const telegramUserId = String(from.id);
  const displayName = displayNameOf(from);
  const username = from.username ?? null;

  const user = await prisma.user.upsert({
    where: { telegramUserId },
    create: { telegramUserId, username, displayName },
    update: { username, displayName },
  });
  return user.id;
}

type ExpenseContext = {
  userId: string;
  groupId: string;
  telegramMessageId: bigint;
  createdAt: Date;
};

/** Shapes parsed items into Expense rows. `amount` stays a string for Decimal. */
function toExpenseRows(items: ParsedItem[], context: ExpenseContext) {
  return items.map((item) => ({
    amount: item.amount,
    description: item.description,
    itemIndex: item.index,
    ...context,
  }));
}

async function findPaymentCollection(
  groupId: string,
  userId: string,
  label: string,
  month: string,
  replacingMessageId?: bigint,
) {
  const collections = await prisma.collection.findMany({
    where: { groupId, label },
    include: {
      contributions: { where: { userId }, select: { amount: true, telegramMessageId: true } },
    },
  });

  const standings = collections.map(({ contributions, ...collection }) => ({
    ...collection,
    paid: contributions
      // An edited message's old payment is being replaced, so it must not count.
      .filter((contribution) => contribution.telegramMessageId !== replacingMessageId)
      .reduce((total, contribution) => total.plus(contribution.amount), new Prisma.Decimal(0)),
  }));
  return { collection: pickCollection(standings, month), labelExists: standings.length > 0 };
}

async function noCollectionReply(groupId: string, label: string, month: string, labelExists: boolean) {
  if (labelExists) return formatCollectionNotCreated(label, month);
  const monthCollections = await prisma.collection.findMany({
    where: { groupId, month },
    orderBy: { createdAt: "asc" },
  });
  return formatUnknownCollection(label, month, monthCollections);
}

async function swapSavedReply(groupId: string, item: string, swappedAt: Date) {
  const swaps = await prisma.swap.findMany({
    where: { groupId, item, swappedAt: { lte: swappedAt } },
    orderBy: { swappedAt: "asc" },
    select: { swappedAt: true },
  });
  return formatSwapSaved(item, swaps.map((swap) => swap.swappedAt));
}

// Registered before the text handler so `/help` never reaches the parser.
updates.command("help", async (ctx) => {
  await replySafely(ctx, HELP_TEXT);
});

updates.command("dashboard", async (ctx) => {
  await replySafely(ctx, formatDashboardLink(ctx.room.slug, ctx.appUrl));
});

updates.command("collect", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const args = parseCommandArgs(ctx.match);
  if (!args.ok) {
    await replySafely(ctx, formatCommandReject(args.reason, COLLECT_FORMAT));
    return;
  }

  try {
    const groupId = ctx.room.id;
    const telegramMessageId = BigInt(ctx.msg.message_id);
    // The send time, so a redelivered message lands in the right month.
    const month = bsMonthOf(new Date(ctx.msg.date * 1000));

    const [created] = await prisma.collection.createManyAndReturn({
      data: [
        { groupId, label: args.label, month, amountPerPerson: args.amount, telegramMessageId },
      ],
      skipDuplicates: true,
    });
    if (created) {
      await replySafely(ctx, formatCollectionCreated(created));
      return;
    }

    // Never change an existing collection: everyone's dues depend on it.
    const existing = await prisma.collection.findUniqueOrThrow({
      where: { groupId_month_label: { groupId, month, label: args.label } },
    });
    // This very message created it before: a redelivery, already answered.
    if (existing.telegramMessageId === telegramMessageId) return;
    await replySafely(ctx, formatCollectionExists(existing));
  } catch (error) {
    // Never rethrow: a DB hiccup must not trigger a Telegram retry storm.
    console.error("Failed to create collection:", error);
  }
});

updates.command("paid", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const args = parseCommandArgs(ctx.match);
  if (!args.ok) {
    await replySafely(ctx, formatCommandReject(args.reason, PAID_FORMAT));
    return;
  }

  try {
    const userId = await upsertUser(sender.from);
    const groupId = ctx.room.id;
    const paidAt = new Date(ctx.msg.date * 1000);
    const month = bsMonthOf(paidAt);

    const { collection, labelExists } = await findPaymentCollection(groupId, userId, args.label, month);
    if (!collection) {
      await replySafely(ctx, await noCollectionReply(groupId, args.label, month, labelExists));
      return;
    }

    const { count } = await prisma.contribution.createMany({
      data: [
        {
          groupId,
          collectionId: collection.id,
          userId,
          amount: args.amount,
          paidAt,
          telegramMessageId: BigInt(ctx.msg.message_id),
        },
      ],
      skipDuplicates: true,
    });
    // A redelivered message: already saved and answered once.
    if (count === 0) return;

    const paid = collection.paid.plus(args.amount);
    await replySafely(ctx, formatPaymentStatus(displayNameOf(sender.from), collection, paid));
  } catch (error) {
    console.error("Failed to record payment:", error);
  }
});

updates.command("new", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const args = parseSwapArgs(ctx.match);
  if (!args.ok) {
    await replySafely(ctx, formatSwapHint(args.reason));
    return;
  }

  try {
    const userId = await upsertUser(sender.from);
    const groupId = ctx.room.id;
    // The send time: the day the fresh one went into use.
    const swappedAt = new Date(ctx.msg.date * 1000);

    const { count } = await prisma.swap.createMany({
      data: [
        {
          item: args.item,
          swappedAt,
          telegramMessageId: BigInt(ctx.msg.message_id),
          groupId,
          userId,
        },
      ],
      skipDuplicates: true,
    });
    // A redelivered message: already saved and answered once.
    if (count === 0) return;

    await replySafely(ctx, await swapSavedReply(groupId, args.item, swappedAt));
  } catch (error) {
    console.error("Failed to record swap:", error);
  }
});

updates.on("message:text", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const result = parseMessage(ctx.message.text);
  if (result.kind === "ignore") return;

  if (result.kind === "reject") {
    await replySafely(ctx, formatReject(result.problems));
    return;
  }

  try {
    const userId = await upsertUser(sender.from);
    const groupId = ctx.room.id;

    const saved = await prisma.expense.createMany({
      data: toExpenseRows(result.items, {
        userId,
        groupId,
        telegramMessageId: BigInt(ctx.message.message_id),
        // Bucket the expense by when the message was sent, not when we
        // processed it, so replayed updates land in the right month.
        createdAt: new Date(ctx.message.date * 1000),
      }),
      // A redelivered message produces the same (groupId, telegramMessageId,
      // itemIndex) keys, so the database skips them. This is what used to be a
      // P2002 try/catch, now handled in one call for all items at once.
      skipDuplicates: true,
    });

    console.log(`Saved ${saved.count} expense(s) from message ${ctx.message.message_id}`);
  } catch (error) {
    // Never rethrow: a DB hiccup must not trigger a Telegram retry storm.
    console.error("Failed to save expenses:", error);
    return;
  }

  await confirmSaved(ctx);
});

// Saved payments mirror the edited text too: replaced, kept, or removed.
async function mirrorPaymentEdit(
  ctx: BotContext,
  sender: RoomSender,
  message: { message_id: number; date: number },
  command: Command | null,
) {
  const telegramMessageId = BigInt(message.message_id);

  try {
    if (command?.name !== "paid") {
      await removeEditedPayment(ctx, ctx.room.id, telegramMessageId);
      return;
    }

    const args = parseCommandArgs(command.args);
    if (!args.ok) {
      await replySafely(ctx, formatEditNotApplied(formatCommandReject(args.reason, PAID_FORMAT)));
      return;
    }

    const userId = await upsertUser(sender.from);
    const groupId = ctx.room.id;
    // The original send time, never edit_date, as for expenses.
    const paidAt = new Date(message.date * 1000);
    const month = bsMonthOf(paidAt);
    const { collection, labelExists } = await findPaymentCollection(
      groupId,
      userId,
      args.label,
      month,
      telegramMessageId,
    );
    if (!collection) {
      const reply = await noCollectionReply(groupId, args.label, month, labelExists);
      await replySafely(ctx, formatEditNotApplied(reply));
      return;
    }

    // One transaction, so the message is never left without its payment.
    await prisma.$transaction([
      prisma.contribution.deleteMany({ where: { groupId, telegramMessageId } }),
      prisma.contribution.create({
        data: {
          groupId,
          collectionId: collection.id,
          userId,
          amount: args.amount,
          paidAt,
          telegramMessageId,
        },
      }),
    ]);

    const paid = collection.paid.plus(args.amount);
    await replySafely(ctx, formatPaymentUpdated(displayNameOf(sender.from), collection, paid));
  } catch (error) {
    console.error("Failed to apply payment edit:", error);
  }
}

async function removeEditedPayment(ctx: Context, groupId: string, telegramMessageId: bigint) {
  const payment = await prisma.contribution.findFirst({
    where: { telegramMessageId, groupId },
    include: { collection: true },
  });
  if (!payment) return;

  await prisma.contribution.delete({ where: { id: payment.id } });
  await replySafely(ctx, formatPaymentRemoved(payment.amount, payment.collection.label));
}

// A saved swap mirrors the edited text too, like a payment.
async function mirrorSwapEdit(
  ctx: BotContext,
  sender: RoomSender,
  message: { message_id: number; date: number },
  command: Command | null,
) {
  const telegramMessageId = BigInt(message.message_id);

  try {
    if (command?.name !== "new") {
      await removeEditedSwap(ctx, ctx.room.id, telegramMessageId);
      return;
    }

    const args = parseSwapArgs(command.args);
    if (!args.ok) {
      await replySafely(ctx, formatEditNotApplied(formatSwapHint(args.reason)));
      return;
    }

    const userId = await upsertUser(sender.from);
    const groupId = ctx.room.id;
    const swap = await prisma.swap.upsert({
      where: { groupId_telegramMessageId: { groupId, telegramMessageId } },
      // Only the item: the owner may have fixed swappedAt by hand.
      update: { item: args.item },
      // The original send time, never edit_date, as for payments.
      create: {
        item: args.item,
        swappedAt: new Date(message.date * 1000),
        telegramMessageId,
        groupId,
        userId,
      },
    });

    const reply = await swapSavedReply(groupId, swap.item, swap.swappedAt);
    await replySafely(ctx, formatSwapUpdated(reply));
  } catch (error) {
    console.error("Failed to apply swap edit:", error);
  }
}

async function removeEditedSwap(ctx: Context, groupId: string, telegramMessageId: bigint) {
  const swap = await prisma.swap.findFirst({
    where: { telegramMessageId, groupId },
  });
  if (!swap) return;

  await prisma.swap.delete({ where: { id: swap.id } });
  await replySafely(ctx, formatSwapRemoved(swap.item));
}

/**
 * Telegram sends an edit as its own update. The saved items always mirror the
 * current text of the message, so an edit replaces, removes, or keeps them.
 */
updates.on("edited_message:text", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const message = ctx.editedMessage;
  const telegramMessageId = BigInt(message.message_id);

  const command = extractCommand(message.text);
  if (command?.name === "collect") await replySafely(ctx, COLLECTION_EDIT_TEXT);
  await mirrorPaymentEdit(ctx, sender, message, command);
  await mirrorSwapEdit(ctx, sender, message, command);

  // A command reads as "ignore" here, so it only clears expenses it no longer holds.
  const result = parseMessage(message.text);

  if (result.kind === "reject") {
    await replySafely(ctx, formatEditReject(result.problems));
    return;
  }

  try {
    if (result.kind === "ignore") {
      // The message no longer reads as an expense, for example it was edited
      // to "cancel". Deleting the Telegram message itself is invisible to us,
      // so editing it is the only way to take an expense back.
      const removed = await prisma.expense.deleteMany({
        where: { groupId: ctx.room.id, telegramMessageId },
      });
      if (removed.count > 0) await replySafely(ctx, formatRemoved(removed.count));
      return;
    }

    const userId = await upsertUser(sender.from);
    const groupId = ctx.room.id;
    const rows = toExpenseRows(result.items, {
      userId,
      groupId,
      telegramMessageId,
      // The original send time, never edit_date: editing a typo must not move
      // the expense into a later month.
      createdAt: new Date(message.date * 1000),
    });

    // One transaction, so the message is never left without its expenses.
    await prisma.$transaction([
      prisma.expense.deleteMany({ where: { groupId, telegramMessageId } }),
      prisma.expense.createMany({ data: rows }),
    ]);

    console.log(`Updated message ${message.message_id} to ${rows.length} expense(s)`);
    await replySafely(ctx, formatUpdated(result.items));
  } catch (error) {
    console.error("Failed to apply edit:", error);
  }
});

type RoomlyBotConfig = BotConfig<BotContext> & { appUrl: string };

export function createBot(token: string, { appUrl, ...config }: RoomlyBotConfig) {
  const bot = new Bot<BotContext>(token, config);
  bot.use((ctx, next) => {
    ctx.appUrl = appUrl;
    return next();
  });
  bot.use(updates);
  return bot;
}
