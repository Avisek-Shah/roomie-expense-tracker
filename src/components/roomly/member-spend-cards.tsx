import Link from "next/link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import type { MemberSpendView } from "@/lib/dashboard/views";
import { expensesHref, type ExpensesQuery } from "./expenses-href";

export function MemberSpendCards({
  members,
  query,
}: {
  members: MemberSpendView[];
  query: ExpensesQuery;
}) {
  return (
    <nav aria-label="Spent by member" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {members.map((member) => {
        const selected = member.id === query.member;
        return (
          <Item
            key={member.id}
            variant="outline"
            className="bg-card aria-[current=true]:border-primary aria-[current=true]:bg-muted"
            aria-current={selected}
            // Clicking the selected member again shows everyone
            render={<Link href={expensesHref({ ...query, member: selected ? null : member.id })} scroll={false} />}
          >
            <ItemMedia>
              <Avatar>
                <AvatarFallback className="bg-secondary text-secondary-foreground">
                  {member.initials}
                </AvatarFallback>
              </Avatar>
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{member.name}</ItemTitle>
              <ItemDescription>{member.count}</ItemDescription>
            </ItemContent>
            <ItemActions className="flex-col items-end gap-0.5 tabular-nums">
              <span className="font-medium">{member.total}</span>
              <span className="text-xs text-muted-foreground">
                {member.share}
              </span>
            </ItemActions>
          </Item>
        );
      })}
    </nav>
  );
}
