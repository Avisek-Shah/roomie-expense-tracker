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
import type { PaymentView } from "@/lib/dashboard/views";

export function PaymentItems({ payments }: { payments: PaymentView[] }) {
  return (
    <ItemGroup className="gap-0">
      {payments.map((payment, index) => (
        <Fragment key={payment.id}>
          {index > 0 && <ItemSeparator className="my-0" />}
          <Item role="listitem" className="px-0">
            <ItemContent>
              <ItemTitle>{payment.who}</ItemTitle>
              <ItemDescription>
                {payment.collection} · {payment.when}
              </ItemDescription>
            </ItemContent>
            <ItemActions className="font-medium tabular-nums">
              {payment.amount}
            </ItemActions>
          </Item>
        </Fragment>
      ))}
    </ItemGroup>
  );
}
