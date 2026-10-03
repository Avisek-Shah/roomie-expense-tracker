import { describe, expect, it } from "vitest";

import { Prisma } from "../generated/prisma/browser";
import { kathmanduDay, pickCollection } from "./collections";

const d = (value: string) => new Prisma.Decimal(value);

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
    const only = collection("2083-06", "0");
    expect(pickCollection([only], "2083-06")).toBe(only);
  });

  it("picks an unpaid older month over a newer one", () => {
    const ashwin = collection("2083-06", "1000");
    const kartik = collection("2083-07", "0");
    expect(pickCollection([kartik, ashwin], "2083-07")).toBe(ashwin);
  });

  it("moves on once the older month is paid in full", () => {
    const ashwin = collection("2083-06", "1500");
    const kartik = collection("2083-07", "0");
    expect(pickCollection([ashwin, kartik], "2083-07")).toBe(kartik);
  });

  it("settles last month's debt before this month's collection exists", () => {
    const ashwin = collection("2083-06", "0");
    expect(pickCollection([ashwin], "2083-07")).toBe(ashwin);
  });

  it("adds extra to this month's collection when every month is paid in full", () => {
    const ashwin = collection("2083-06", "1500");
    const kartik = collection("2083-07", "1600");
    expect(pickCollection([kartik, ashwin], "2083-07")).toBe(kartik);
  });

  it("never parks a payment on a paid month before this month's collection exists", () => {
    const ashwin = collection("2083-06", "1500");
    expect(pickCollection([ashwin], "2083-07")).toBeNull();
  });

  it("finds nothing when no collection has the label", () => {
    expect(pickCollection([], "2083-07")).toBeNull();
  });
});
