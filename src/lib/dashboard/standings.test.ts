import { describe, expect, it } from "vitest";

import { Prisma } from "../../generated/prisma/browser";
import type { CollectionRow, ContributionRow, UserRow } from "./rows";
import {
  collectionShares,
  deriveMembers,
  monthPot,
  potSummary,
  shareStatus,
  stillOwed,
} from "./standings";

const d = (value: string) => new Prisma.Decimal(value);
const user = (id: string, name: string): UserRow => ({ id, displayName: name, username: null });
const [jay, mina, ram, sita] = [user("u4", "Jay"), user("u3", "Mina"), user("u1", "Ram"), user("u2", "Sita")];
const members = [jay, mina, ram, sita];
const paid = (userId: string, amount: string, paidAt: string): ContributionRow => ({
  id: `${userId}-${paidAt}`,
  userId,
  amount: d(amount),
  paidAt: new Date(paidAt),
});
const collection = (
  id: string,
  label: string,
  month: string,
  each: string,
  contributions: ContributionRow[],
): CollectionRow => ({ id, label, month, amountPerPerson: d(each), contributions });
const totals = (opening: string, paidIn: string, spent: string) => ({
  openingBalance: d(opening),
  paidIn: d(paidIn),
  spent: d(spent),
});

describe("shareStatus", () => {
  it.each([
    ["0", "1500", "owes"],
    ["3000", "5000", "partial"],
    ["1499.99", "1500", "partial"],
    ["1500", "1500", "paid"],
    ["1700", "1500", "extra"],
  ])("paid %s of %s is %s", (amount, due, status) => {
    expect(shareStatus(d(amount), d(due))).toBe(status);
  });
});

describe("deriveMembers", () => {
  it("dedupes posters and sorts by name", () => {
    expect(deriveMembers([ram, sita, ram, jay])).toEqual([jay, ram, sita]);
  });

  it("is empty before anyone posts", () => {
    expect(deriveMembers([])).toEqual([]);
  });
});

describe("collectionShares", () => {
  const grocery = collection("c1", "grocery", "2026-09", "5000", [
    paid("u3", "2000", "2026-09-12T04:00:00.000Z"),
    paid("u3", "1000", "2026-09-19T12:45:00.000Z"),
  ]);

  it("adds up part payments and keeps the latest date", () => {
    const minaShare = collectionShares(grocery, members)[1];
    expect(minaShare.paid.toFixed(2)).toBe("3000.00");
    expect(minaShare.status).toBe("partial");
    expect(minaShare.lastPaidAt?.toISOString()).toBe("2026-09-19T12:45:00.000Z");
  });

  it("marks members with no payments as owing", () => {
    const ramShare = collectionShares(grocery, members)[2];
    expect(ramShare.status).toBe("owes");
    expect(ramShare.lastPaidAt).toBeNull();
  });
});

describe("stillOwed", () => {
  const augustWifi = collection("c5", "wifi", "2026-08", "1500", [
    paid("u1", "1230.50", "2026-08-19T03:00:00.000Z"),
    paid("u2", "1500", "2026-08-18T03:00:00.000Z"),
    paid("u3", "1500", "2026-08-18T04:00:00.000Z"),
    paid("u4", "1500", "2026-08-18T05:00:00.000Z"),
  ]);
  const septemberGrocery = collection("c1", "grocery", "2026-09", "5000", [
    paid("u1", "5000", "2026-09-16T03:00:00.000Z"),
    paid("u2", "5000", "2026-09-19T03:00:00.000Z"),
    paid("u3", "3000", "2026-09-17T03:00:00.000Z"),
    paid("u4", "5000", "2026-09-10T03:00:00.000Z"),
  ]);
  const septemberWifi = collection("c2", "wifi", "2026-09", "1500", [
    paid("u2", "1500", "2026-09-15T03:00:00.000Z"),
    paid("u3", "1500", "2026-09-14T03:00:00.000Z"),
    paid("u4", "1700", "2026-09-20T03:00:00.000Z"),
  ]);

  it("lists every unpaid share, oldest month first", () => {
    const owed = stillOwed([septemberWifi, septemberGrocery, augustWifi], members);
    expect(owed.map((share) => [share.user.displayName, share.label, share.month, share.amount.toFixed(2)])).toEqual([
      ["Ram", "wifi", "2026-08", "269.50"],
      ["Mina", "grocery", "2026-09", "2000.00"],
      ["Ram", "wifi", "2026-09", "1500.00"],
    ]);
  });

  it("never turns an extra payment into a negative debt", () => {
    expect(stillOwed([septemberWifi], members).map((share) => share.user.id)).toEqual(["u1"]);
  });

  it("is empty with no collections", () => {
    expect(stillOwed([], members)).toEqual([]);
  });
});

describe("potSummary", () => {
  it("adds opening and paid in, minus spent", () => {
    const pot = potSummary(totals("1000", "24700", "22460"), 4, d("0"));
    expect(pot.left.toFixed(2)).toBe("3240.00");
    expect(pot.shortBy).toBeNull();
  });

  it("splits a shortfall into whole rupees each", () => {
    const pot = potSummary(totals("1000", "20000", "22800"), 4, d("0"));
    expect(pot.shortBy?.toFixed(2)).toBe("1800.00");
    expect(pot.collectEach?.toFixed(0)).toBe("450");
  });

  it("rounds each share up", () => {
    expect(potSummary(totals("0", "0", "1000"), 3, d("0")).collectEach?.toFixed(0)).toBe("334");
  });

  it("has no per-person amount without members", () => {
    expect(potSummary(totals("0", "0", "1000"), 0, d("0")).collectEach).toBeNull();
  });

  // Kartik closes Rs 271 over while Mina's Rs 273 extra share is still unpaid
  it.each(["273", "271"])("asks for nothing when Rs %s still owed covers the shortfall", (owed) => {
    const pot = potSummary(totals("610", "8819", "9700"), 4, d(owed));
    expect(pot.shortBy?.toFixed(2)).toBe("271.00");
    expect(pot.collectEach).toBeNull();
  });

  it("asks only for the part still owed money will not cover", () => {
    const pot = potSummary(totals("1000", "20000", "22800"), 4, d("1000"));
    expect(pot.shortBy?.toFixed(2)).toBe("1800.00");
    expect(pot.collectEach?.toFixed(0)).toBe("200");
  });
});

describe("monthPot", () => {
  const month = (paidBefore: string, spentBefore: string, paidIn: string, spent: string) =>
    monthPot({ openingBalance: d("1000"), paidBefore: d(paidBefore), spentBefore: d(spentBefore), paidIn: d(paidIn), spent: d(spent) });

  it("opens with everything before the month", () => {
    const pot = month("6000", "200", "3000", "450.75");
    expect([pot.openingBalance, pot.paidIn, pot.spent].map((amount) => amount.toFixed(2))).toEqual([
      "6800.00",
      "3000.00",
      "450.75",
    ]);
    expect(potSummary(pot, 4, d("0")).left.toFixed(2)).toBe("9349.25");
  });

  it("lets an overspent month close below zero", () => {
    const summary = potSummary(month("0", "0", "500", "2300.50"), 4, d("0"));
    expect(summary.left.toFixed(2)).toBe("-800.50");
    expect(summary.shortBy?.toFixed(2)).toBe("800.50");
    expect(summary.collectEach?.toFixed(0)).toBe("201");
  });

  it("closes an empty month at its opening", () => {
    expect(potSummary(month("9500", "750.50", "0", "0"), 4, d("0")).left.toFixed(2)).toBe("9749.50");
  });
});
