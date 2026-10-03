import { Bot, webhookCallback, type Context } from "grammy";
import type { Chat, User } from "grammy/types";

import { Prisma } from "@/generated/prisma/client";
import { bsMonthOf } from "@/lib/bs";
import { pickCollection } from "@/lib/collections";
import {
  COLLECT_FORMAT,
  COLLECTION_EDIT_TEXT,
  formatCollectionCreated,
  formatCollectionExists,
  formatCollectionNotCreated,
  formatCommandReject,
  formatEditNotApplied,
  formatEditReject,
  formatPaymentRemoved,
  formatPaymentStatus,
  formatPaymentUpdated,
  formatRemoved,
  formatReject,
  formatSwapHint,
  formatSwapRemoved,
  formatSwapSaved,
  formatSwapUpdated,
  formatUnknownCollection,
  formatUpdated,
  HELP_TEXT,
  PAID_FORMAT,
  SAVED_FALLBACK_TEXT,
} from "@/lib/messages";
import { type Command, extractCommand, parseCommandArgs } from "@/lib/parseCommand";
import { parseMessage, type ParsedItem } from "@/lib/parseMessage";
import { prisma } from "@/lib/prisma";
import { isRoomChat } from "@/lib/room-chat";
import { parseSwapArgs } from "@/lib/swaps";

const bot = new Bot(process.env.BOT_TOKEN!);

// Runs before every handler, so other chats never reach the database
bot.use(async (ctx, next) => {
  if (isRoomChat(ctx.chat?.id, process.env.ROOM_CHAT_ID)) return next();
  // Logged so the owner can find the room's chat id at setup
  console.warn(`Ignoring update from chat ${ctx.chat?.id ?? "unknown"}`);
});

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

/**
 * Creates the User and Group rows if they are new, and refreshes the fields
 * people change: members rename themselves and groups get renamed.
 */
async function upsertParticipants(chat: RoomChat, from: User) {
  const telegramUserId = String(from.id);
  const telegramChatId = String(chat.id);
  const displayName = displayNameOf(from);
  const username = from.username ?? null;
  const groupName = chat.title ?? null;

  const user = await prisma.user.upsert({
    where: { telegramUserId },
    create: { telegramUserId, username, displayName },
    update: { username, displayName },
  });

  const group = await prisma.group.upsert({
    where: { telegramChatId },
    create: { telegramChatId, name: groupName },
    update: { name: groupName },
  });

  return { userId: user.id, groupId: group.id };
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
bot.command("help", async (ctx) => {
  await replySafely(ctx, HELP_TEXT);
});

bot.command("collect", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const args = parseCommandArgs(ctx.match);
  if (!args.ok) {
    await replySafely(ctx, formatCommandReject(args.reason, COLLECT_FORMAT));
    return;
  }

  try {
    const { groupId } = await upsertParticipants(sender.chat, sender.from);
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

bot.command("paid", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const args = parseCommandArgs(ctx.match);
  if (!args.ok) {
    await replySafely(ctx, formatCommandReject(args.reason, PAID_FORMAT));
    return;
  }

  try {
    const { userId, groupId } = await upsertParticipants(sender.chat, sender.from);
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

bot.command("new", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const args = parseSwapArgs(ctx.match);
  if (!args.ok) {
    await replySafely(ctx, formatSwapHint(args.reason));
    return;
  }

  try {
    const { userId, groupId } = await upsertParticipants(sender.chat, sender.from);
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

bot.on("message:text", async (ctx) => {
  const sender = roomSenderOf(ctx);
  if (!sender) return;

  const result = parseMessage(ctx.message.text);
  if (result.kind === "ignore") return;

  if (result.kind === "reject") {
    await replySafely(ctx, formatReject(result.problems));
    return;
  }

  try {
    const { userId, groupId } = await upsertParticipants(sender.chat, sender.from);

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
  ctx: Context,
  sender: RoomSender,
  message: { message_id: number; date: number },
  command: Command | null,
) {
  const telegramMessageId = BigInt(message.message_id);

  try {
    if (command?.name !== "paid") {
      await removeEditedPayment(ctx, sender.chat, telegramMessageId);
      return;
    }

    const args = parseCommandArgs(command.args);
    if (!args.ok) {
      await replySafely(ctx, formatEditNotApplied(formatCommandReject(args.reason, PAID_FORMAT)));
      return;
    }

    const { userId, groupId } = await upsertParticipants(sender.chat, sender.from);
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

async function removeEditedPayment(ctx: Context, chat: RoomChat, telegramMessageId: bigint) {
  const payment = await prisma.contribution.findFirst({
    where: { telegramMessageId, group: { telegramChatId: String(chat.id) } },
    include: { collection: true },
  });
  if (!payment) return;

  await prisma.contribution.delete({ where: { id: payment.id } });
  await replySafely(ctx, formatPaymentRemoved(payment.amount, payment.collection.label));
}

// A saved swap mirrors the edited text too, like a payment.
async function mirrorSwapEdit(
  ctx: Context,
  sender: RoomSender,
  message: { message_id: number; date: number },
  command: Command | null,
) {
  const telegramMessageId = BigInt(message.message_id);

  try {
    if (command?.name !== "new") {
      await removeEditedSwap(ctx, sender.chat, telegramMessageId);
      return;
    }

    const args = parseSwapArgs(command.args);
    if (!args.ok) {
      await replySafely(ctx, formatEditNotApplied(formatSwapHint(args.reason)));
      return;
    }

    const { userId, groupId } = await upsertParticipants(sender.chat, sender.from);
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

async function removeEditedSwap(ctx: Context, chat: RoomChat, telegramMessageId: bigint) {
  const swap = await prisma.swap.findFirst({
    where: { telegramMessageId, group: { telegramChatId: String(chat.id) } },
  });
  if (!swap) return;

  await prisma.swap.delete({ where: { id: swap.id } });
  await replySafely(ctx, formatSwapRemoved(swap.item));
}

/**
 * Telegram sends an edit as its own update. The saved items always mirror the
 * current text of the message, so an edit replaces, removes, or keeps them.
 */
bot.on("edited_message:text", async (ctx) => {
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
      const group = await prisma.group.findUnique({
        where: { telegramChatId: String(sender.chat.id) },
      });
      if (!group) return;

      const removed = await prisma.expense.deleteMany({
        where: { groupId: group.id, telegramMessageId },
      });
      if (removed.count > 0) await replySafely(ctx, formatRemoved(removed.count));
      return;
    }

    const { userId, groupId } = await upsertParticipants(sender.chat, sender.from);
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

const handleUpdate = webhookCallback(bot, "std/http", { secretToken: process.env.TELEGRAM_WEBHOOK_SECRET });

export async function POST(request: Request): Promise<Response> {
  // Fail closed: without a secret anyone could post fake updates
  if (!process.env.TELEGRAM_WEBHOOK_SECRET) {
    console.error("TELEGRAM_WEBHOOK_SECRET is not set");
    return new Response("Webhook not configured", { status: 500 });
  }
  return handleUpdate(request);
}
