import { createHash, randomBytes } from "node:crypto";

const ROOM_NAME = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;
export const MIN_PASSWORD_LENGTH = 8;
// scrypt work grows with input length, so cap it
const MAX_PASSWORD_LENGTH = 200;

export function parseRoomName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim().toLowerCase().replace(/\s+/g, "-");
  return ROOM_NAME.test(name) ? name : null;
}

export type NewPassword = { ok: true; password: string } | { ok: false; reason: "short" | "long" | "mismatch" };

export function parseNewPassword(password: unknown, confirm: unknown): NewPassword {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) return { ok: false, reason: "short" };
  if (password.length > MAX_PASSWORD_LENGTH) return { ok: false, reason: "long" };
  if (password !== confirm) return { ok: false, reason: "mismatch" };
  return { ok: true, password };
}

// 24 bytes become 32 base64url characters, inside Telegram's 64-character limit
export function newSetupCode(): string {
  return randomBytes(24).toString("base64url");
}

export function setupLinks(botUsername: string, code: string) {
  const bot = botUsername.replace(/^@/, "");
  return {
    addToGroup: `https://t.me/${bot}?startgroup=${code}`,
    // For a group that already has the bot, where the link adds nothing
    command: `/start@${bot} ${code}`,
  };
}

export function hashSetupCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}
