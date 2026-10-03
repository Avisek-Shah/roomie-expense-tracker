import { afterEach, describe, expect, it, vi } from "vitest";

import { monthRange } from "../months";
import { dashboardSource, resolvePreview } from "./source";
import { potSummary, stillOwed } from "./standings";
import { supplyViews } from "./views";

const now = new Date("2026-09-24T04:57:00.000Z");

async function load(preview: string) {
  const source = await dashboardSource(preview, now);
  const [totals, members, collections] = await Promise.all([
    source.potTotals(),
    source.members(),
    source.allCollections(),
  ]);
  return {
    source,
    members,
    collections,
    pot: potSummary(totals, members.length),
    owed: stillOwed(collections, members),
  };
}

describe("default data", () => {
  it("has four roommates, three unpaid shares and a healthy pot", async () => {
    const { members, owed, pot } = await load("default");
    expect(members.map((member) => member.displayName)).toEqual(["Jay", "Mina", "Ram", "Sita"]);
    expect(owed.map((share) => [share.user.displayName, share.label, share.month, share.amount.toFixed(2)])).toEqual([
      ["Ram", "wifi", "2026-08", "269.50"],
      ["Mina", "grocery", "2026-09", "2000.00"],
      ["Ram", "wifi", "2026-09", "1500.00"],
    ]);
    expect(pot.left.toFixed(2)).toBe("14245.50");
    expect(pot.shortBy).toBeNull();
  });

  it("splits rows by Kathmandu month", async () => {
    const { source } = await load("default");
    const expensesIn = (month: string) => {
      const { start, end } = monthRange(month);
      return source.expensesBetween(start, end);
    };
    expect((await expensesIn("2026-09")).map((row) => row.id)).toEqual([
      "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9",
    ]);
    expect(await expensesIn("2026-08")).toHaveLength(4);
    expect(await expensesIn("2026-06")).toEqual([]);
    expect(await source.collectionsForMonth("2026-09")).toHaveLength(3);
    expect(await source.firstCollectionMonth()).toBe("2026-08");
    expect((await source.paymentsForMonth("2026-09")).map((row) => row.id)).toEqual([
      "p8", "p2", "p4", "p1", "p6", "p7", "p3", "p5", "p11", "p9", "p10", "p12",
    ]);
    expect((await source.latestPayments(5)).map((row) => row.id)).toEqual(["p8", "p2", "p4", "p1", "p6"]);
    expect((await source.latestExpenses(5)).map((row) => row.id)).toEqual(["e1", "e2", "e3", "e4", "e5"]);
  });

  it("tracks gas, rice and water from swap rows", async () => {
    const { source } = await load("default");
    const supplies = supplyViews(await source.swaps(), now);
    expect(supplies.map((supply) => [supply.name, supply.since, supply.day, supply.history.map((run) => run.days)])).toEqual([
      ["Gas", "13 Sep", 12, ["38 days", "42 days", "38 days"]],
      ["Rice", "8 Sep", 17, ["29 days", "32 days"]],
      ["Water", "24 Sep", 1, []],
    ]);
  });
});

describe("preview scenarios", () => {
  it("empty: only the opening balance", async () => {
    const { source, members, collections, pot } = await load("empty");
    expect(members).toEqual([]);
    expect(collections).toEqual([]);
    expect(await source.swaps()).toEqual([]);
    expect(await source.firstCollectionMonth()).toBeNull();
    expect(pot.left.toFixed(2)).toBe("1000.00");
  });

  it("unpaid: this month's collections have no payments", async () => {
    const { source, owed, pot } = await load("unpaid");
    expect(await source.paymentsForMonth("2026-09")).toEqual([]);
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
    expect(await source.collectionsForMonth("2026-09")).toHaveLength(3);
    expect(owed).toEqual([]);
    expect(await source.swaps()).toEqual([]);
  });

  it("error: loading fails", async () => {
    await expect(dashboardSource("error", now)).rejects.toThrow("Preview");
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
