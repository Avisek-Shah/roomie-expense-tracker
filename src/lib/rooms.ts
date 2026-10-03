import { hashPassword, verifyPassword } from "./auth/password";
import { prisma } from "./prisma";
import { hashSetupCode, newSetupCode } from "./room-rules";

const SETUP_CODE_TTL_MS = 15 * 60_000;
const MAX_FAILED_LOGINS = 10;
const LOGIN_BLOCK_MS = 15 * 60_000;

export type LinkResult =
  | { kind: "created" | "claimed" | "reset" | "nameTaken" | "otherRoom"; slug: string }
  | { kind: "expired" };

export type LoginResult = { kind: "ok"; groupId: string; version: number } | { kind: "wrong" | "blocked" };

export async function createRoomSetup(slug: string, password: string, now = new Date()): Promise<string> {
  const code = newSetupCode();
  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.roomSetup.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.roomSetup.create({
      data: {
        codeHash: hashSetupCode(code),
        slug,
        passwordHash,
        expiresAt: new Date(now.getTime() + SETUP_CODE_TTL_MS),
      },
    }),
  ]);
  return code;
}

export async function roomNameTaken(slug: string): Promise<boolean> {
  return (await prisma.group.count({ where: { slug } })) > 0;
}

/**
 * Connects a Telegram chat to the room in a setup code. The caller must
 * already know the sender is a group admin: that is the proof of ownership.
 */
export function linkRoom(chat: { id: number; title?: string }, code: string, now = new Date()): Promise<LinkResult> {
  return prisma.$transaction(async (tx) => {
    const setup = await tx.roomSetup.findUnique({ where: { codeHash: hashSetupCode(code) } });
    if (!setup) return { kind: "expired" };
    // Count, not the find: two redeliveries can race for the same code
    const { count } = await tx.roomSetup.deleteMany({ where: { id: setup.id } });
    if (count === 0 || setup.expiresAt <= now) return { kind: "expired" };

    const { slug, passwordHash } = setup;
    const group = await tx.group.findUnique({ where: { telegramChatId: String(chat.id) } });
    if (group?.slug && group.slug !== slug) return { kind: "otherRoom", slug: group.slug };

    const login = { slug, passwordHash, failedLogins: 0, loginBlockedUntil: null };
    if (group?.slug === slug) {
      await tx.group.update({ where: { id: group.id }, data: { ...login, sessionVersion: { increment: 1 } } });
      return { kind: "reset", slug };
    }

    if (await tx.group.findUnique({ where: { slug } })) return { kind: "nameTaken", slug };
    if (group) {
      await tx.group.update({ where: { id: group.id }, data: login });
      return { kind: "claimed", slug };
    }
    await tx.group.create({ data: { telegramChatId: String(chat.id), name: chat.title ?? null, ...login } });
    return { kind: "created", slug };
  });
}

export async function logInToRoom(slug: string, password: string, now = new Date()): Promise<LoginResult> {
  const room = await prisma.group.findUnique({
    where: { slug },
    select: { id: true, passwordHash: true, sessionVersion: true, loginBlockedUntil: true },
  });
  if (!room) return { kind: "wrong" };
  const blockedUntil = room.loginBlockedUntil;
  // Checked before the password, or a block would not stop guessing
  if (blockedUntil && blockedUntil > now) return { kind: "blocked" };
  if (blockedUntil) {
    // Matching the old end time lets only one request clear the ended block
    await prisma.group.updateMany({
      where: { id: room.id, loginBlockedUntil: blockedUntil },
      data: { failedLogins: 0, loginBlockedUntil: null },
    });
  }

  // Counted before the check, so guesses sent together still hit the limit
  const { failedLogins } = await prisma.group.update({
    where: { id: room.id },
    data: { failedLogins: { increment: 1 } },
    select: { failedLogins: true },
  });
  if (failedLogins >= MAX_FAILED_LOGINS) {
    await prisma.group.updateMany({
      where: { id: room.id, loginBlockedUntil: null },
      data: { loginBlockedUntil: new Date(now.getTime() + LOGIN_BLOCK_MS) },
    });
    if (failedLogins > MAX_FAILED_LOGINS) return { kind: "blocked" };
  }

  if (await verifyPassword(password, room.passwordHash)) {
    await prisma.group.update({ where: { id: room.id }, data: { failedLogins: 0, loginBlockedUntil: null } });
    return { kind: "ok", groupId: room.id, version: room.sessionVersion };
  }
  return { kind: failedLogins < MAX_FAILED_LOGINS ? "wrong" : "blocked" };
}

export async function roomForSession(groupId: string, version: number) {
  const room = await prisma.group.findUnique({
    where: { id: groupId },
    select: { id: true, openingBalance: true, sessionVersion: true },
  });
  return room?.sessionVersion === version ? room : null;
}

export function findLinkedGroup(telegramChatId: string) {
  return prisma.group.findUnique({ where: { telegramChatId }, select: { id: true, name: true, slug: true } });
}

// Telegram gives a group a new chat id when it becomes a supergroup
export function moveChat(oldChatId: string, newChatId: string) {
  return prisma.group.updateMany({ where: { telegramChatId: oldChatId }, data: { telegramChatId: newChatId } });
}
