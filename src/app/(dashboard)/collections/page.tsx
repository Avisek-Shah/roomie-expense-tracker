import type { Metadata } from "next";
import { Fragment } from "react";
import {
  IconAlertTriangle,
  IconCash,
  IconCheck,
  IconUsers,
  IconWallet,
} from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { BotCommand } from "@/components/roomly/bot-command";
import { MonthSwitcher, monthHref } from "@/components/roomly/month-switcher";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";
import { PaymentItems } from "@/components/roomly/payment-items";
import { PotCard } from "@/components/roomly/pot-card";
import { StatusBadge } from "@/components/roomly/status-badge";
import { bsMonthBounds } from "@/lib/bs";
import { dashboardSource } from "@/lib/dashboard/source";
import { monthPot, potSummary, stillOwed, sum } from "@/lib/dashboard/standings";
import {
  collectionView,
  earlierOwedLine,
  paymentView,
  potView,
  type CollectionView,
  type PaymentView,
} from "@/lib/dashboard/views";
import { isCurrentMonth, monthName, resolveMonth } from "@/lib/months";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage({
  searchParams,
}: PageProps<"/collections">) {
  const { month: monthParam, preview } = await searchParams;
  const now = new Date();
  const month = resolveMonth(monthParam, now);
  const { start, end } = bsMonthBounds(month);
  const source = await dashboardSource(preview, now);
  const [totals, collections, allCollections, members, payments, firstMonth] = await Promise.all([
    source.monthTotals(start, end),
    source.collectionsForMonth(month),
    source.allCollections(),
    source.members(),
    source.paymentsForMonth(month),
    source.firstMonth(),
  ]);
  const owed = stillOwed(allCollections, members);
  const owedTotal = sum(owed.map((share) => share.amount));
  const pot = potView(potSummary(monthPot(totals), members.length, owedTotal), month, isCurrentMonth(month, now));
  const earlier = owed.filter((share) => share.month < month);

  return (
    <>
      <PageHeader
        title="Collections"
        action={
          <MonthSwitcher
            month={month}
            now={now}
            floor={firstMonth}
            hrefFor={(target) => monthHref(target, preview)}
          />
        }
      />
      <PageBody>
        <PotCard pot={pot} />
        {earlier.length > 0 && (
          <Alert variant="warning">
            <IconAlertTriangle />
            <AlertTitle>Outstanding from earlier months</AlertTitle>
            <AlertDescription>
              <ul>
                {earlier.map((share) => (
                  <li key={`${share.user.id}-${share.month}-${share.label}`}>
                    {earlierOwedLine(share)}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
        {collections.length === 0 ? (
          <CollectionsEmpty month={month} current={isCurrentMonth(month, now)} />
        ) : (
          <>
            <div className="grid items-start gap-3 md:grid-cols-2 md:gap-4">
              {collections.map((row) => (
                <CollectionCard
                  key={row.id}
                  collection={collectionView(row, members, now)}
                />
              ))}
            </div>
            <PaymentsCard
              month={month}
              payments={payments.map((row) => paymentView(row, now))}
            />
          </>
        )}
        <p className="text-sm text-muted-foreground">
          Only roommates who have posted in the group show up here.
        </p>
      </PageBody>
    </>
  );
}

function CollectionsEmpty({ month, current }: { month: string; current: boolean }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconWallet />
        </EmptyMedia>
        <EmptyTitle>
          No collections in {monthName(month)}
          {current && " yet"}
        </EmptyTitle>
        <EmptyDescription>
          {current ? (
            <>
              Create one in the group:{" "}
              <BotCommand>/collect grocery 1500</BotCommand>
            </>
          ) : (
            "None were created that month."
          )}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function PaymentsCard({ month, payments }: { month: string; payments: PaymentView[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Payments</CardTitle>
        <CardDescription>{`Toward ${monthName(month)} collections, newest first`}</CardDescription>
      </CardHeader>
      <CardContent>
        {payments.length === 0 ? (
          <Empty className="p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconCash />
              </EmptyMedia>
              <EmptyTitle>No payments yet for {monthName(month)}</EmptyTitle>
              <EmptyDescription>
                Pay with <BotCommand>/paid 1500 grocery</BotCommand>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <PaymentItems payments={payments} />
        )}
      </CardContent>
    </Card>
  );
}

function CollectionCard({ collection }: { collection: CollectionView }) {
  const allPaid = collection.paidCount === collection.memberCount;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{collection.name}</CardTitle>
        <CardDescription>{collection.each}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {collection.memberCount === 0 ? (
          <Item variant="muted">
            <ItemMedia variant="icon">
              <IconUsers />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>No roommates yet</ItemTitle>
              <ItemDescription>
                Roommates show up after they post an expense or a payment.
              </ItemDescription>
            </ItemContent>
          </Item>
        ) : (
          <>
            <Progress value={collection.paidCount} max={collection.memberCount}>
              <ProgressLabel className="flex items-center gap-1">
                {allPaid && <IconCheck className="size-4 text-success" />}
                {collection.paidCount} of {collection.memberCount} paid
              </ProgressLabel>
            </Progress>
            <ItemGroup className="gap-0">
              {collection.members.map((member, index) => (
                <Fragment key={member.id}>
                  {index > 0 && <ItemSeparator className="my-0" />}
                  <Item role="listitem" className="px-0">
                    <ItemMedia>
                      <Avatar>
                        <AvatarFallback className="bg-secondary text-secondary-foreground">
                          {member.initials}
                        </AvatarFallback>
                      </Avatar>
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{member.name}</ItemTitle>
                      <ItemDescription>{member.note}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <StatusBadge status={member.status} />
                    </ItemActions>
                  </Item>
                </Fragment>
              ))}
            </ItemGroup>
          </>
        )}
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        <p>
          Collected{" "}
          <span className="font-medium text-foreground tabular-nums">
            {collection.collected}
          </span>{" "}
          of <span className="tabular-nums">{collection.target}</span>
        </p>
      </CardFooter>
    </Card>
  );
}
