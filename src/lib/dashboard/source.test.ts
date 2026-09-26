import { afterEach, describe, expect, it, vi } from "vitest";

import { monthRange } from "../months";
import { dashboardSource, resolveScenario } from "./source";
import { potSummary, stillOwed } from "./standings";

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
    expect((await source.paymentsForMonth("2026-09")).map((row) => row.id)).toEqual([
      "p8", "p2", "p4", "p1", "p6", "p7", "p3", "p5", "p11", "p9", "p10", "p12",
    ]);
    expect((await source.latestPayments(5)).map((row) => row.id)).toEqual(["p8", "p2", "p4", "p1", "p6"]);
    expect((await source.latestExpenses(5)).map((row) => row.id)).toEqual(["e1", "e2", "e3", "e4", "e5"]);
  });

  it("tracks gas and rice, each with finished runs", async () => {
    const { source } = await load("default");
    const supplies = await source.supplies();
    expect(supplies.map((supply) => [supply.name, supply.history.length])).toEqual([
      ["Gas", 3],
      ["Rice", 2],
    ]);
  });
});

describe("preview scenarios", () => {
  it("empty: only the opening balance", async () => {
    const { source, members, collections, pot } = await load("empty");
    expect(members).toEqual([]);
    expect(collections).toEqual([]);
    expect(await source.supplies()).toEqual([]);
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
  });

  it("day-one: gas just started, no finished run yet", async () => {
    const { source } = await load("day-one");
    const supplies = await source.supplies();
    expect(supplies.map((supply) => [supply.name, supply.day, supply.history])).toEqual([["Gas", 1, []]]);
  });

  it("error: loading fails", async () => {
    await expect(dashboardSource("error", now)).rejects.toThrow("Preview");
  });
});

describe("resolveScenario", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["low", "low"],
    ["nope", "default"],
    [undefined, "default"],
    [["low", "empty"], "default"],
  ])("reads %j as %s", (preview, scenario) => {
    expect(resolveScenario(preview)).toBe(scenario);
  });

  it("ignores previews in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(resolveScenario("low")).toBe("default");
  });
});
