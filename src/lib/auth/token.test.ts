import { describe, expect, it } from "vitest";

import { authConfig, passwordMatches, safeNextPath, SESSION_MAX_AGE_S, signSession, verifySession } from "./token";

const env = { ROOM_PASSWORD: "correct horse battery", SESSION_SECRET: "s".repeat(32) };
const { key } = authConfig(env);
const now = Date.parse("2026-09-27T06:00:00.000Z");
const DAY_MS = 86_400_000;

describe("authConfig", () => {
  it.each([
    [{ ...env, ROOM_PASSWORD: "short" }],
    [{ ...env, SESSION_SECRET: "short" }],
    [{}],
  ])("refuses a weak or missing setup: %j", (bad) => {
    expect(() => authConfig(bad)).toThrow("ROOM_PASSWORD (12+ characters) and SESSION_SECRET (32+ characters)");
  });
});

describe("verifySession", () => {
  it("accepts its own fresh token", () => {
    expect(verifySession(signSession(now, key), key, now + DAY_MS)).toBe(true);
  });

  it("expires after 90 days", () => {
    const token = signSession(now, key);
    expect(verifySession(token, key, now + SESSION_MAX_AGE_S * 1000 - 1)).toBe(true);
    expect(verifySession(token, key, now + SESSION_MAX_AGE_S * 1000)).toBe(false);
  });

  it("ends every session when the password changes", () => {
    const { key: newKey } = authConfig({ ...env, ROOM_PASSWORD: "a brand new passphrase" });
    expect(verifySession(signSession(now, key), newKey, now)).toBe(false);
  });

  it("allows a little clock drift but not a far-future date", () => {
    expect(verifySession(signSession(now + 30_000, key), key, now)).toBe(true);
    expect(verifySession(signSession(now + DAY_MS, key), key, now)).toBe(false);
  });

  it("rejects a token whose date was changed", () => {
    const [, mac] = signSession(now, key).split(".");
    expect(verifySession(`${now + DAY_MS}.${mac}`, key, now + DAY_MS)).toBe(false);
  });

  it.each([[undefined], [""], ["garbage"], [`${now}`], [`${now}.`], ["abc.def"], [`${now}.sig.extra`]])(
    "rejects %j",
    (token) => {
      expect(verifySession(token, key, now)).toBe(false);
    },
  );
});

describe("passwordMatches", () => {
  it("matches only the exact password", () => {
    expect(passwordMatches("correct horse battery", env.ROOM_PASSWORD)).toBe(true);
    expect(passwordMatches("correct horse battery ", env.ROOM_PASSWORD)).toBe(false);
    expect(passwordMatches("", env.ROOM_PASSWORD)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/collections?month=2026-08", "/collections?month=2026-08"],
    ["/", "/"],
    ["/expenses#top", "/expenses#top"],
    [undefined, "/"],
    [["/expenses", "/"], "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["/\t/evil.example", "/"],
    ["/login", "/"],
    ["/login?next=%2F", "/"],
  ])("reads %j as %s", (next, path) => {
    expect(safeNextPath(next)).toBe(path);
  });
});
