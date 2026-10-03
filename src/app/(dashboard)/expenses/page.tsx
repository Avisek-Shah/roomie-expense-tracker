import type { Metadata } from "next";
import { IconInfoCircle, IconReceipt } from "@tabler/icons-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BotCommand } from "@/components/roomly/bot-command";
import { ExpenseItems } from "@/components/roomly/expense-items";
import { expensesHref, type ExpensesQuery } from "@/components/roomly/expenses-href";
import { MemberFilter } from "@/components/roomly/member-filter";
import { MemberSpendCards } from "@/components/roomly/member-spend-cards";
import { MonthSwitcher } from "@/components/roomly/month-switcher";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";
import { bsMonthBounds } from "@/lib/bs";
import { dashboardSource } from "@/lib/dashboard/source";
import { sum } from "@/lib/dashboard/standings";
import {
  countLabel,
  groupExpensesByDay,
  memberSpendViews,
  type ExpenseDayView,
} from "@/lib/dashboard/views";
import { formatMoney } from "@/lib/format";
import { isCurrentMonth, monthName, resolveMonth } from "@/lib/months";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({
  searchParams,
}: PageProps<"/expenses">) {
  const { month: monthParam, member: memberParam, preview } = await searchParams;
  const now = new Date();
  const month = resolveMonth(monthParam, now);
  const { start, end } = bsMonthBounds(month);
  const source = await dashboardSource(preview, now);
  const [rows, members, floor] = await Promise.all([
    source.expensesBetween(start, end),
    source.members(),
    source.firstMonth(),
  ]);
  const spenders = memberSpendViews(rows, members);
  const selected = spenders.find((spender) => spender.id === memberParam) ?? null;
  const query: ExpensesQuery = { month, member: selected?.id ?? null, preview };
  const expenses = selected ? rows.filter((row) => row.user.id === selected.id) : rows;
  const days = groupExpensesByDay(expenses, now);
  const total = formatMoney(sum(expenses.map((expense) => expense.amount)));
  const monthLabel = monthName(month);

  return (
    <>
      <PageHeader
        title="Expenses"
        action={
          <MonthSwitcher
            month={month}
            now={now}
            floor={floor}
            hrefFor={(target) => expensesHref({ ...query, month: target })}
          />
        }
      />
      <PageBody>
        {rows.length === 0 ? (
          <ExpensesEmpty monthLabel={monthLabel} showHint={isCurrentMonth(month, now)} />
        ) : (
          <>
            <MemberSpendCards members={spenders} query={query} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {selected ? `${selected.name} spent ` : "Spent "}
                <span className="font-medium text-foreground tabular-nums">
                  {total}
                </span>{" "}
                · {countLabel(expenses.length)}
              </p>
              <MemberFilter members={spenders} query={query} />
            </div>
            {expenses.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>
                    {selected?.name} spent nothing in {monthLabel}
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <>
                <ExpenseDayList days={days} />
                <ExpenseTable days={days} total={total} />
              </>
            )}
          </>
        )}
        <Alert>
          <IconInfoCircle />
          <AlertDescription>
            To fix or remove an entry, edit the message in Telegram.
          </AlertDescription>
        </Alert>
      </PageBody>
    </>
  );
}

function ExpensesEmpty({ monthLabel, showHint }: { monthLabel: string; showHint: boolean }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconReceipt />
        </EmptyMedia>
        <EmptyTitle>No expenses in {monthLabel}</EmptyTitle>
        <EmptyDescription>
          {showHint ? (
            <>
              In the group, send <BotCommand>200 milk</BotCommand>
            </>
          ) : (
            "Nothing was recorded that month."
          )}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function ExpenseDayList({ days }: { days: ExpenseDayView[] }) {
  return (
    <div className="flex flex-col gap-3 md:hidden">
      {days.map((day) => (
        <section key={day.label} aria-label={day.label}>
          {/* Sits just under the 56px mobile top bar while scrolling */}
          <h2 className="sticky top-14 bg-background py-2 text-xs font-medium text-muted-foreground">
            {day.label}
          </h2>
          <Card size="sm">
            <CardContent>
              <ExpenseItems expenses={day.expenses} timeOnly />
            </CardContent>
          </Card>
        </section>
      ))}
    </div>
  );
}

function ExpenseTable({ days, total }: { days: ExpenseDayView[]; total: string }) {
  const expenses = days.flatMap((day) => day.expenses);

  return (
    <Card className="hidden md:flex">
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">When</TableHead>
              <TableHead scope="col">Who</TableHead>
              <TableHead scope="col">What</TableHead>
              <TableHead scope="col" className="text-right">
                Amount
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.map((expense) => (
              <TableRow key={expense.id}>
                <TableCell className="text-muted-foreground">
                  {expense.at}
                </TableCell>
                <TableCell>{expense.who}</TableCell>
                <TableCell className="max-w-80 truncate" title={expense.what}>
                  {expense.what}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {expense.amount}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3}>Total</TableCell>
              <TableCell className="text-right tabular-nums">{total}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
}
