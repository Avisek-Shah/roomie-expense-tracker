import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { addCollection, addExpense, addGroup, addPayment, addSwap, addUser, resetDatabase } from "../../test/db";
import { monthRange } from "../months";
import { prisma } from "../prisma";
import { prismaSource } from "./prisma-source";
import { potSummary, stillOwed } from "./standings";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function room(openingBalance = "0") {
  const group = await addGroup("-100111", openingBalance);
  return { groupId: group.id, source: prismaSource(group) };
}

describe("prismaSource", () => {
  it("reads an empty room as zeros and empty lists", async () => {
    const { source } = await room("1000");
    const totals = await source.potTotals();
    expect([totals.openingBalance, totals.paidIn, totals.spent].map((amount) => amount.toFixed(2))).toEqual([
      "1000.00",
      "0.00",
      "0.00",
    ]);
    expect(await source.members()).toEqual([]);
    expect(await source.allCollections()).toEqual([]);
    expect(await source.latestExpenses(5)).toEqual([]);
    expect(await source.latestPayments(5)).toEqual([]);
    expect(await source.swaps()).toEqual([]);
    expect(await source.firstCollectionMonth()).toBeNull();
  });

  it("never reads another group's rows", async () => {
    const { groupId, source } = await room();
    const other = await addGroup("-100222");
    const ram = await addUser("Ram");
    const stranger = await addUser("Stranger");
    await addExpense(groupId, ram.id, "200", "2026-09-20T03:00:00.000Z");
    await addExpense(other.id, stranger.id, "999", "2026-09-20T03:00:00.000Z");
    const otherWifi = await addCollection(other.id, "wifi", "2026-09", "1500");
    await addPayment(other.id, otherWifi.id, stranger.id, "1500", "2026-09-21T03:00:00.000Z");
    await addSwap(other.id, stranger.id, "gas", "2026-09-19T03:00:00.000Z");

    const { start, end } = monthRange("2026-09");
    const totals = await source.potTotals();
    expect((await source.members()).map((user) => user.displayName)).toEqual(["Ram"]);
    expect([totals.paidIn.toFixed(2), totals.spent.toFixed(2)]).toEqual(["0.00", "200.00"]);
    expect(await source.expensesBetween(start, end)).toHaveLength(1);
    expect(await source.allCollections()).toEqual([]);
    expect(await source.collectionsForMonth("2026-09")).toEqual([]);
    expect(await source.paymentsForMonth("2026-09")).toEqual([]);
    expect(await source.latestPayments(5)).toEqual([]);
    expect(await source.swaps()).toEqual([]);
    expect(await source.firstCollectionMonth()).toBeNull();
  });

  it("splits expenses at Kathmandu midnight, newest first, items in message order", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    const message = BigInt(500);
    await addExpense(groupId, ram.id, "100", "2026-08-31T18:14:59.999Z", { description: "last of August" });
    // Saved out of order on purpose: itemIndex must decide
    await addExpense(groupId, ram.id, "50", "2026-08-31T18:15:00.000Z", {
      description: "bread",
      telegramMessageId: message,
      itemIndex: 1,
    });
    await addExpense(groupId, ram.id, "200", "2026-08-31T18:15:00.000Z", {
      description: "milk",
      telegramMessageId: message,
      itemIndex: 0,
    });
    await addExpense(groupId, ram.id, "300", "2026-09-02T03:00:00.000Z", { description: "eggs" });

    const september = monthRange("2026-09");
    const august = monthRange("2026-08");
    const names = (rows: { description: string }[]) => rows.map((row) => row.description);
    expect(names(await source.expensesBetween(september.start, september.end))).toEqual(["eggs", "milk", "bread"]);
    expect(names(await source.expensesBetween(august.start, august.end))).toEqual(["last of August"]);
    expect(names(await source.latestExpenses(2))).toEqual(["eggs", "milk"]);
  });

  it("counts anyone who posted an expense, a payment or a /new, once each", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    const sita = await addUser("Sita");
    const mina = await addUser("Mina");
    await addUser("Never Posted");
    await addExpense(groupId, ram.id, "200", "2026-09-20T03:00:00.000Z");
    await addExpense(groupId, ram.id, "300", "2026-09-21T03:00:00.000Z");
    const wifi = await addCollection(groupId, "wifi", "2026-09", "1500");
    await addPayment(groupId, wifi.id, sita.id, "1500", "2026-09-21T03:00:00.000Z");
    await addSwap(groupId, mina.id, "gas", "2026-09-19T03:00:00.000Z");

    expect((await source.members()).map((user) => user.displayName)).toEqual(["Mina", "Ram", "Sita"]);
  });

  it("totals the pot in exact decimals that work with the standings helpers", async () => {
    const { groupId, source } = await room("1000.50");
    const ram = await addUser("Ram");
    const sita = await addUser("Sita");
    await addExpense(groupId, ram.id, "0.10", "2026-09-20T03:00:00.000Z");
    await addExpense(groupId, sita.id, "0.20", "2026-09-20T04:00:00.000Z");
    const wifi = await addCollection(groupId, "wifi", "2026-09", "1500");
    await addPayment(groupId, wifi.id, ram.id, "1500", "2026-09-21T03:00:00.000Z");
    await addPayment(groupId, wifi.id, sita.id, "1000", "2026-09-21T04:00:00.000Z");

    const [totals, members, collections] = await Promise.all([
      source.potTotals(),
      source.members(),
      source.allCollections(),
    ]);
    // A float sum would give 0.30000000000000004
    expect(totals.spent.toString()).toBe("0.3");
    expect(potSummary(totals, members.length).left.toFixed(2)).toBe("3500.20");
    expect(stillOwed(collections, members).map((share) => [share.user.displayName, share.amount.toFixed(2)])).toEqual([
      ["Sita", "500.00"],
    ]);
  });

  it("reads collections by their month label, not by when people paid", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    const augustWifi = await addCollection(groupId, "wifi", "2026-08", "1500");
    await addCollection(groupId, "grocery", "2026-09", "5000", "2026-09-01T03:00:00.000Z");
    const septemberWifi = await addCollection(groupId, "wifi", "2026-09", "1500", "2026-09-02T03:00:00.000Z");
    // Paid in September toward August's wifi
    const late = await addPayment(groupId, augustWifi.id, ram.id, "1500", "2026-09-05T03:00:00.000Z");
    const onTime = await addPayment(groupId, septemberWifi.id, ram.id, "1500", "2026-09-06T03:00:00.000Z");

    expect((await source.collectionsForMonth("2026-09")).map((row) => row.label)).toEqual(["grocery", "wifi"]);
    expect((await source.paymentsForMonth("2026-08")).map((row) => row.id)).toEqual([late.id]);
    expect((await source.paymentsForMonth("2026-09")).map((row) => row.id)).toEqual([onTime.id]);
    expect((await source.latestPayments(5)).map((row) => row.id)).toEqual([onTime.id, late.id]);
    expect(await source.firstCollectionMonth()).toBe("2026-08");
  });

  it("lists swaps oldest first", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram");
    await addSwap(groupId, ram.id, "gas", "2026-09-13T03:00:00.000Z");
    await addSwap(groupId, ram.id, "rice", "2026-09-08T03:00:00.000Z");
    await addSwap(groupId, ram.id, "gas", "2026-08-06T03:00:00.000Z");

    expect((await source.swaps()).map((swap) => swap.swappedAt.toISOString())).toEqual([
      "2026-08-06T03:00:00.000Z",
      "2026-09-08T03:00:00.000Z",
      "2026-09-13T03:00:00.000Z",
    ]);
  });

  it("returns only the fields the dashboard uses", async () => {
    const { groupId, source } = await room();
    const ram = await addUser("Ram", "ram_k");
    await addExpense(groupId, ram.id, "200", "2026-09-20T03:00:00.000Z");
    const wifi = await addCollection(groupId, "wifi", "2026-09", "1500");
    await addPayment(groupId, wifi.id, ram.id, "1500", "2026-09-21T03:00:00.000Z");
    await addSwap(groupId, ram.id, "gas", "2026-09-19T03:00:00.000Z");

    const keys = (row: object) => Object.keys(row).sort();
    const [expense] = await source.latestExpenses(1);
    const [payment] = await source.latestPayments(1);
    const [collection] = await source.allCollections();
    const [swap] = await source.swaps();
    // Telegram ids are BigInt, which cannot be sent to the browser
    expect(keys(expense)).toEqual(["amount", "createdAt", "description", "id", "user"]);
    expect(keys(expense.user)).toEqual(["displayName", "id", "username"]);
    expect(keys(payment)).toEqual(["amount", "collection", "id", "paidAt", "user", "userId"]);
    expect(keys(payment.collection)).toEqual(["label", "month"]);
    expect(keys(collection)).toEqual(["amountPerPerson", "contributions", "id", "label", "month"]);
    expect(keys(collection.contributions[0])).toEqual(["amount", "id", "paidAt", "userId"]);
    expect(keys(swap)).toEqual(["id", "item", "swappedAt"]);
  });
});
