import { describe, expect, it } from "vitest";

import { safeNextPath, SESSION_MAX_AGE_S, sessionKey, signSession, verifySession } from "./token";

const key = sessionKey({ SESSION_SECRET: "s".repeat(32) });
const room = { groupId: "cmroom123", version: 3 };
const now = Date.parse("2026-09-27T06:00:00.000Z");
const DAY_MS = 86_400_000;

describe("sessionKey", () => {
  it.each([[{ SESSION_SECRET: "short" }], [{}]])("refuses a weak or missing secret: %j", (env) => {
    expect(() => sessionKey(env)).toThrow("Set SESSION_SECRET (32+ characters)");
  });

  it("needs no room password", () => {
    expect(() => sessionKey({ SESSION_SECRET: "s".repeat(32) })).not.toThrow();
  });
});

describe("verifySession", () => {
  it("returns the room and version of its own fresh token", () => {
    expect(verifySession(signSession(room, now, key), key, now + DAY_MS)).toEqual(room);
  });

  it("expires after 90 days", () => {
    const token = signSession(room, now, key);
    expect(verifySession(token, key, now + SESSION_MAX_AGE_S * 1000 - 1)).toEqual(room);
    expect(verifySession(token, key, now + SESSION_MAX_AGE_S * 1000)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    const otherKey = sessionKey({ SESSION_SECRET: "t".repeat(32) });
    expect(verifySession(signSession(room, now, otherKey), key, now)).toBeNull();
  });

  it("allows a little clock drift but not a far-future date", () => {
    expect(verifySession(signSession(room, now + 30_000, key), key, now)).toEqual(room);
    expect(verifySession(signSession(room, now + DAY_MS, key), key, now)).toBeNull();
  });

  it.each([
    ["room", (parts: string[]) => ["cmother456", ...parts.slice(1)]],
    ["version", (parts: string[]) => [parts[0], "4", ...parts.slice(2)]],
    ["date", (parts: string[]) => [parts[0], parts[1], String(now + DAY_MS), parts[3]]],
  ])("rejects a token whose %s was changed", (_part, change) => {
    const forged = change(signSession(room, now, key).split(".")).join(".");
    expect(verifySession(forged, key, now + DAY_MS)).toBeNull();
  });

  it.each([
    [undefined],
    [""],
    ["garbage"],
    [`${now}.sig`],
    [`cmroom123.3.${now}`],
    [`cmroom123.3.${now}.`],
    [`cmroom123.x.${now}.sig`],
    [`cm.room.3.${now}.sig`],
    [`.3.${now}.sig`],
  ])("rejects %j", (token) => {
    expect(verifySession(token, key, now)).toBeNull();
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
