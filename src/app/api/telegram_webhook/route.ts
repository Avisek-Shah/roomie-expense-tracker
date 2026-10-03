import { webhookCallback } from "grammy";

import { createBot } from "@/lib/bot";

const bot = createBot(process.env.BOT_TOKEN!, { appUrl: process.env.APP_URL! });
const handleUpdate = webhookCallback(bot, "std/http", { secretToken: process.env.TELEGRAM_WEBHOOK_SECRET });

export async function POST(request: Request): Promise<Response> {
  // Fail closed: without a secret anyone could post fake updates
  if (!process.env.TELEGRAM_WEBHOOK_SECRET || !process.env.APP_URL) {
    console.error("TELEGRAM_WEBHOOK_SECRET or APP_URL is not set");
    return new Response("Webhook not configured", { status: 500 });
  }
  return handleUpdate(request);
}
