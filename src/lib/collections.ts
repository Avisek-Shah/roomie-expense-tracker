import type { Prisma } from "../generated/prisma/client";

// Collections are named by the roommates' calendar, not the server's.
const KATHMANDU_MONTH = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kathmandu",
  year: "numeric",
  month: "2-digit",
});

export function monthOf(date: Date): string {
  return KATHMANDU_MONTH.format(date);
}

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

// Labels repeat monthly: settle the oldest month still owed, else the latest.
export function pickCollection<T extends CollectionStanding>(collections: T[]): T | null {
  const oldestFirst = [...collections].sort((a, b) => a.month.localeCompare(b.month));
  const owed = oldestFirst.find((collection) => collection.paid.lt(collection.amountPerPerson));
  return owed ?? oldestFirst.at(-1) ?? null;
}
