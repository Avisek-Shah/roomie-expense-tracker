import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addGroup, resetDatabase } from "../../test/db";
import { requireSession } from "../auth/session";
import { bsMonthBounds } from "../bs";
import { prisma } from "../prisma";
import { roomSource } from "./room";

vi.mock("../auth/session", () => ({ requireSession: vi.fn() }));

const ashwin = bsMonthBounds("2083-06");

beforeEach(resetDatabase);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
afterAll(() => prisma.$disconnect());

describe("roomSource", () => {
  it("checks the session before reading anything", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "-100111");
    await roomSource();
    expect(requireSession).toHaveBeenCalledOnce();
  });

  it("fails loudly without ROOM_CHAT_ID", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "");
    await expect(roomSource()).rejects.toThrow("ROOM_CHAT_ID is not set");
  });

  it("shows an empty room before the bot has seen the chat", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "-100999");
    const source = await roomSource();
    expect((await source.monthTotals(ashwin.start, ashwin.end)).openingBalance.toFixed(2)).toBe("0.00");
    expect(await source.members()).toEqual([]);
    expect(await source.latestExpenses(5)).toEqual([]);
  });

  it("reads the group whose chat id matches", async () => {
    vi.stubEnv("ROOM_CHAT_ID", "-100111");
    await addGroup("-100222", "999");
    await addGroup("-100111", "250");
    expect((await (await roomSource()).monthTotals(ashwin.start, ashwin.end)).openingBalance.toFixed(2)).toBe("250.00");
  });
});
