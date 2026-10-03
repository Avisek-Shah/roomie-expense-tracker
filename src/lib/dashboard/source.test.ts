import { afterEach, describe, expect, it, vi } from "vitest";

import { Prisma } from "../../generated/prisma/browser";
import { bsMonthBounds, bsMonthOf } from "../bs";
import type { ContributionRow, ExpenseRow, UserRow } from "./rows";
import { dashboardSource, memorySource, resolvePreview } from "./source";
import { collectionShares, monthPot, potSummary, stillOwed, sum } from "./standings";
import { supplyViews } from "./views";

const d = (value: string) => new Prisma.Decimal(value);

const now = new Date("2026-09-24T04:57:00.000Z");

async function load(preview: string) {
  const source = await dashboardSource(preview, now);
  const { start, end } = bsMonthBounds(bsMonthOf(now));
  const [totals, members, collections] = await Promise.all([
    source.monthTotals(start, end),
    source.members(),
    source.allCollections(),
  ]);
  const owed = stillOwed(collections, members);
  return {
    source,
    members,
    collections,
    pot: potSummary(monthPot(totals), members.length, sum(owed.map((share) => share.amount))),
    owed,
  };
}

describe("default data", () => {
  it("has four roommates, three unpaid shares and a healthy pot", async () => {
    const { members, owed, pot } = await load("default");
    expect(members.map((member) => member.displayName)).toEqual(["Jay", "Mina", "Ram", "Sita"]);
    expect(owed.map((share) => [share.user.displayName, share.label, share.month, share.amount.toFixed(2)])).toEqual([
      ["Ram", "wifi", "2083-05", "269.50"],
      ["Mina", "grocery", "2083-06", "2000.00"],
      ["Ram", "wifi", "2083-06", "1500.00"],
    ]);
    expect(pot.left.toFixed(2)).toBe("14245.50");
    expect(pot.shortBy).toBeNull();
  });

  it("splits rows by BS month", async () => {
    const { source } = await load("default");
    const expensesIn = (month: string) => {
      const { start, end } = bsMonthBounds(month);
      return source.expensesBetween(start, end);
    };
    expect((await expensesIn("2083-06")).map((row) => row.id)).toEqual([
      "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8",
    ]);
    expect(await expensesIn("2083-05")).toHaveLength(3);
    expect(await expensesIn("2083-04")).toHaveLength(2);
    expect(await expensesIn("2083-03")).toEqual([]);
    expect(await source.collectionsForMonth("2083-06")).toHaveLength(3);
    expect(await source.firstMonth()).toBe("2083-04");
    expect((await source.paymentsForMonth("2083-06")).map((row) => row.id)).toEqual([
      "p8", "p2", "p4", "p1", "p6", "p7", "p3", "p5", "p11", "p9", "p10", "p12",
    ]);
    expect((await source.latestPayments(5)).map((row) => row.id)).toEqual(["p8", "p2", "p4", "p1", "p6"]);
    expect((await source.latestExpenses(5)).map((row) => row.id)).toEqual(["e1", "e2", "e3", "e4", "e5"]);
  });

  it("tracks gas, rice and water from swap rows", async () => {
    const { source } = await load("default");
    const supplies = supplyViews(await source.swaps(), now);
    expect(supplies.map((supply) => [supply.name, supply.since, supply.day, supply.history.map((run) => run.days)])).toEqual([
      ["Gas", "28 Bhadra", 12, ["38 days", "42 days", "38 days"]],
      ["Rice", "23 Bhadra", 17, ["29 days", "32 days"]],
      ["Water", "8 Ashwin", 1, []],
    ]);
  });

  // Verify against an official calendar before merging
  it("carries Bhadra's closing into Ashwin's opening", async () => {
    const { source, members } = await load("default");
    const summary = async (month: string) => {
      const { start, end } = bsMonthBounds(month);
      const pot = monthPot(await source.monthTotals(start, end));
      return [pot.openingBalance, pot.paidIn, pot.spent, potSummary(pot, members.length, d("0")).left].map((amount) =>
        amount.toFixed(2),
      );
    };
    expect(await summary("2083-05")).toEqual(["8050.00", "27730.50", "23300.00", "12480.50"]);
    expect(await summary("2083-06")).toEqual(["12480.50", "7700.00", "5935.00", "14245.50"]);
    expect(await summary("2083-03")).toEqual(["1000.00", "0.00", "0.00", "1000.00"]);
  });
});

describe("preview scenarios", () => {
  it("empty: only the opening balance", async () => {
    const { source, members, collections, pot } = await load("empty");
    expect(members).toEqual([]);
    expect(collections).toEqual([]);
    expect(await source.swaps()).toEqual([]);
    expect(await source.firstMonth()).toBeNull();
    expect(pot.left.toFixed(2)).toBe("1000.00");
  });

  it("unpaid: this month's collections have no payments", async () => {
    const { source, owed, pot } = await load("unpaid");
    expect(await source.paymentsForMonth("2083-06")).toEqual([]);
    expect(owed).toHaveLength(13);
    expect(pot.left.toFixed(2)).toBe("8545.50");
  });

  it("settled: collections exist and nobody owes", async () => {
    const { collections, owed, pot } = await load("settled");
    expect(collections.length).toBeGreaterThan(0);
    expect(owed).toEqual([]);
    expect(pot.left.toFixed(2)).toBe("18015.00");
  });

  it("low: only a little left", async () => {
    const { pot } = await load("low");
    expect(pot.left.toFixed(2)).toBe("2000.00");
  });

  it("overspent: Rs 1,800 short, Rs 450 each", async () => {
    const { pot } = await load("overspent");
    expect(pot.shortBy?.toFixed(2)).toBe("1800.00");
    expect(pot.collectEach?.toFixed(0)).toBe("450");
  });

  it("day-one: collections but no known roommates", async () => {
    const { source, members, owed } = await load("day-one");
    expect(members).toEqual([]);
    expect(await source.collectionsForMonth("2083-06")).toHaveLength(3);
    expect(owed).toEqual([]);
    expect(await source.swaps()).toEqual([]);
  });

  it("error: loading fails", async () => {
    await expect(dashboardSource("error", now)).rejects.toThrow("Preview");
  });
});

// Verify against an official calendar before merging
describe("settlement example", () => {
  const ram: UserRow = { id: "u1", displayName: "Ram", username: null };
  const expense = (id: string, createdAt: string, amount: string): ExpenseRow => ({
    id,
    description: id,
    amount: d(amount),
    createdAt: new Date(createdAt),
    user: ram,
  });
  const payment = (id: string, paidAt: string, amount: string): ContributionRow => ({
    id,
    userId: ram.id,
    amount: d(amount),
    paidAt: new Date(paidAt),
  });
  const source = memorySource({
    openingBalance: d("1000.00"),
    users: [ram],
    expenses: [
      expense("e1", "2026-09-16T18:14:59.999Z", "200.00"),
      expense("e2", "2026-09-16T18:15:00.000Z", "300.50"),
      expense("e3", "2026-10-17T18:14:59.999Z", "150.25"),
      expense("e4", "2026-10-17T18:15:00.000Z", "99.75"),
    ],
    collections: [
      {
        id: "c1",
        label: "grocery",
        month: "2083-05",
        amountPerPerson: d("6000"),
        contributions: [payment("p1", "2026-09-10T06:00:00.000Z", "6000.00")],
      },
      {
        id: "c2",
        label: "grocery",
        month: "2083-06",
        amountPerPerson: d("3500"),
        // p3 is late: paid in Kartik toward Ashwin's grocery
        contributions: [payment("p2", "2026-09-20T06:00:00.000Z", "3000.00"), payment("p3", "2026-10-18T06:00:00.000Z", "500.00")],
      },
    ],
    swaps: [],
  });

  async function summary(month: string) {
    const { start, end } = bsMonthBounds(month);
    const pot = monthPot(await source.monthTotals(start, end));
    return [pot.openingBalance, pot.paidIn, pot.spent, potSummary(pot, 1, d("0")).left].map((amount) => amount.toFixed(2));
  }

  it.each([
    ["2083-06", ["6800.00", "3000.00", "450.75", "9349.25"]],
    ["2083-07", ["9349.25", "500.00", "99.75", "9749.50"]],
    ["2083-08", ["9749.50", "0.00", "0.00", "9749.50"]],
  ])("settles %s", async (month, expected) => {
    expect(await summary(month)).toEqual(expected);
  });

  it("counts a late payment in Kartik's cash but toward Ashwin's collection", async () => {
    const [ashwinGrocery] = await source.collectionsForMonth("2083-06");
    expect(collectionShares(ashwinGrocery, [ram])[0].status).toBe("paid");
    expect((await summary("2083-06"))[1]).toBe("3000.00");
  });
});

describe("resolvePreview", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["low", "low"],
    ["default", "default"],
    ["nope", null],
    [undefined, null],
    [["low", "empty"], null],
  ])("reads %j as %s", (preview, scenario) => {
    expect(resolvePreview(preview)).toBe(scenario);
  });

  it("ignores previews in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(resolvePreview("low")).toBeNull();
  });
});
