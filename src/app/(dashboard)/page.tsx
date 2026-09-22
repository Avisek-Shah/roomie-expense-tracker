import Link from "next/link";
import {
  IconCircleCheck,
  IconReceipt,
  IconRefresh,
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
import {
  latestExpenses,
  payments,
  pot,
  stillOwed,
  supplies,
  updatedAt,
  type Owed,
} from "@/lib/mock-data";

export default function HomePage() {
  return (
    <>
      <PageHeader
        title="Home"
        action={
          <Button variant="outline" size="lg">
            <IconRefresh data-icon="inline-start" />
            Refresh
          </Button>
        }
      />
      <PageBody>
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <div className="flex flex-col gap-3 md:gap-4">
            <PotCard pot={pot} />
            {pot.overBudget && (
              <OverBudgetAlert
                each={pot.overBudget.each}
                command={pot.overBudget.command}
              />
            )}
            <StillOwedCard owed={stillOwed} />
          </div>
          <div className="flex flex-col gap-3 md:gap-4">
            <LatestExpensesCard />
            <LatestPaymentsCard />
          </div>
          <SuppliesStrip className="md:col-span-2" />
        </div>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          Updated {updatedAt}
        </p>
      </PageBody>
    </>
  );
}

function StillOwedCard({ owed }: { owed: Owed[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Still owed</CardTitle>
        <CardDescription>Unpaid shares from every month</CardDescription>
      </CardHeader>
      <CardContent>
        {owed.length === 0 ? (
          <Item variant="muted">
            <ItemMedia variant="icon">
              <IconCircleCheck />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Everyone is paid up</ItemTitle>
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

function LatestExpensesCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Latest expenses</CardTitle>
        <CardAction>
          <SeeAllLink href="/expenses" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {latestExpenses.length === 0 ? (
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
          <ExpenseItems expenses={latestExpenses} />
        )}
      </CardContent>
    </Card>
  );
}

function LatestPaymentsCard() {
  const latestPayments = payments.slice(0, 5);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Latest payments</CardTitle>
        <CardAction>
          <SeeAllLink href="/collections" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {latestPayments.length === 0 ? (
          <Empty className="p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconWallet />
              </EmptyMedia>
              <EmptyTitle>No payments yet</EmptyTitle>
              <EmptyDescription>
                Pay into a collection with{" "}
                <BotCommand>/paid 1500 grocery</BotCommand>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <PaymentItems payments={latestPayments} />
        )}
      </CardContent>
    </Card>
  );
}

function SuppliesStrip({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Supplies</CardTitle>
        <CardAction>
          <SeeAllLink href="/supplies" />
        </CardAction>
      </CardHeader>
      <CardContent>
        <ItemGroup className="grid gap-3 sm:grid-cols-2">
          {supplies.map(({ id, name, icon: Icon, day, lastLasted }) => (
            <Item key={id} role="listitem" variant="muted">
              <ItemMedia variant="icon">
                <Icon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {name}: day {day}
                </ItemTitle>
                <ItemDescription>Last one {lastLasted}</ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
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
