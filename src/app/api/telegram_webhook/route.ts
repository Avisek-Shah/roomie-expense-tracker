import { Bot, webhookCallback } from "grammy";

import { parseExpenseMessage } from "@/lib/parseExpense";
import { prisma } from "@/lib/prisma";

const bot = new Bot(process.env.BOT_TOKEN!);

bot.on("message", async (ctx) => {
  const text = ctx.message.text;
  if (!text) return;

  const parsed = parseExpenseMessage(text);
  if (!parsed) return;

  try {
    const user = await prisma.user.upsert({
      where: { telegramUserId: BigInt(ctx.from.id) },
      create: {
        telegramUserId: BigInt(ctx.from.id),
        username: ctx.from.username,
        displayName: ctx.from.first_name,
      },
      update: {},
    });

    const group = await prisma.group.upsert({
      where: { telegramChatId: BigInt(ctx.chat.id) },
      create: {
        telegramChatId: BigInt(ctx.chat.id),
        name: "title" in ctx.chat ? ctx.chat.title : null,
      },
      update: {},
    });

    const expense = await prisma.expense.create({
      data: {
        amount: parsed.amount,
        description: parsed.description,
        telegramMessageId: BigInt(ctx.message.message_id),
        userId: user.id,
        groupId: group.id,
      },
    });

    console.log("Saved expense:", expense.id, parsed.amount, parsed.description);
  } catch (error) {
    // Never rethrow: a non-200 response makes Telegram retry this update
    // indefinitely, so a DB hiccup must not trigger a retry storm.
    console.error("Failed to save expense:", error);
  }
});

export const POST = webhookCallback(bot, "std/http");
