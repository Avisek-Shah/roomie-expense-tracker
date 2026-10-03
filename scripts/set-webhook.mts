import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const WEBHOOK_PATH = "/api/telegram_webhook";
// Telegram's rule for secret_token: 1-256 of these characters
const SECRET_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

function envFile(name: string): NodeJS.Dict<string> {
  try {
    return parseEnv(readFileSync(name, "utf8"));
  } catch {
    return {};
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Same order as Next: shell env beats .env.local, which beats .env
const env = { ...envFile(".env"), ...envFile(".env.local"), ...process.env };
const baseUrl = process.argv[2];
const token = env.BOT_TOKEN;
const secret = env.TELEGRAM_WEBHOOK_SECRET;

if (!baseUrl?.startsWith("https://")) fail("Usage: npm run webhook:set -- https://<public host>");
if (!token) fail("BOT_TOKEN is not set");
if (!secret || !SECRET_PATTERN.test(secret)) {
  fail("TELEGRAM_WEBHOOK_SECRET must be 1-256 characters of A-Z, a-z, 0-9, _ or -");
}

const api = `https://api.telegram.org/bot${token}`;

async function call(method: string, body: object = {}) {
  const response = await fetch(`${api}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!data.ok) fail(`${method} failed: ${data.description}`);
  return data.result;
}

await call("setWebhook", {
  url: new URL(WEBHOOK_PATH, baseUrl).toString(),
  secret_token: secret,
  // The bot only handles new and edited messages
  allowed_updates: ["message", "edited_message"],
});
const info = await call("getWebhookInfo");
console.log(`Webhook: ${info.url}`);
console.log(`Pending updates: ${info.pending_update_count}`);
if (info.last_error_message) console.log(`Last error: ${info.last_error_message}`);
