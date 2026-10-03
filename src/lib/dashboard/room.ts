import { Prisma } from "../../generated/prisma/client";
import { requireSession } from "../auth/session";
import { prisma } from "../prisma";
import type { Dataset } from "./fixtures";
import { prismaSource } from "./prisma-source";
import { memorySource, type DashboardSource } from "./source";

// The bot creates the group on its first message; until then, empty
const EMPTY_ROOM: Dataset = {
  openingBalance: new Prisma.Decimal(0),
  users: [],
  expenses: [],
  collections: [],
  swaps: [],
};

export function findRoomGroup(telegramChatId: string) {
  return prisma.group.findUnique({ where: { telegramChatId }, select: { id: true, openingBalance: true } });
}

export async function roomSource(): Promise<DashboardSource> {
  await requireSession();
  const chatId = process.env.ROOM_CHAT_ID;
  if (!chatId) throw new Error("ROOM_CHAT_ID is not set");
  const group = await findRoomGroup(chatId);
  return group ? prismaSource(group) : memorySource(EMPTY_ROOM);
}
