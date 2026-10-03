import { Prisma } from "../../generated/prisma/client";
import { earliestMonth } from "../months";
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
    async monthTotals(start, end) {
      const paid = (paidAt: { gte?: Date; lt: Date }) =>
        prisma.contribution.aggregate({ where: { groupId, paidAt }, _sum: { amount: true } });
      const spent = (createdAt: { gte?: Date; lt: Date }) =>
        prisma.expense.aggregate({ where: { groupId, createdAt }, _sum: { amount: true } });
      const [paidBefore, spentBefore, paidIn, spentIn] = await Promise.all([
        paid({ lt: start }),
        spent({ lt: start }),
        paid({ gte: start, lt: end }),
        spent({ gte: start, lt: end }),
      ]);
      return {
        openingBalance: room.openingBalance,
        paidBefore: paidBefore._sum.amount ?? ZERO,
        spentBefore: spentBefore._sum.amount ?? ZERO,
        paidIn: paidIn._sum.amount ?? ZERO,
        spent: spentIn._sum.amount ?? ZERO,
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
    async firstMonth() {
      const [expense, payment, collection] = await Promise.all([
        prisma.expense.findFirst({ where: { groupId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
        prisma.contribution.findFirst({ where: { groupId }, orderBy: { paidAt: "asc" }, select: { paidAt: true } }),
        prisma.collection.findFirst({ where: { groupId }, orderBy: { month: "asc" }, select: { month: true } }),
      ]);
      return earliestMonth(
        [expense?.createdAt, payment?.paidAt].filter((at): at is Date => at !== undefined),
        collection ? [collection.month] : [],
      );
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
