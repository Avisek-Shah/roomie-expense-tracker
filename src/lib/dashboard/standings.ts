import { Prisma } from "../../generated/prisma/browser";
import { displayName } from "../format";
import type { CollectionRow, Decimal, MonthTotals, PotTotals, UserRow } from "./rows";

const ZERO = new Prisma.Decimal(0);

export type ShareStatus = "paid" | "partial" | "owes" | "extra";

export type MemberShare = {
  user: UserRow;
  paid: Decimal;
  due: Decimal;
  status: ShareStatus;
  lastPaidAt: Date | null;
};

export type OwedShare = { user: UserRow; label: string; month: string; amount: Decimal };

export type PotSummary = PotTotals & {
  left: Decimal;
  shortBy: Decimal | null;
  collectEach: Decimal | null;
};

export function sum(amounts: Decimal[]): Decimal {
  return amounts.reduce((total, amount) => total.plus(amount), ZERO);
}

export function shareStatus(paid: Decimal, due: Decimal): ShareStatus {
  if (paid.isZero()) return "owes";
  if (paid.lt(due)) return "partial";
  return paid.gt(due) ? "extra" : "paid";
}

// No membership table yet: anyone who ever posted counts as a roommate
export function deriveMembers(posters: UserRow[]): UserRow[] {
  const byId = new Map(posters.map((user) => [user.id, user]));
  return [...byId.values()].sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

export function collectionShares(collection: CollectionRow, members: UserRow[]): MemberShare[] {
  return members.map((user) => {
    const payments = collection.contributions.filter((payment) => payment.userId === user.id);
    const paid = sum(payments.map((payment) => payment.amount));
    const lastPaidAt = payments.reduce<Date | null>(
      (latest, payment) => (latest && latest > payment.paidAt ? latest : payment.paidAt),
      null,
    );
    const due = collection.amountPerPerson;
    return { user, paid, due, status: shareStatus(paid, due), lastPaidAt };
  });
}

export function stillOwed(collections: CollectionRow[], members: UserRow[]): OwedShare[] {
  const owed = collections.flatMap((collection) =>
    collectionShares(collection, members)
      .filter((share) => share.paid.lt(share.due))
      .map((share) => ({
        user: share.user,
        label: collection.label,
        month: collection.month,
        amount: share.due.minus(share.paid),
      })),
  );
  return owed.sort(
    (a, b) =>
      a.month.localeCompare(b.month) ||
      a.label.localeCompare(b.label) ||
      displayName(a.user).localeCompare(displayName(b.user)),
  );
}

// The opening pot is all history before the month; nothing is stored
export function monthPot(totals: MonthTotals): PotTotals {
  return {
    openingBalance: totals.openingBalance.plus(totals.paidBefore).minus(totals.spentBefore),
    paidIn: totals.paidIn,
    spent: totals.spent,
  };
}

export function potSummary(totals: PotTotals, memberCount: number, owedTotal: Decimal): PotSummary {
  const left = totals.openingBalance.plus(totals.paidIn).minus(totals.spent);
  const shortBy = left.lt(0) ? left.neg() : null;
  // Unpaid shares will still come in, so only the rest needs a new collection
  const afterOwed = left.plus(owedTotal);
  const uncovered = afterOwed.lt(0) ? afterOwed.neg() : null;
  return {
    ...totals,
    left,
    shortBy,
    // Whole rupees rounded up, so the gap is always fully covered
    collectEach: uncovered && memberCount > 0 ? uncovered.div(memberCount).ceil() : null,
  };
}
