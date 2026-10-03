import type { Prisma } from "../generated/prisma/client";

const KATHMANDU_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kathmandu",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function kathmanduDay(date: Date): string {
  return KATHMANDU_DAY.format(date);
}

export type CollectionStanding = {
  month: string;
  amountPerPerson: Prisma.Decimal;
  // The sender's total so far toward this collection.
  paid: Prisma.Decimal;
};

// Labels repeat monthly: settle the oldest month still owed, else this month's.
export function pickCollection<T extends CollectionStanding>(collections: T[], month: string): T | null {
  const oldestFirst = [...collections].sort((a, b) => a.month.localeCompare(b.month));
  const owed = oldestFirst.find((collection) => collection.paid.lt(collection.amountPerPerson));
  // An extra on last month never moves forward, so it would look unpaid forever
  return owed ?? oldestFirst.find((collection) => collection.month === month) ?? null;
}
