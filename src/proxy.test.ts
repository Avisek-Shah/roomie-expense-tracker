import { NextRequest } from "next/server";
import { getRedirectUrl, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authConfig, SESSION_COOKIE, signSession } from "./lib/auth/token";
import { config, proxy } from "./proxy";

const env = { ROOM_PASSWORD: "correct horse battery", SESSION_SECRET: "s".repeat(32) };

beforeEach(() => {
  vi.stubEnv("ROOM_PASSWORD", env.ROOM_PASSWORD);
  vi.stubEnv("SESSION_SECRET", env.SESSION_SECRET);
});
afterEach(() => vi.unstubAllEnvs());

describe("proxy matcher", () => {
  it.each(["/", "/expenses", "/collections?month=2026-08", "/supplies"])("guards %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each([
    "/login",
    "/api/telegram_webhook",
    "/_next/static/chunks/app.js",
    "/sw.js",
    "/offline.html",
    "/manifest.webmanifest",
    "/icons/icon-192.png",
    "/apple-icon.png",
    "/roomly-mark.png",
    "/favicon.ico",
  ])("leaves %s public", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });
});

describe("proxy", () => {
  it("sends visitors without a session to login, remembering the page", () => {
    const response = proxy(new NextRequest("https://roomly.test/collections?month=2026-08"));
    expect(getRedirectUrl(response)).toBe("https://roomly.test/login?next=%2Fcollections%3Fmonth%3D2026-08");
  });

  it("lets a valid session through", () => {
    const request = new NextRequest("https://roomly.test/expenses");
    request.cookies.set(SESSION_COOKIE, signSession(Date.now(), authConfig(env).key));
    expect(getRedirectUrl(proxy(request))).toBeNull();
  });

  it("sends a forged session to login", () => {
    const request = new NextRequest("https://roomly.test/expenses");
    request.cookies.set(SESSION_COOKIE, `${Date.now()}.forged`);
    expect(getRedirectUrl(proxy(request))).toBe("https://roomly.test/login?next=%2Fexpenses");
  });
});
