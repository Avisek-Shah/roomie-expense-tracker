import { Fragment } from "react";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item";
import type { ExpenseView } from "@/lib/dashboard/views";

export function ExpenseItems({
  expenses,
  timeOnly = false,
}: {
  expenses: ExpenseView[];
  // Day-grouped lists already show the day in the heading
  timeOnly?: boolean;
}) {
  return (
    <ItemGroup className="gap-0">
      {expenses.map((expense, index) => (
        <Fragment key={expense.id}>
          {index > 0 && <ItemSeparator className="my-0" />}
          <Item role="listitem" className="px-0">
            <ItemContent>
              <ItemTitle className="line-clamp-2">{expense.what}</ItemTitle>
              <ItemDescription>
                {expense.who} · {timeOnly ? expense.time : expense.at}
              </ItemDescription>
            </ItemContent>
            <ItemActions className="font-medium tabular-nums">
              {expense.amount}
            </ItemActions>
          </Item>
        </Fragment>
      ))}
    </ItemGroup>
  );
}
