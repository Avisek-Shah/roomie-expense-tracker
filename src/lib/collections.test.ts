import { describe, expect, it } from "vitest";

import { Prisma } from "../generated/prisma/browser";
import { kathmanduDay, monthOf, pickCollection } from "./collections";

const d = (value: string) => new Prisma.Decimal(value);

describe("monthOf", () => {
  it("keeps the last second of the month in Kathmandu", () => {
    expect(monthOf(new Date("2026-09-30T18:14:59Z"))).toBe("2026-09");
  });

  it("moves to the next month at Kathmandu midnight", () => {
    expect(monthOf(new Date("2026-09-30T18:15:00Z"))).toBe("2026-10");
  });
});

describe("kathmanduDay", () => {
  it.each([
    ["2026-10-01T00:15:00Z", "2026-10-01"],
    // 05:00 in Kathmandu, while the UTC date is still the day before.
    ["2026-11-07T23:15:00Z", "2026-11-08"],
    ["2026-10-01T18:14:59Z", "2026-10-01"],
    ["2026-10-01T18:15:00Z", "2026-10-02"],
  ])("reads %s as %s", (utc, day) => {
    expect(kathmanduDay(new Date(utc))).toBe(day);
  });
});

describe("pickCollection", () => {
  const collection = (month: string, paid: string) => ({
    month,
    amountPerPerson: d("1500"),
    paid: d(paid),
  });

  it("picks the only collection", () => {
    const only = collection("2026-09", "0");
    expect(pickCollection([only])).toBe(only);
  });

  it("picks an unpaid older month over a newer one", () => {
    const september = collection("2026-09", "1000");
    const october = collection("2026-10", "0");
    expect(pickCollection([october, september])).toBe(september);
  });

  it("moves on once the older month is paid in full", () => {
    const september = collection("2026-09", "1500");
    const october = collection("2026-10", "0");
    expect(pickCollection([september, october])).toBe(october);
  });

  it("picks the latest month when every month is paid in full", () => {
    const september = collection("2026-09", "1500");
    const october = collection("2026-10", "1600");
    expect(pickCollection([october, september])).toBe(october);
  });

  it("finds nothing when no collection has the label", () => {
    expect(pickCollection([])).toBeNull();
  });
});
