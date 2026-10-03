import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../lib/prisma";
import { addGroup, addRoomSetup, resetDatabase } from "./db";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("test database", () => {
  it("is the _test copy, never the dev database", async () => {
    const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    expect(name).toMatch(/_test$/);
  });

  it("starts every test with empty tables", async () => {
    await addGroup("-100111");
    await addRoomSetup();
    await resetDatabase();
    expect(await prisma.group.count()).toBe(0);
    expect(await prisma.roomSetup.count()).toBe(0);
  });

  it("adds a room with a name and password hash", async () => {
    const group = await addGroup("-100111", "0", { slug: "baneshwor-flat", passwordHash: "scrypt$a$b" });
    expect(group).toMatchObject({
      slug: "baneshwor-flat",
      passwordHash: "scrypt$a$b",
      sessionVersion: 1,
      failedLogins: 0,
      loginBlockedUntil: null,
    });
  });
});
