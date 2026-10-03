import type { Collection, Contribution, Expense, Prisma, Swap, User } from "../../generated/prisma/client";

// Phase 3b Prisma selects must return exactly these shapes
export type Decimal = Prisma.Decimal;
export type UserRow = Pick<User, "id" | "displayName" | "username">;
export type ExpenseRow = Pick<Expense, "id" | "amount" | "description" | "createdAt"> & { user: UserRow };
export type ContributionRow = Pick<Contribution, "id" | "userId" | "amount" | "paidAt">;
export type CollectionRow = Pick<Collection, "id" | "label" | "month" | "amountPerPerson"> & {
  contributions: ContributionRow[];
};
export type PaymentRow = ContributionRow & {
  user: UserRow;
  collection: Pick<Collection, "label" | "month">;
};
export type SwapRow = Pick<Swap, "id" | "item" | "swappedAt">;
export type PotTotals = { openingBalance: Decimal; paidIn: Decimal; spent: Decimal };
export type MonthTotals = {
  openingBalance: Decimal;
  paidBefore: Decimal;
  spentBefore: Decimal;
  paidIn: Decimal;
  spent: Decimal;
};
