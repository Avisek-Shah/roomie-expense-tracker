export type ExpensesQuery = {
  month: string;
  member: string | null;
  preview?: string | string[];
};

export function expensesHref({ month, member, preview }: ExpensesQuery) {
  const params = new URLSearchParams({ month });
  if (member) params.set("member", member);
  if (typeof preview === "string") params.set("preview", preview);
  return `?${params}`;
}
