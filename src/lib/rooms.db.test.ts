import { createHash } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { addExpense, addGroup, addRoomSetup, addUser, resetDatabase } from "../test/db";
import { hashPassword, verifyPassword } from "./auth/password";
import { prisma } from "./prisma";
import {
  createRoomSetup,
  findLinkedGroup,
  linkRoom,
  logInToRoom,
  moveChat,
  roomForSession,
  roomNameTaken,
} from "./rooms";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const now = new Date("2026-10-03T06:00:00.000Z");
const MINUTE_MS = 60_000;
const later = (minutes: number) => new Date(now.getTime() + minutes * MINUTE_MS);
const chat = { id: -100111, title: "Room mates" };

async function namedRoom(telegramChatId: string, slug: string, password = "old password") {
  return addGroup(telegramChatId, "0", { slug, passwordHash: await hashPassword(password) });
}

describe("createRoomSetup", () => {
  it("stores only a hash of the code, valid for 15 minutes", async () => {
    const code = await createRoomSetup("baneshwor-flat", "flat password", now);

    const [setup] = await prisma.roomSetup.findMany();
    expect(setup.codeHash).toBe(createHash("sha256").update(code).digest("hex"));
    expect(setup.slug).toBe("baneshwor-flat");
    expect(setup.expiresAt).toEqual(later(15));
    expect(await verifyPassword("flat password", setup.passwordHash)).toBe(true);
  });

  it("clears setups that have expired", async () => {
    await addRoomSetup("old-room", later(-1));
    await createRoomSetup("baneshwor-flat", "flat password", now);
    expect((await prisma.roomSetup.findMany()).map((setup) => setup.slug)).toEqual(["baneshwor-flat"]);
  });
});

describe("roomNameTaken", () => {
  it("is true only for a name a room already has", async () => {
    await namedRoom("-100111", "baneshwor-flat");
    expect(await roomNameTaken("baneshwor-flat")).toBe(true);
    expect(await roomNameTaken("thamel-flat")).toBe(false);
  });
});

describe("linkRoom", () => {
  it("creates a room for a new chat with a free name", async () => {
    const code = await createRoomSetup("baneshwor-flat", "flat password", now);

    expect(await linkRoom(chat, code, later(1))).toEqual({ kind: "created", slug: "baneshwor-flat" });
    const group = await prisma.group.findUniqueOrThrow({ where: { telegramChatId: "-100111" } });
    expect(group).toMatchObject({ slug: "baneshwor-flat", name: "Room mates", sessionVersion: 1 });
    expect(await verifyPassword("flat password", group.passwordHash)).toBe(true);
  });

  it("refuses a name another room already has", async () => {
    await namedRoom("-100999", "baneshwor-flat");
    const code = await createRoomSetup("baneshwor-flat", "flat password", now);

    expect(await linkRoom(chat, code, later(1))).toEqual({ kind: "nameTaken", slug: "baneshwor-flat" });
    expect(await prisma.group.count()).toBe(1);
  });

  it("claims a group from before rooms had names, keeping its history", async () => {
    const legacy = await addGroup("-100111");
    const ram = await addUser("Ram");
    await addExpense(legacy.id, ram.id, "200", "2026-09-20T03:00:00.000Z");
    const code = await createRoomSetup("baneshwor-flat", "flat password", now);

    expect(await linkRoom(chat, code, later(1))).toEqual({ kind: "claimed", slug: "baneshwor-flat" });
    const group = await prisma.group.findUniqueOrThrow({ where: { id: legacy.id } });
    expect(group.slug).toBe("baneshwor-flat");
    expect(await verifyPassword("flat password", group.passwordHash)).toBe(true);
    expect(await prisma.expense.count({ where: { groupId: legacy.id } })).toBe(1);
  });

  it("resets the password of the same room and logs everyone out", async () => {
    const room = await namedRoom("-100111", "baneshwor-flat");
    await prisma.group.update({ where: { id: room.id }, data: { failedLogins: 4, loginBlockedUntil: later(10) } });
    const code = await createRoomSetup("baneshwor-flat", "new password", now);

    expect(await linkRoom(chat, code, later(1))).toEqual({ kind: "reset", slug: "baneshwor-flat" });
    const group = await prisma.group.findUniqueOrThrow({ where: { id: room.id } });
    expect(group).toMatchObject({ sessionVersion: 2, failedLogins: 0, loginBlockedUntil: null });
    expect(await verifyPassword("new password", group.passwordHash)).toBe(true);
  });

  it("refuses to rename a group that already has another name", async () => {
    const room = await namedRoom("-100111", "thamel-flat");
    const code = await createRoomSetup("baneshwor-flat", "new password", now);

    expect(await linkRoom(chat, code, later(1))).toEqual({ kind: "otherRoom", slug: "thamel-flat" });
    const group = await prisma.group.findUniqueOrThrow({ where: { id: room.id } });
    expect(group).toMatchObject({ slug: "thamel-flat", sessionVersion: 1 });
    expect(await verifyPassword("old password", group.passwordHash)).toBe(true);
  });

  it("refuses an unknown code", async () => {
    expect(await linkRoom(chat, "not-a-real-code", now)).toEqual({ kind: "expired" });
    expect(await prisma.group.count()).toBe(0);
  });

  it("refuses a code after 15 minutes", async () => {
    const code = await createRoomSetup("baneshwor-flat", "flat password", now);
    expect(await linkRoom(chat, code, later(15))).toEqual({ kind: "expired" });
    expect(await prisma.group.count()).toBe(0);
  });

  it("uses a code only once", async () => {
    const code = await createRoomSetup("baneshwor-flat", "flat password", now);
    await linkRoom(chat, code, later(1));
    expect(await linkRoom({ id: -100222, title: "Other" }, code, later(2))).toEqual({ kind: "expired" });
    expect(await prisma.group.count()).toBe(1);
  });
});

describe("logInToRoom", () => {
  it("lets the right password in", async () => {
    const room = await namedRoom("-100111", "baneshwor-flat", "flat password");
    expect(await logInToRoom("baneshwor-flat", "flat password", now)).toEqual({
      kind: "ok",
      groupId: room.id,
      version: 1,
    });
  });

  it.each([
    ["baneshwor-flat", "wrong password"],
    ["no-such-room", "flat password"],
  ])("refuses room %j with password %j", async (slug, password) => {
    await namedRoom("-100111", "baneshwor-flat", "flat password");
    expect(await logInToRoom(slug, password, now)).toEqual({ kind: "wrong" });
  });

  it("blocks the room for 15 minutes after 10 wrong passwords, even the right one", async () => {
    await namedRoom("-100111", "baneshwor-flat", "flat password");
    for (let i = 0; i < 9; i++) {
      expect(await logInToRoom("baneshwor-flat", "guess", now)).toEqual({ kind: "wrong" });
    }
    expect(await logInToRoom("baneshwor-flat", "guess", now)).toEqual({ kind: "blocked" });
    expect(await logInToRoom("baneshwor-flat", "flat password", later(14))).toEqual({ kind: "blocked" });
    expect(await logInToRoom("baneshwor-flat", "flat password", later(15))).toMatchObject({ kind: "ok" });
  });

  it("checks at most 10 passwords when many guesses arrive at once", async () => {
    await namedRoom("-100111", "baneshwor-flat", "flat password");
    const results = await Promise.all(Array.from({ length: 25 }, () => logInToRoom("baneshwor-flat", "guess", now)));
    expect(results.filter((result) => result.kind === "wrong")).toHaveLength(9);
    expect(await logInToRoom("baneshwor-flat", "flat password", later(14))).toEqual({ kind: "blocked" });
  });

  it("forgets earlier wrong passwords after a good login", async () => {
    await namedRoom("-100111", "baneshwor-flat", "flat password");
    for (let i = 0; i < 9; i++) await logInToRoom("baneshwor-flat", "guess", now);
    await logInToRoom("baneshwor-flat", "flat password", now);
    expect(await logInToRoom("baneshwor-flat", "guess", now)).toEqual({ kind: "wrong" });
  });
});

describe("roomForSession", () => {
  it("returns the room while the session version is current", async () => {
    const room = await namedRoom("-100111", "baneshwor-flat");
    expect(await roomForSession(room.id, 1)).toMatchObject({ id: room.id });
  });

  it("refuses a session from before a password reset", async () => {
    const room = await namedRoom("-100111", "baneshwor-flat");
    await prisma.group.update({ where: { id: room.id }, data: { sessionVersion: 2 } });
    expect(await roomForSession(room.id, 1)).toBeNull();
  });

  it("refuses an unknown room", async () => {
    expect(await roomForSession("no-such-id", 1)).toBeNull();
  });
});

describe("findLinkedGroup", () => {
  it("finds a room by its chat and ignores other chats", async () => {
    const room = await namedRoom("-100111", "baneshwor-flat");
    expect(await findLinkedGroup("-100111")).toMatchObject({ id: room.id, slug: "baneshwor-flat" });
    expect(await findLinkedGroup("-100222")).toBeNull();
  });
});

describe("moveChat", () => {
  it("moves a room to its new supergroup chat id, keeping its rows", async () => {
    const room = await namedRoom("-100111", "baneshwor-flat");
    const ram = await addUser("Ram");
    await addExpense(room.id, ram.id, "200", "2026-09-20T03:00:00.000Z");

    await moveChat("-100111", "-1009999");

    expect(await findLinkedGroup("-1009999")).toMatchObject({ id: room.id });
    expect(await findLinkedGroup("-100111")).toBeNull();
    expect(await prisma.expense.count({ where: { groupId: room.id } })).toBe(1);
  });
});
