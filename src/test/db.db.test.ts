import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../lib/prisma";
import { addGroup, resetDatabase } from "./db";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("test database", () => {
  it("is the _test copy, never the dev database", async () => {
    const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    expect(name).toMatch(/_test$/);
  });

  it("starts every test with empty tables", async () => {
    await addGroup("-100111");
    await resetDatabase();
    expect(await prisma.group.count()).toBe(0);
  });
});
