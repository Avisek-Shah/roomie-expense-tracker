import { webhookCallback } from "grammy";

import { createBot } from "@/lib/bot";

const handleUpdate = webhookCallback(createBot(process.env.BOT_TOKEN!), "std/http", {
  secretToken: process.env.TELEGRAM_WEBHOOK_SECRET,
});

export async function POST(request: Request): Promise<Response> {
  // Fail closed: without a secret anyone could post fake updates
  if (!process.env.TELEGRAM_WEBHOOK_SECRET) {
    console.error("TELEGRAM_WEBHOOK_SECRET is not set");
    return new Response("Webhook not configured", { status: 500 });
  }
  return handleUpdate(request);
}
