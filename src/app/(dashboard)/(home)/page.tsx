import Link from "next/link";
import {
  IconCash,
  IconCircleCheck,
  IconPackage,
  IconReceipt,
  IconWallet,
} from "@tabler/icons-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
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
  ItemTitle,
} from "@/components/ui/item";
import { BotCommand } from "@/components/roomly/bot-command";
import { ExpenseItems } from "@/components/roomly/expense-items";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";
import { PaymentItems } from "@/components/roomly/payment-items";
import { OverBudgetAlert, PotCard } from "@/components/roomly/pot-card";
import { RefreshButton } from "@/components/roomly/refresh-button";
import { SupplyIcon } from "@/components/roomly/supply-icon";
import { bsMonthBounds, bsMonthOf } from "@/lib/bs";
import { dashboardSource } from "@/lib/dashboard/source";
import { monthPot, potSummary, stillOwed, sum } from "@/lib/dashboard/standings";
import {
  expenseView,
  owedView,
  paymentView,
  potView,
  supplyViews,
  type ExpenseView,
  type OwedView,
  type PaymentView,
  type SupplyView,
} from "@/lib/dashboard/views";
import { formatTime } from "@/lib/format";

const LATEST_LIMIT = 5;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { preview } = await searchParams;
  const now = new Date();
  const month = bsMonthOf(now);
  const { start, end } = bsMonthBounds(month);
  const source = await dashboardSource(preview, now);
  const [totals, members, collections, latestExpenses, latestPayments, swaps] =
    await Promise.all([
      source.monthTotals(start, end),
      source.members(),
      source.allCollections(),
      source.latestExpenses(LATEST_LIMIT),
      source.latestPayments(LATEST_LIMIT),
      source.swaps(),
    ]);
  const owedShares = stillOwed(collections, members);
  const owedTotal = sum(owedShares.map((share) => share.amount));
  const pot = potView(potSummary(monthPot(totals), members.length, owedTotal), month, true);
  const owed = owedShares.map(owedView);

  return (
    <>
      <PageHeader title="Home" action={<RefreshButton />} />
      <PageBody>
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <div className="flex flex-col gap-3 md:gap-4">
            <PotCard pot={pot} />
            {pot.overspent && (
              <OverBudgetAlert
                each={pot.overspent.each}
                command={pot.overspent.command}
              />
            )}
            <StillOwedCard hasCollections={collections.length > 0} owed={owed} />
          </div>
          <div className="flex flex-col gap-3 md:gap-4">
            <LatestExpensesCard
              expenses={latestExpenses.map((row) => expenseView(row, now))}
            />
            <LatestPaymentsCard
              payments={latestPayments.map((row) => paymentView(row, now))}
            />
          </div>
          <SuppliesStrip supplies={supplyViews(swaps, now)} className="md:col-span-2" />
        </div>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          Updated {formatTime(now)}
        </p>
      </PageBody>
    </>
  );
}

function StillOwedCard({
  hasCollections,
  owed,
}: {
  hasCollections: boolean;
  owed: OwedView[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Still owed</CardTitle>
        <CardDescription>Unpaid shares from every month</CardDescription>
      </CardHeader>
      <CardContent>
        {!hasCollections ? (
          <Empty className="p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconWallet />
              </EmptyMedia>
              <EmptyTitle>No collections yet</EmptyTitle>
              <EmptyDescription>
                Start one in the group:{" "}
                <BotCommand>/collect grocery 1500</BotCommand>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : owed.length === 0 ? (
          <Item variant="muted">
            <ItemMedia variant="icon">
              <IconCircleCheck className="text-success" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>All settled</ItemTitle>
              <ItemDescription>No unpaid shares right now.</ItemDescription>
            </ItemContent>
          </Item>
        ) : (
          <ItemGroup className="gap-0">
            {owed.map((person) => (
              <Item key={person.id} role="listitem" className="px-0">
                <ItemMedia>
                  <Avatar>
                    <AvatarFallback className="bg-secondary text-secondary-foreground">
                      {person.initials}
                    </AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{person.name}</ItemTitle>
                  <ItemDescription>{person.label}</ItemDescription>
                </ItemContent>
                <ItemActions className="font-medium text-destructive tabular-nums">
                  {person.amount}
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </CardContent>
    </Card>
  );
}

function LatestExpensesCard({ expenses }: { expenses: ExpenseView[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Latest expenses</CardTitle>
        <CardAction>
          <SeeAllLink href="/expenses" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {expenses.length === 0 ? (
          <Empty className="p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconReceipt />
              </EmptyMedia>
              <EmptyTitle>No expenses yet</EmptyTitle>
              <EmptyDescription>
                In the group, send <BotCommand>200 milk</BotCommand>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ExpenseItems expenses={expenses} />
        )}
      </CardContent>
    </Card>
  );
}

function LatestPaymentsCard({ payments }: { payments: PaymentView[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Latest payments</CardTitle>
        <CardAction>
          <SeeAllLink href="/collections" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {payments.length === 0 ? (
          <Empty className="p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconCash />
              </EmptyMedia>
              <EmptyTitle>No payments yet</EmptyTitle>
              <EmptyDescription>
                Pay into a collection with{" "}
                <BotCommand>/paid 1500 grocery</BotCommand>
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

function SuppliesStrip({
  supplies,
  className,
}: {
  supplies: SupplyView[];
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Supplies</CardTitle>
        <CardAction>
          <SeeAllLink href="/supplies" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {supplies.length === 0 ? (
          <Empty className="p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconPackage />
              </EmptyMedia>
              <EmptyTitle>Nothing tracked yet</EmptyTitle>
              <EmptyDescription>
                Send <BotCommand>/new gas</BotCommand> when a fresh cylinder
                goes into use.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemGroup className="grid gap-3 sm:grid-cols-2">
            {supplies.map(({ id, item, name, day, history: [last] }) => (
              <Item key={id} role="listitem" variant="muted">
                <ItemMedia variant="icon">
                  <SupplyIcon item={item} />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    {name}: day {day}
                  </ItemTitle>
                  <ItemDescription>
                    {last ? `Last one ${last.days}` : "First one tracked"}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        )}
      </CardContent>
    </Card>
  );
}

function SeeAllLink({ href }: { href: string }) {
  return (
    <Button
      variant="link"
      size="sm"
      nativeButton={false}
      render={<Link href={href} />}
    >
      See all
    </Button>
  );
}
