import { earliestMonth } from "../months";
import { buildDataset, type Dataset } from "./fixtures";
import type { CollectionRow, ExpenseRow, MonthTotals, PaymentRow, SwapRow, UserRow } from "./rows";
import { deriveMembers, sum } from "./standings";

export type DashboardSource = {
  monthTotals(start: Date, end: Date): Promise<MonthTotals>;
  members(): Promise<UserRow[]>;
  allCollections(): Promise<CollectionRow[]>;
  collectionsForMonth(month: string): Promise<CollectionRow[]>;
  // Oldest BS month with an expense, a payment or a collection
  firstMonth(): Promise<string | null>;
  latestExpenses(limit: number): Promise<ExpenseRow[]>;
  expensesBetween(start: Date, end: Date): Promise<ExpenseRow[]>;
  latestPayments(limit: number): Promise<PaymentRow[]>;
  paymentsForMonth(month: string): Promise<PaymentRow[]>;
  // Oldest first, so each item's runs come in order
  swaps(): Promise<SwapRow[]>;
};

const SCENARIOS = ["default", "empty", "unpaid", "settled", "low", "overspent", "day-one", "slow", "error"] as const;
export type Scenario = (typeof SCENARIOS)[number];

// Preview states are a dev tool; production always reads the database
export function resolvePreview(preview: string | string[] | undefined): Scenario | null {
  if (process.env.NODE_ENV === "production") return null;
  return SCENARIOS.find((scenario) => scenario === preview) ?? null;
}

export async function dashboardSource(
  preview: string | string[] | undefined,
  now = new Date(),
): Promise<DashboardSource> {
  const scenario = resolvePreview(preview);
  if (!scenario) {
    // Imported here so the fixture-only tests never load Prisma
    const { roomSource } = await import("./room");
    return roomSource();
  }
  if (scenario === "error") throw new Error("Preview: dashboard data failed to load");
  if (scenario === "slow") await new Promise((resolve) => setTimeout(resolve, 1500));
  return memorySource(buildDataset(scenario === "slow" ? "default" : scenario, now));
}

function newestFirst<T>(rows: T[], at: (row: T) => Date): T[] {
  return [...rows].sort((a, b) => at(b).getTime() - at(a).getTime());
}

export function memorySource(data: Dataset): DashboardSource {
  const usersById = new Map(data.users.map((user) => [user.id, user]));
  const payments: PaymentRow[] = data.collections.flatMap((collection) =>
    collection.contributions.map((contribution) => ({
      ...contribution,
      user: usersById.get(contribution.userId)!,
      collection: { label: collection.label, month: collection.month },
    })),
  );

  return {
    async monthTotals(start, end) {
      const before = (at: Date) => at < start;
      const inside = (at: Date) => at >= start && at < end;
      const paid = (keep: (at: Date) => boolean) =>
        sum(payments.filter((payment) => keep(payment.paidAt)).map((payment) => payment.amount));
      const spent = (keep: (at: Date) => boolean) =>
        sum(data.expenses.filter((expense) => keep(expense.createdAt)).map((expense) => expense.amount));
      return {
        openingBalance: data.openingBalance,
        paidBefore: paid(before),
        spentBefore: spent(before),
        paidIn: paid(inside),
        spent: spent(inside),
      };
    },
    async members() {
      return deriveMembers([
        ...data.expenses.map((expense) => expense.user),
        ...payments.map((payment) => payment.user),
        ...data.swaps.map((swap) => swap.user),
      ]);
    },
    async allCollections() {
      return data.collections;
    },
    async collectionsForMonth(month) {
      return data.collections.filter((collection) => collection.month === month);
    },
    async firstMonth() {
      return earliestMonth(
        [...data.expenses.map((expense) => expense.createdAt), ...payments.map((payment) => payment.paidAt)],
        data.collections.map((collection) => collection.month),
      );
    },
    async latestExpenses(limit) {
      return newestFirst(data.expenses, (expense) => expense.createdAt).slice(0, limit);
    },
    async expensesBetween(start, end) {
      const inRange = data.expenses.filter((expense) => expense.createdAt >= start && expense.createdAt < end);
      return newestFirst(inRange, (expense) => expense.createdAt);
    },
    async latestPayments(limit) {
      return newestFirst(payments, (payment) => payment.paidAt).slice(0, limit);
    },
    async paymentsForMonth(month) {
      return newestFirst(
        payments.filter((payment) => payment.collection.month === month),
        (payment) => payment.paidAt,
      );
    },
    async swaps() {
      return [...data.swaps].sort((a, b) => a.swappedAt.getTime() - b.swappedAt.getTime());
    },
  };
}
