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
import { MonthSwitcher } from "@/components/roomly/month-switcher";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";
import { expenseDays, expenseSummary, month } from "@/lib/mock-data";

export const metadata: Metadata = { title: "Expenses" };

export default function ExpensesPage() {
  return (
    <>
      <PageHeader
        title="Expenses"
        action={
          <MonthSwitcher label={month.label} previousHref={month.previousHref} />
        }
      />
      <PageBody>
        {expenseDays.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconReceipt />
              </EmptyMedia>
              <EmptyTitle>No expenses in September yet</EmptyTitle>
              <EmptyDescription>
                In the group, send <BotCommand>200 milk</BotCommand>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Spent{" "}
              <span className="font-medium text-foreground tabular-nums">
                {expenseSummary.spent}
              </span>{" "}
              · {expenseSummary.count}
            </p>
            <ExpenseDayList />
            <ExpenseTable />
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

function ExpenseDayList() {
  return (
    <div className="flex flex-col gap-3 md:hidden">
      {expenseDays.map((day) => (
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

function ExpenseTable() {
  const expenses = expenseDays.flatMap((day) => day.expenses);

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
              <TableCell colSpan={3}>Month total</TableCell>
              <TableCell className="text-right tabular-nums">
                {expenseSummary.spent}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
}
