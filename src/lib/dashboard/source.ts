import type { Supply } from "../mock-data";
import { buildDataset, type Dataset } from "./fixtures";
import type { CollectionRow, ExpenseRow, PaymentRow, PotTotals, UserRow } from "./rows";
import { deriveMembers, sum } from "./standings";

export type DashboardSource = {
  potTotals(): Promise<PotTotals>;
  members(): Promise<UserRow[]>;
  allCollections(): Promise<CollectionRow[]>;
  collectionsForMonth(month: string): Promise<CollectionRow[]>;
  latestExpenses(limit: number): Promise<ExpenseRow[]>;
  expensesBetween(start: Date, end: Date): Promise<ExpenseRow[]>;
  latestPayments(limit: number): Promise<PaymentRow[]>;
  paymentsForMonth(month: string): Promise<PaymentRow[]>;
  // Pre-formatted mock until Supplies moves to Swap rows
  supplies(): Promise<Supply[]>;
};

const SCENARIOS = ["default", "empty", "unpaid", "settled", "low", "overspent", "day-one", "slow", "error"] as const;
export type Scenario = (typeof SCENARIOS)[number];

// Preview states are a dev tool; production always shows the default data
export function resolveScenario(preview: string | string[] | undefined): Scenario {
  if (process.env.NODE_ENV === "production") return "default";
  return SCENARIOS.find((scenario) => scenario === preview) ?? "default";
}

export async function dashboardSource(
  preview: string | string[] | undefined,
  now = new Date(),
): Promise<DashboardSource> {
  const scenario = resolveScenario(preview);
  if (scenario === "error") throw new Error("Preview: dashboard data failed to load");
  if (scenario === "slow") await new Promise((resolve) => setTimeout(resolve, 1500));
  return mockSource(buildDataset(scenario === "slow" ? "default" : scenario, now));
}

function newestFirst<T>(rows: T[], at: (row: T) => Date): T[] {
  return [...rows].sort((a, b) => at(b).getTime() - at(a).getTime());
}

function mockSource(data: Dataset): DashboardSource {
  const usersById = new Map(data.users.map((user) => [user.id, user]));
  const payments: PaymentRow[] = data.collections.flatMap((collection) =>
    collection.contributions.map((contribution) => ({
      ...contribution,
      user: usersById.get(contribution.userId)!,
      collection: { label: collection.label, month: collection.month },
    })),
  );

  return {
    async potTotals() {
      return {
        openingBalance: data.openingBalance,
        paidIn: sum(payments.map((payment) => payment.amount)),
        spent: sum(data.expenses.map((expense) => expense.amount)),
      };
    },
    async members() {
      return deriveMembers([...data.expenses.map((expense) => expense.user), ...payments.map((payment) => payment.user)]);
    },
    async allCollections() {
      return data.collections;
    },
    async collectionsForMonth(month) {
      return data.collections.filter((collection) => collection.month === month);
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
    async supplies() {
      return data.supplies;
    },
  };
}
