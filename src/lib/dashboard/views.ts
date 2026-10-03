import { formatBsDay } from "../bs";
import { kathmanduDay } from "../collections";
import { displayName, formatDayLabel, formatMoney, formatTime, formatWhen, initials } from "../format";
import { capitalize } from "../messages";
import { monthName } from "../months";
import { daysBetween, lastedDays } from "../swaps";
import type { CollectionRow, ExpenseRow, PaymentRow, SwapRow, UserRow } from "./rows";
import {
  collectionShares,
  sum,
  type MemberShare,
  type OwedShare,
  type PotSummary,
  type ShareStatus,
} from "./standings";

export type ExpenseView = { id: string; what: string; who: string; at: string; time: string; amount: string };
export type ExpenseDayView = { label: string; expenses: ExpenseView[] };
export type MemberSpendView = { id: string; name: string; initials: string; total: string; share: string; count: string };
export type PaymentView = { id: string; who: string; collection: string; when: string; amount: string };
export type OwedView = { id: string; name: string; initials: string; label: string; amount: string };
export type MemberView = { id: string; name: string; initials: string; status: ShareStatus; note: string };
export type CollectionView = {
  id: string;
  name: string;
  each: string;
  paidCount: number;
  memberCount: number;
  collected: string;
  target: string;
  members: MemberView[];
};
export type PotView = {
  title: string;
  current: boolean;
  over: boolean;
  status: string;
  headline: string;
  opening: string;
  paidIn: string;
  spent: string;
  overspent: { each: string; command: string } | null;
};

export function countLabel(count: number): string {
  return count === 1 ? "1 item" : `${count} items`;
}

export function expenseView(row: ExpenseRow, now: Date): ExpenseView {
  return {
    id: row.id,
    what: row.description,
    who: displayName(row.user),
    at: formatWhen(row.createdAt, now),
    time: formatTime(row.createdAt),
    amount: formatMoney(row.amount),
  };
}

// Rows arrive newest first, so one day's rows are already together
export function groupExpensesByDay(rows: ExpenseRow[], now: Date): ExpenseDayView[] {
  const days: ExpenseDayView[] = [];
  for (const row of rows) {
    const label = formatDayLabel(row.createdAt, now);
    const day = days.at(-1);
    if (day?.label === label) day.expenses.push(expenseView(row, now));
    else days.push({ label, expenses: [expenseView(row, now)] });
  }
  return days;
}

// Members who spent nothing still get a row, so the whole room shows
export function memberSpendViews(rows: ExpenseRow[], members: UserRow[]): MemberSpendView[] {
  const byUser = new Map(members.map((user) => [user.id, { user, rows: [] as ExpenseRow[] }]));
  for (const row of rows) {
    const entry = byUser.get(row.user.id) ?? { user: row.user, rows: [] };
    entry.rows.push(row);
    byUser.set(row.user.id, entry);
  }
  const grandTotal = sum(rows.map((row) => row.amount));
  return [...byUser.values()]
    .map(({ user, rows: userRows }) => ({ user, count: userRows.length, total: sum(userRows.map((row) => row.amount)) }))
    .sort((a, b) => b.total.comparedTo(a.total))
    .map(({ user, count, total }) => {
      const name = displayName(user);
      return {
        id: user.id,
        name,
        initials: initials(name),
        total: formatMoney(total),
        share: grandTotal.isZero() ? "0%" : `${total.div(grandTotal).times(100).toFixed(0)}%`,
        count: countLabel(count),
      };
    });
}

export function paymentView(row: PaymentRow, now: Date): PaymentView {
  return {
    id: row.id,
    who: displayName(row.user),
    collection: capitalize(row.collection.label),
    when: formatWhen(row.paidAt, now),
    amount: formatMoney(row.amount),
  };
}

export function owedView(share: OwedShare): OwedView {
  const name = displayName(share.user);
  return {
    id: `${share.user.id}-${share.month}-${share.label}`,
    name,
    initials: initials(name),
    label: `${capitalize(share.label)} · ${monthName(share.month)}`,
    amount: formatMoney(share.amount),
  };
}

export function earlierOwedLine(share: OwedShare): string {
  return `${displayName(share.user)} still owes ${formatMoney(share.amount)} for ${capitalize(share.label)} (${monthName(share.month)}).`;
}

function memberNote(share: MemberShare, now: Date): string {
  const lastPaid = share.lastPaidAt ? formatBsDay(share.lastPaidAt, now) : "";
  switch (share.status) {
    case "paid":
      return `Paid ${lastPaid}`;
    case "partial":
      return `${formatMoney(share.paid)} of ${formatMoney(share.due)} · last paid ${lastPaid}`;
    case "extra":
      return `${formatMoney(share.paid.minus(share.due))} extra · last paid ${lastPaid}`;
    case "owes":
      return `Owes ${formatMoney(share.due)}`;
  }
}

export function collectionView(row: CollectionRow, members: UserRow[], now: Date): CollectionView {
  const shares = collectionShares(row, members);
  return {
    id: row.id,
    name: capitalize(row.label),
    each: `${formatMoney(row.amountPerPerson)} each`,
    paidCount: shares.filter((share) => share.status === "paid" || share.status === "extra").length,
    memberCount: members.length,
    collected: formatMoney(sum(row.contributions.map((contribution) => contribution.amount))),
    target: formatMoney(row.amountPerPerson.times(members.length)),
    members: shares.map((share) => {
      const name = displayName(share.user);
      return { id: share.user.id, name, initials: initials(name), status: share.status, note: memberNote(share, now) };
    }),
  };
}

export function potView(pot: PotSummary, month: string, current: boolean): PotView {
  const over = pot.shortBy !== null;
  const overBy = pot.shortBy ? formatMoney(pot.shortBy) : "";
  return {
    title: monthName(month),
    current,
    over,
    status: current ? (over ? "Over budget" : "Left") : over ? "Closed over" : "Closing",
    headline: over ? `${current ? "Over" : "Closed over"} by ${overBy}` : formatMoney(pot.left),
    opening: formatMoney(pot.openingBalance),
    paidIn: formatMoney(pot.paidIn),
    spent: formatMoney(pot.spent),
    // A past month can no longer be topped up with /collect
    overspent: current && pot.collectEach
      ? { each: formatMoney(pot.collectEach), command: `/collect extra ${pot.collectEach.toFixed(0)}` }
      : null,
  };
}

export type SupplyRunView = { id: string; range: string; days: string };
export type SupplyView = { id: string; item: string; name: string; since: string; day: number; history: SupplyRunView[] };

function dayCount(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

// Rows arrive oldest first; each /new ends the item's previous run
export function supplyViews(swaps: SwapRow[], now: Date): SupplyView[] {
  const byItem = new Map<string, SwapRow[]>();
  for (const swap of swaps) byItem.set(swap.item, [...(byItem.get(swap.item) ?? []), swap]);

  return [...byItem.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([item, runs]) => {
      const days = runs.map((swap) => kathmanduDay(swap.swappedAt));
      const labels = runs.map((swap) => formatBsDay(swap.swappedAt, now));
      const start = days.at(-1)!;
      return {
        id: runs.at(-1)!.id,
        item,
        name: capitalize(item),
        since: labels.at(-1)!,
        // The swap day itself is day 1
        day: daysBetween(start, kathmanduDay(now)) + 1,
        history: lastedDays(runs.map((swap) => swap.swappedAt))
          .map((length, index) => ({
            id: runs[index].id,
            range: `${labels[index]} → ${labels[index + 1]}`,
            days: dayCount(length),
          }))
          .reverse(),
      };
    });
}
