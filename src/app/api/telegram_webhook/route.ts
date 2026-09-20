import { Bot, webhookCallback } from "grammy";

import { Prisma } from "@/generated/prisma/client";
import { parseExpenseMessage } from "@/lib/parseExpense";
import { prisma } from "@/lib/prisma";

const bot = new Bot(process.env.BOT_TOKEN!);

bot.on("message", async (ctx) => {
  const text = ctx.message.text;
  if (!text) return;

  const parsed = parseExpenseMessage(text);
  if (!parsed) return;

  // Telegram IDs are stored as strings: supergroup chat IDs exceed a 32-bit
  // int, and strings survive JSON serialisation without the BigInt problem.
  const telegramUserId = String(ctx.from.id);
  const telegramChatId = String(ctx.chat.id);

  // Users rename themselves, so refresh the mutable fields on every message.
  const displayName = [ctx.from.first_name, ctx.from.last_name]
    .filter(Boolean)
    .join(" ");
  const username = ctx.from.username ?? null;
  const groupName = "title" in ctx.chat ? (ctx.chat.title ?? null) : null;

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

    try {
      const expense = await prisma.expense.create({
        data: {
          // The parser guarantees at most 2 decimal places, so this string is
          // an exact representation of the amount for the Decimal(12,2) column.
          amount: parsed.amount.toFixed(2),
          description: parsed.description,
          telegramMessageId: BigInt(ctx.message.message_id),
          // Bucket the expense by when the message was sent, not when we
          // processed it, so replayed updates land in the right month.
          createdAt: new Date(ctx.message.date * 1000),
          userId: user.id,
          groupId: group.id,
        },
      });

      console.log("Saved expense:", expense.id, parsed.amount, parsed.description);
    } catch (error) {
      // P2002 = unique constraint violated -> this message was already saved.
      // Telegram redelivers updates it thinks we missed; ignoring the duplicate
      // and returning 200 is the correct outcome, not an error.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        console.log("Ignored duplicate delivery of message", ctx.message.message_id);
        return;
      }

      throw error;
    }
  } catch (error) {
    // Never rethrow: a non-200 response makes Telegram retry this update
    // indefinitely, so a DB hiccup must not trigger a retry storm.
    console.error("Failed to save expense:", error);
  }
});

export const POST = webhookCallback(bot, "std/http");
