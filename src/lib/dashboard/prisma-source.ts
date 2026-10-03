import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../prisma";
import type { DashboardSource } from "./source";
import { deriveMembers } from "./standings";

type Room = { id: string; openingBalance: Prisma.Decimal };

const ZERO = new Prisma.Decimal(0);

const userSelect = { id: true, displayName: true, username: true } satisfies Prisma.UserSelect;
const posterSelect = { userId: true, user: { select: userSelect } } as const;
const expenseSelect = {
  id: true,
  amount: true,
  description: true,
  createdAt: true,
  user: { select: userSelect },
} satisfies Prisma.ExpenseSelect;
const contributionSelect = { id: true, userId: true, amount: true, paidAt: true } satisfies Prisma.ContributionSelect;
const collectionSelect = {
  id: true,
  label: true,
  month: true,
  amountPerPerson: true,
  contributions: { select: contributionSelect },
} satisfies Prisma.CollectionSelect;
const paymentSelect = {
  ...contributionSelect,
  user: { select: userSelect },
  collection: { select: { label: true, month: true } },
} satisfies Prisma.ContributionSelect;

// One message can hold several items; keep them in message order
const newestExpensesFirst: Prisma.ExpenseOrderByWithRelationInput[] = [{ createdAt: "desc" }, { itemIndex: "asc" }];

export function prismaSource(room: Room): DashboardSource {
  const groupId = room.id;

  return {
    async potTotals() {
      const [paidIn, spent] = await Promise.all([
        prisma.contribution.aggregate({ where: { groupId }, _sum: { amount: true } }),
        prisma.expense.aggregate({ where: { groupId }, _sum: { amount: true } }),
      ]);
      return {
        openingBalance: room.openingBalance,
        paidIn: paidIn._sum.amount ?? ZERO,
        spent: spent._sum.amount ?? ZERO,
      };
    },
    async members() {
      const [spenders, payers, swappers] = await Promise.all([
        prisma.expense.findMany({ where: { groupId }, distinct: ["userId"], select: posterSelect }),
        prisma.contribution.findMany({ where: { groupId }, distinct: ["userId"], select: posterSelect }),
        prisma.swap.findMany({ where: { groupId }, distinct: ["userId"], select: posterSelect }),
      ]);
      return deriveMembers([...spenders, ...payers, ...swappers].map((row) => row.user));
    },
    async allCollections() {
      return prisma.collection.findMany({ where: { groupId }, orderBy: { createdAt: "asc" }, select: collectionSelect });
    },
    async collectionsForMonth(month) {
      return prisma.collection.findMany({
        where: { groupId, month },
        orderBy: { createdAt: "asc" },
        select: collectionSelect,
      });
    },
    async firstCollectionMonth() {
      const first = await prisma.collection.findFirst({
        where: { groupId },
        orderBy: { month: "asc" },
        select: { month: true },
      });
      return first?.month ?? null;
    },
    async latestExpenses(limit) {
      return prisma.expense.findMany({
        where: { groupId },
        orderBy: newestExpensesFirst,
        take: limit,
        select: expenseSelect,
      });
    },
    async expensesBetween(start, end) {
      return prisma.expense.findMany({
        where: { groupId, createdAt: { gte: start, lt: end } },
        orderBy: newestExpensesFirst,
        select: expenseSelect,
      });
    },
    async latestPayments(limit) {
      return prisma.contribution.findMany({
        where: { groupId },
        orderBy: { paidAt: "desc" },
        take: limit,
        select: paymentSelect,
      });
    },
    async paymentsForMonth(month) {
      return prisma.contribution.findMany({
        where: { groupId, collection: { month } },
        orderBy: { paidAt: "desc" },
        select: paymentSelect,
      });
    },
    async swaps() {
      return prisma.swap.findMany({
        where: { groupId },
        orderBy: { swappedAt: "asc" },
        select: { id: true, item: true, swappedAt: true },
      });
    },
  };
}
