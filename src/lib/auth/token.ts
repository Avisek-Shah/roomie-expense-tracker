import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "roomly_session";
export const SESSION_MAX_AGE_S = 90 * 24 * 60 * 60;

const MIN_PASSWORD_LENGTH = 4;
const MIN_SECRET_LENGTH = 32;
// Servers' clocks can differ a little, so allow a minute of drift
const CLOCK_SKEW_MS = 60_000;
const SAFE_PATH = /^\/(?![/\\])[\x21-\x7E]*$/;
const LOGIN_PATH = /^\/login(?:[/?#]|$)/;

export type AuthConfig = { password: string; key: Buffer };

export function authConfig(env: NodeJS.Dict<string>): AuthConfig {
  const password = env.ROOM_PASSWORD ?? "";
  const secret = env.SESSION_SECRET ?? "";
  if (password.length < MIN_PASSWORD_LENGTH || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `Set ROOM_PASSWORD (${MIN_PASSWORD_LENGTH}+ characters) and SESSION_SECRET (${MIN_SECRET_LENGTH}+ characters)`,
    );
  }
  // Keyed on the password too, so a new password ends every session
  return { password, key: createHmac("sha256", secret).update(password).digest() };
}

function signature(issuedAt: string, key: Buffer): string {
  return createHmac("sha256", key).update(issuedAt).digest("base64url");
}

// Hashing first gives equal lengths, which timingSafeEqual needs
function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function signSession(issuedAtMs: number, key: Buffer): string {
  const issuedAt = String(issuedAtMs);
  return `${issuedAt}.${signature(issuedAt, key)}`;
}

export function verifySession(token: string | undefined, key: Buffer, nowMs: number): boolean {
  const [issuedAt, mac, ...rest] = token?.split(".") ?? [];
  if (!issuedAt || !mac || rest.length > 0 || !/^\d+$/.test(issuedAt)) return false;
  const age = nowMs - Number(issuedAt);
  if (age < -CLOCK_SKEW_MS || age >= SESSION_MAX_AGE_S * 1000) return false;
  return sameText(mac, signature(issuedAt, key));
}

export function passwordMatches(input: string, password: string): boolean {
  return sameText(input, password);
}

// Only local paths, so login never sends people to another site
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !SAFE_PATH.test(next) || LOGIN_PATH.test(next)) return "/";
  return next;
}
