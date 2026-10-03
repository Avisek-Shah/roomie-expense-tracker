import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "roomly_session";
export const SESSION_MAX_AGE_S = 90 * 24 * 60 * 60;

const MIN_SECRET_LENGTH = 32;
// Servers' clocks can differ a little, so allow a minute of drift
const CLOCK_SKEW_MS = 60_000;
const SAFE_PATH = /^\/(?![/\\])[\x21-\x7E]*$/;
const LOGIN_PATH = /^\/login(?:[/?#]|$)/;
const ROOM_ID = /^[\w-]+$/;
const DIGITS = /^\d+$/;

export type Session = { groupId: string; version: number };

export function sessionKey(env: NodeJS.Dict<string>): Buffer {
  const secret = env.SESSION_SECRET ?? "";
  if (secret.length < MIN_SECRET_LENGTH) throw new Error(`Set SESSION_SECRET (${MIN_SECRET_LENGTH}+ characters)`);
  return Buffer.from(secret);
}

function signature(payload: string, key: Buffer): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

// Hashing first gives equal lengths, which timingSafeEqual needs
function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function signSession({ groupId, version }: Session, issuedAtMs: number, key: Buffer): string {
  const payload = `${groupId}.${version}.${issuedAtMs}`;
  return `${payload}.${signature(payload, key)}`;
}

export function verifySession(token: string | undefined, key: Buffer, nowMs: number): Session | null {
  const [groupId, version, issuedAt, mac, ...rest] = token?.split(".") ?? [];
  if (!groupId || !version || !issuedAt || !mac || rest.length > 0) return null;
  if (!ROOM_ID.test(groupId) || !DIGITS.test(version) || !DIGITS.test(issuedAt)) return null;
  const age = nowMs - Number(issuedAt);
  if (age < -CLOCK_SKEW_MS || age >= SESSION_MAX_AGE_S * 1000) return null;
  if (!sameText(mac, signature(`${groupId}.${version}.${issuedAt}`, key))) return null;
  return { groupId, version: Number(version) };
}

// Only local paths, so login never sends people to another site
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !SAFE_PATH.test(next) || LOGIN_PATH.test(next)) return "/";
  return next;
}
