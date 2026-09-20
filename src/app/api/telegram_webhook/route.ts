import { Bot, webhookCallback, type Context } from "grammy";

import { formatReject, HELP_TEXT, SAVED_FALLBACK_TEXT } from "@/lib/messages";
import { parseMessage, type ParsedItem } from "@/lib/parseMessage";
import { prisma } from "@/lib/prisma";

const bot = new Bot(process.env.BOT_TOKEN!);

/**
 * Replies to the message we are handling. A failed reply must never bubble up:
 * a non-200 response makes Telegram retry the same update indefinitely.
 */
async function replySafely(ctx: Context, text: string): Promise<boolean> {
  try {
    const replyTo = ctx.msg?.message_id;
    await ctx.reply(
      text,
      replyTo ? { reply_parameters: { message_id: replyTo } } : undefined,
    );
    return true;
  } catch (error) {
    console.error("Failed to reply:", error);
    return false;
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

// Registered before the text handler so `/help` never reaches the parser.
bot.command("help", async (ctx) => {
  await replySafely(ctx, HELP_TEXT);
});

bot.on("message:text", async (ctx) => {
  // Only real people in the shared group. A private chat with the bot would
  // otherwise create a Group row for a chat that is not a room.
  if (ctx.chat.type !== "group" && ctx.chat.type !== "supergroup") return;
  if (!ctx.from || ctx.from.is_bot) return;

  const result = parseMessage(ctx.message.text);

  if (result.kind === "ignore") return;

  if (result.kind === "reject") {
    await replySafely(ctx, formatReject(result.problems));
    return;
  }

  // Telegram IDs are stored as strings: supergroup chat IDs exceed a 32-bit
  // int, and strings survive JSON serialisation without the BigInt problem.
  const telegramUserId = String(ctx.from.id);
  const telegramChatId = String(ctx.chat.id);

  // Users rename themselves, so refresh the mutable fields on every message.
  const displayName = [ctx.from.first_name, ctx.from.last_name]
    .filter(Boolean)
    .join(" ");
  const username = ctx.from.username ?? null;
  const groupName = ctx.chat.title ?? null;

  try {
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

    const saved = await prisma.expense.createMany({
      data: toExpenseRows(result.items, {
        userId: user.id,
        groupId: group.id,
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

export const POST = webhookCallback(bot, "std/http");
