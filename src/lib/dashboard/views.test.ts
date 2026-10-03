import { describe, expect, it } from "vitest";

import { Prisma } from "../../generated/prisma/browser";
import type { CollectionRow, ExpenseRow, SwapRow, UserRow } from "./rows";
import { potSummary } from "./standings";
import { collectionView, earlierOwedLine, groupExpensesByDay, memberSpendViews, potView, supplyViews } from "./views";

const d = (value: string) => new Prisma.Decimal(value);
const now = new Date("2026-09-24T04:57:00.000Z");
const user = (id: string, name: string): UserRow => ({ id, displayName: name, username: null });
const [jay, mina, ram, sita] = [user("u4", "Jay"), user("u3", "Mina"), user("u1", "Ram"), user("u2", "Sita")];
const members = [jay, mina, ram, sita];
const totals = (opening: string, paidIn: string, spent: string) => ({
  openingBalance: d(opening),
  paidIn: d(paidIn),
  spent: d(spent),
});

describe("collectionView", () => {
  const wifi: CollectionRow = {
    id: "c2",
    label: "wifi",
    month: "2026-09",
    amountPerPerson: d("1500"),
    contributions: [
      { id: "p8", userId: "u4", amount: d("1700"), paidAt: new Date("2026-09-22T03:00:00.000Z") },
      { id: "p7", userId: "u3", amount: d("1500"), paidAt: new Date("2026-09-16T10:00:00.000Z") },
      { id: "p6", userId: "u2", amount: d("1500"), paidAt: new Date("2026-09-17T13:27:00.000Z") },
    ],
  };

  it("builds the card", () => {
    expect(collectionView(wifi, members, now)).toEqual({
      id: "c2",
      name: "Wifi",
      each: "Rs 1,500.00 each",
      paidCount: 3,
      memberCount: 4,
      collected: "Rs 4,700.00",
      target: "Rs 6,000.00",
      members: [
        { id: "u4", name: "Jay", initials: "J", status: "extra", note: "Rs 200.00 extra · last paid 6 Ashwin" },
        { id: "u3", name: "Mina", initials: "M", status: "paid", note: "Paid 31 Bhadra" },
        { id: "u1", name: "Ram", initials: "R", status: "owes", note: "Owes Rs 1,500.00" },
        { id: "u2", name: "Sita", initials: "S", status: "paid", note: "Paid 1 Ashwin" },
      ],
    });
  });

  it("notes a part payment", () => {
    const grocery: CollectionRow = {
      id: "c1",
      label: "grocery",
      month: "2026-09",
      amountPerPerson: d("5000"),
      contributions: [
        { id: "p3", userId: "u3", amount: d("2000"), paidAt: new Date("2026-09-12T04:00:00.000Z") },
        { id: "p4", userId: "u3", amount: d("1000"), paidAt: new Date("2026-09-19T12:45:00.000Z") },
      ],
    };
    expect(collectionView(grocery, [mina], now).members[0].note).toBe("Rs 3,000.00 of Rs 5,000.00 · last paid 3 Ashwin");
  });

  it("has an empty roster before anyone posts", () => {
    const view = collectionView(wifi, [], now);
    expect(view.members).toEqual([]);
    expect(view.target).toBe("Rs 0.00");
  });
});

describe("groupExpensesByDay", () => {
  const expense = (id: string, createdAt: string): ExpenseRow => ({
    id,
    description: "milk",
    amount: d("200"),
    createdAt: new Date(createdAt),
    user: ram,
  });

  it("groups newest-first rows under Kathmandu day labels", () => {
    const days = groupExpensesByDay(
      [
        expense("e1", "2026-09-24T02:25:00.000Z"),
        expense("e2", "2026-09-24T01:47:00.000Z"),
        expense("e3", "2026-09-23T12:57:00.000Z"),
        expense("e6", "2026-09-20T03:30:00.000Z"),
      ],
      now,
    );
    expect(days.map((day) => [day.label, day.expenses.map((row) => row.id)])).toEqual([
      ["Today", ["e1", "e2"]],
      ["Yesterday", ["e3"]],
      ["Sun 4 Ashwin", ["e6"]],
    ]);
    expect(days[0].expenses[0]).toMatchObject({ who: "Ram", time: "8:10 AM", at: "Today 8:10 AM", amount: "Rs 200.00" });
  });
});

describe("potView", () => {
  it("shows what is left this month and how it adds up", () => {
    expect(potView(potSummary(totals("1000", "24700", "22460"), 4, d("0")), "2083-06", true)).toEqual({
      title: "Ashwin 2083",
      current: true,
      over: false,
      status: "Left",
      headline: "Rs 3,240.00",
      opening: "Rs 1,000.00",
      paidIn: "Rs 24,700.00",
      spent: "Rs 22,460.00",
      overspent: null,
    });
  });

  it("shows this month's overspend and the command to cover it", () => {
    expect(potView(potSummary(totals("1000", "20000", "22800"), 4, d("0")), "2083-06", true)).toMatchObject({
      over: true,
      status: "Over budget",
      headline: "Over by Rs 1,800.00",
      overspent: { each: "Rs 450.00", command: "/collect extra 450" },
    });
  });

  it("calls a past month's bottom line its closing", () => {
    expect(potView(potSummary(totals("1000", "24700", "22460"), 4, d("0")), "2083-05", false)).toMatchObject({
      title: "Bhadra 2083",
      over: false,
      status: "Closing",
      headline: "Rs 3,240.00",
      overspent: null,
    });
  });

  it("never offers /collect for a past overspent month", () => {
    expect(potView(potSummary(totals("1000", "20000", "22800"), 4, d("0")), "2083-05", false)).toMatchObject({
      over: true,
      status: "Closed over",
      headline: "Closed over by Rs 1,800.00",
      overspent: null,
    });
  });
});

describe("earlierOwedLine", () => {
  it("names the person, amount, collection and month", () => {
    expect(earlierOwedLine({ user: ram, label: "wifi", month: "2083-05", amount: d("269.5") })).toBe(
      "Ram still owes Rs 269.50 for Wifi (Bhadra 2083).",
    );
  });
});

describe("memberSpendViews", () => {
  const spend = (id: string, who: UserRow, amount: string): ExpenseRow => ({
    id,
    user: who,
    description: "item",
    amount: d(amount),
    createdAt: now,
  });

  it("totals each member, biggest spender first", () => {
    const rows = [spend("e1", ram, "200"), spend("e2", jay, "2150"), spend("e3", ram, "450"), spend("e4", sita, "0.50")];
    expect(memberSpendViews(rows, members)).toEqual([
      { id: "u4", name: "Jay", initials: "J", total: "Rs 2,150.00", share: "77%", count: "1 item" },
      { id: "u1", name: "Ram", initials: "R", total: "Rs 650.00", share: "23%", count: "2 items" },
      { id: "u2", name: "Sita", initials: "S", total: "Rs 0.50", share: "0%", count: "1 item" },
      { id: "u3", name: "Mina", initials: "M", total: "Rs 0.00", share: "0%", count: "0 items" },
    ]);
  });

  it("shows members at zero when nobody spent", () => {
    expect(memberSpendViews([], [jay]).map((view) => [view.total, view.share])).toEqual([["Rs 0.00", "0%"]]);
  });
});

describe("supplyViews", () => {
  const swap = (id: string, item: string, swappedAt: string): SwapRow => ({ id, item, swappedAt: new Date(swappedAt) });

  it("shows the current run and finished runs, newest first", () => {
    const views = supplyViews(
      [
        swap("s1", "gas", "2026-07-15T03:00:00.000Z"),
        swap("s2", "gas", "2026-08-22T03:00:00.000Z"),
        swap("s3", "gas", "2026-09-13T03:00:00.000Z"),
      ],
      now,
    );
    expect(views).toEqual([
      {
        id: "s3",
        item: "gas",
        name: "Gas",
        since: "28 Bhadra",
        day: 12,
        history: [
          { id: "s2", range: "6 Bhadra → 28 Bhadra", days: "22 days" },
          { id: "s1", range: "31 Ashadh → 6 Bhadra", days: "38 days" },
        ],
      },
    ]);
  });

  it("counts the swap day as day 1 in Kathmandu time", () => {
    // 18:20Z on 23 Sep is already 24 Sep in Kathmandu
    expect(supplyViews([swap("s1", "rice", "2026-09-23T18:20:00.000Z")], now)[0]).toMatchObject({
      since: "8 Ashwin",
      day: 1,
      history: [],
    });
  });

  it("sorts items A-Z and keeps each item's runs apart", () => {
    const views = supplyViews(
      [
        swap("r1", "rice", "2026-09-01T03:00:00.000Z"),
        swap("g1", "gas", "2026-09-02T03:00:00.000Z"),
        swap("r2", "rice", "2026-09-03T03:00:00.000Z"),
      ],
      now,
    );
    expect(views.map((view) => [view.name, view.history.map((run) => run.days)])).toEqual([
      ["Gas", []],
      ["Rice", ["2 days"]],
    ]);
  });

  it("says 1 day, not 1 days", () => {
    const [view] = supplyViews(
      [swap("g1", "gas", "2026-09-20T03:00:00.000Z"), swap("g2", "gas", "2026-09-21T03:00:00.000Z")],
      now,
    );
    expect(view.history[0].days).toBe("1 day");
  });

  it("is empty with no swaps", () => {
    expect(supplyViews([], now)).toEqual([]);
  });
});
