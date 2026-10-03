import { Prisma } from "../../generated/prisma/browser";
import { bsMonthOf, shiftBsMonth } from "../bs";
import type { CollectionRow, ContributionRow, Decimal, ExpenseRow, SwapRow, UserRow } from "./rows";

export type DatasetName = "default" | "empty" | "unpaid" | "settled" | "low" | "overspent" | "day-one";
export type Dataset = {
  openingBalance: Decimal;
  users: UserRow[];
  expenses: ExpenseRow[];
  collections: CollectionRow[];
  swaps: (SwapRow & { user: UserRow })[];
};

const HOUR_MS = 3_600_000;
const d = (value: string) => new Prisma.Decimal(value);

const ram: UserRow = { id: "u1", displayName: "Ram", username: "ram_k" };
const sita: UserRow = { id: "u2", displayName: "Sita", username: null };
const mina: UserRow = { id: "u3", displayName: "Mina", username: "mina" };
const jay: UserRow = { id: "u4", displayName: "Jay", username: "jay_np" };

type At = [days: number, hours: number];
type ExpenseSeed = [id: string, user: UserRow, description: string, amount: string, at: At];
type PaymentSeed = [id: string, collectionId: string, user: UserRow, amount: string, at: At];
type SwapSeed = [id: string, user: UserRow, item: string, at: At];

const EXPENSES: ExpenseSeed[] = [
  ["e1", ram, "milk", "200.00", [0, 2]],
  ["e2", sita, "vegetables for the week", "450.00", [0, 3]],
  ["e3", jay, "rice 25 kg", "2150.00", [1, 2]],
  ["e4", jay, "eggs (30)", "540.00", [1, 2]],
  ["e5", mina, "चिया पत्ती", "240.00", [1, 3]],
  ["e6", sita, "gas refill", "1950.00", [4, 1]],
  ["e7", mina, "toilet paper, dish soap and sponges", "320.00", [4, 2]],
  ["e8", ram, "momo masala", "85.00", [4, 3]],
  ["e9", ram, "groceries for the month", "9800.00", [9, 1]],
  ["e10", sita, "cooking oil 5 L", "1100.00", [35, 2]],
  ["e11", mina, "groceries for the month", "12400.00", [38, 1]],
  ["e12", jay, "wifi bill", "6000.00", [40, 1]],
  ["e13", ram, "gas refill", "1950.00", [45, 1]],
];

const PAYMENTS: PaymentSeed[] = [
  ["p1", "c1", ram, "5000", [8, 1]],
  ["p2", "c1", sita, "5000", [5, 2]],
  ["p3", "c1", mina, "2000", [12, 3]],
  ["p4", "c1", mina, "1000", [7, 2]],
  ["p5", "c1", jay, "5000", [14, 1]],
  ["p6", "c2", sita, "1500", [9, 2]],
  ["p7", "c2", mina, "1500", [10, 1]],
  ["p8", "c2", jay, "1700", [4, 1]],
  ["p9", "c3", ram, "500", [16, 1]],
  ["p10", "c3", sita, "500", [16, 2]],
  ["p11", "c3", mina, "500", [15, 1]],
  ["p12", "c3", jay, "500", [16, 3]],
  ["p13", "c4", ram, "5000", [38, 2]],
  ["p14", "c4", sita, "5000", [39, 1]],
  ["p15", "c4", mina, "5000", [39, 2]],
  ["p16", "c4", jay, "5000", [40, 2]],
  ["p17", "c5", ram, "1230.50", [36, 1]],
  ["p18", "c5", sita, "1500", [37, 1]],
  ["p19", "c5", mina, "1500", [37, 2]],
  ["p20", "c5", jay, "1500", [37, 3]],
];

const SETTLING_PAYMENTS: PaymentSeed[] = [
  ["p21", "c1", mina, "2000", [1, 1]],
  ["p22", "c2", ram, "1500", [2, 1]],
  ["p23", "c5", ram, "269.50", [3, 1]],
];

// Gas and rice have finished runs; water only just started
const SWAPS: SwapSeed[] = [
  ["s1", ram, "gas", [129, 1]],
  ["s2", sita, "gas", [91, 1]],
  ["s3", jay, "gas", [49, 1]],
  ["s4", mina, "gas", [11, 1]],
  ["s5", jay, "rice", [77, 1]],
  ["s6", ram, "rice", [45, 1]],
  ["s7", sita, "rice", [16, 1]],
  ["s8", mina, "water", [0, 1]],
];

const CURRENT_MONTH_COLLECTIONS = ["c1", "c2", "c3"];

// Rows are placed relative to now, so "Today" and this month always have data
export function buildDataset(name: DatasetName, now: Date): Dataset {
  const ago = ([days, hours]: At) => new Date(now.getTime() - (days * 24 + hours) * HOUR_MS);
  const current = bsMonthOf(now);
  const previous = shiftBsMonth(current, -1);

  const expense = ([id, user, description, amount, at]: ExpenseSeed): ExpenseRow => ({
    id,
    user,
    description,
    amount: d(amount),
    createdAt: ago(at),
  });

  const swap = ([id, user, item, at]: SwapSeed) => ({ id, user, item, swappedAt: ago(at) });

  const collections = (payments: PaymentSeed[]): CollectionRow[] =>
    (
      [
        ["c1", "grocery", current, "5000"],
        ["c2", "wifi", current, "1500"],
        ["c3", "gas", current, "500"],
        ["c4", "grocery", previous, "5000"],
        ["c5", "wifi", previous, "1500"],
      ] as const
    ).map(([id, label, month, each]) => ({
      id,
      label,
      month,
      amountPerPerson: d(each),
      contributions: payments
        .filter(([, collectionId]) => collectionId === id)
        .map(([paymentId, , user, amount, at]): ContributionRow => ({
          id: paymentId,
          userId: user.id,
          amount: d(amount),
          paidAt: ago(at),
        })),
    }));

  const base: Dataset = {
    openingBalance: d("1000"),
    users: [ram, sita, mina, jay],
    expenses: EXPENSES.map(expense),
    collections: collections(PAYMENTS),
    swaps: SWAPS.map(swap),
  };

  switch (name) {
    case "default":
      return base;
    case "empty":
      return { openingBalance: d("1000"), users: [], expenses: [], collections: [], swaps: [] };
    case "unpaid":
      return {
        ...base,
        openingBalance: d("20000"),
        collections: collections(PAYMENTS.filter(([, collectionId]) => !CURRENT_MONTH_COLLECTIONS.includes(collectionId))),
      };
    case "settled":
      return { ...base, collections: collections([...PAYMENTS, ...SETTLING_PAYMENTS]) };
    case "low":
      return { ...base, expenses: [...base.expenses, expense(["e14", sita, "gas stove and cylinder", "12245.50", [2, 1]])] };
    case "overspent":
      // Settled first: money still owed would cover the gap and hide the alert
      return {
        ...base,
        collections: collections([...PAYMENTS, ...SETTLING_PAYMENTS]),
        expenses: [...base.expenses, expense(["e14", jay, "fridge repair", "19815.00", [2, 1]])],
      };
    case "day-one":
      return {
        openingBalance: d("1000"),
        users: [],
        expenses: [],
        collections: collections([]).filter((collection) => CURRENT_MONTH_COLLECTIONS.includes(collection.id)),
        swaps: [],
      };
  }
}
