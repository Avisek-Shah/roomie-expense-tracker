"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { expensesHref, type ExpensesQuery } from "./expenses-href";

const EVERYONE = "everyone";

export function MemberFilter({
  members,
  query,
}: {
  members: { id: string; name: string }[];
  query: ExpensesQuery;
}) {
  const router = useRouter();
  const items = [
    { value: EVERYONE, label: "Everyone" },
    ...members.map((member) => ({ value: member.id, label: member.name })),
  ];

  return (
    <Select
      items={items}
      value={query.member ?? EVERYONE}
      onValueChange={(value) =>
        router.push(expensesHref({ ...query, member: value === EVERYONE ? null : value }), { scroll: false })
      }
    >
      <SelectTrigger aria-label="Member" className="h-11 min-w-36 md:h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
