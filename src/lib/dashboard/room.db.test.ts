import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addExpense, addGroup, addUser, resetDatabase } from "../../test/db";
import { requireRoom } from "../auth/session";
import { bsMonthBounds } from "../bs";
import { prisma } from "../prisma";
import { roomSource } from "./room";

vi.mock("../auth/session", () => ({ requireRoom: vi.fn() }));

const ashwin = bsMonthBounds("2083-06");

beforeEach(resetDatabase);
afterEach(() => vi.clearAllMocks());
afterAll(() => prisma.$disconnect());

describe("roomSource", () => {
  it("reads only the room of the logged-in session", async () => {
    const other = await addGroup("-100222", "999");
    const mine = await addGroup("-100111", "250");
    const ram = await addUser("Ram");
    await addExpense(other.id, ram.id, "500", "2026-09-20T03:00:00.000Z");
    vi.mocked(requireRoom).mockResolvedValue({ ...mine, sessionVersion: 1 });

    const source = await roomSource();
    const totals = await source.monthTotals(ashwin.start, ashwin.end);
    expect(requireRoom).toHaveBeenCalledOnce();
    expect(totals.openingBalance.toFixed(2)).toBe("250.00");
    expect(totals.spent.toFixed(2)).toBe("0.00");
  });

  it("reads nothing without a valid session", async () => {
    vi.mocked(requireRoom).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(roomSource()).rejects.toThrow("NEXT_REDIRECT");
  });
});
