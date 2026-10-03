import { prisma } from "../lib/prisma";

let sequence = 0;
const nextId = () => ++sequence;

export async function resetDatabase(): Promise<void> {
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  // Last guard before wiping: only ever a _test database
  if (!name.endsWith("_test")) throw new Error(`Refusing to wipe "${name}"`);
  await prisma.$executeRaw`TRUNCATE "Contribution", "Expense", "Swap", "Collection", "User", "Group", "RoomSetup" CASCADE`;
}

type RoomLogin = { slug?: string; passwordHash?: string };

export function addGroup(telegramChatId: string, openingBalance = "0", login: RoomLogin = {}) {
  return prisma.group.create({ data: { telegramChatId, openingBalance, ...login } });
}

export function addRoomSetup(slug = "test-room", expiresAt = new Date(Date.now() + 60_000)) {
  return prisma.roomSetup.create({
    data: { codeHash: `hash-${nextId()}`, slug, passwordHash: "scrypt$a$b", expiresAt },
  });
}

export function addUser(displayName: string | null, username: string | null = null) {
  return prisma.user.create({ data: { telegramUserId: `user-${nextId()}`, displayName, username } });
}

type ExpenseOptions = { description?: string; telegramMessageId?: bigint; itemIndex?: number };

export function addExpense(
  groupId: string,
  userId: string,
  amount: string,
  createdAt: string,
  options: ExpenseOptions = {},
) {
  return prisma.expense.create({
    data: {
      groupId,
      userId,
      amount,
      description: options.description ?? "milk",
      telegramMessageId: options.telegramMessageId ?? BigInt(nextId()),
      itemIndex: options.itemIndex ?? 0,
      createdAt: new Date(createdAt),
    },
  });
}

export function addCollection(
  groupId: string,
  label: string,
  month: string,
  amountPerPerson: string,
  createdAt = `${month}-01T03:00:00.000Z`,
) {
  return prisma.collection.create({
    data: { groupId, label, month, amountPerPerson, createdAt: new Date(createdAt) },
  });
}

export function addPayment(groupId: string, collectionId: string, userId: string, amount: string, paidAt: string) {
  return prisma.contribution.create({
    data: { groupId, collectionId, userId, amount, paidAt: new Date(paidAt) },
  });
}

export function addSwap(groupId: string, userId: string, item: string, swappedAt: string) {
  return prisma.swap.create({ data: { groupId, userId, item, swappedAt: new Date(swappedAt) } });
}
