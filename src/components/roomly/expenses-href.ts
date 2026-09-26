import type { DayRange } from "@/lib/day-ranges";

export type ExpensesQuery = DayRange & {
  member: string | null;
  preview?: string | string[];
};

export function expensesHref({ from, to, member, preview }: ExpensesQuery) {
  const params = new URLSearchParams({ from, to });
  if (member) params.set("member", member);
  if (typeof preview === "string") params.set("preview", preview);
  return `?${params}`;
}
