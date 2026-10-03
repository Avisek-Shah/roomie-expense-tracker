import { describe, expect, it } from "vitest";

import { monthOf } from "./collections";
import { isCurrentMonth, monthName, monthNav, monthRange, resolveMonth, shiftMonth } from "./months";

describe("monthRange", () => {
  it("starts and ends at Kathmandu midnight", () => {
    const { start, end } = monthRange("2026-09");
    expect(start.toISOString()).toBe("2026-08-31T18:15:00.000Z");
    expect(end.toISOString()).toBe("2026-09-30T18:15:00.000Z");
  });

  it("rolls December into January", () => {
    expect(monthRange("2026-12").end.toISOString()).toBe("2026-12-31T18:15:00.000Z");
  });

  it("rolls January back into December", () => {
    expect(monthRange("2026-01").start.toISOString()).toBe("2025-12-31T18:15:00.000Z");
  });

  it.each(["2026-01", "2026-02", "2028-02", "2026-09", "2026-12"])("agrees with monthOf for %s", (month) => {
    const { start, end } = monthRange(month);
    expect(monthOf(start)).toBe(month);
    expect(monthOf(new Date(end.getTime() - 1))).toBe(month);
    expect(monthOf(end)).toBe(shiftMonth(month, 1));
  });
});

describe("shiftMonth", () => {
  it.each([
    ["2026-12", 1, "2027-01"],
    ["2026-01", -1, "2025-12"],
    ["2026-09", 0, "2026-09"],
    ["2026-03", -14, "2025-01"],
  ])("shifts %s by %i to %s", (month, delta, expected) => {
    expect(shiftMonth(month, delta)).toBe(expected);
  });
});

describe("resolveMonth", () => {
  const now = new Date("2026-09-26T06:00:00.000Z");

  it.each([
    [undefined, "2026-09"],
    ["2026-08", "2026-08"],
    ["2025-12", "2025-12"],
    ["2026-10", "2026-09"],
    ["2026-13", "2026-09"],
    ["2026-9", "2026-09"],
    ["1999-01", "2026-09"],
    ["abc", "2026-09"],
    [["2026-08", "2026-07"], "2026-09"],
  ])("reads %j as %s", (param, expected) => {
    expect(resolveMonth(param, now)).toBe(expected);
  });

  it("accepts October once it is October in Kathmandu", () => {
    expect(resolveMonth("2026-10", new Date("2026-09-30T18:15:00.000Z"))).toBe("2026-10");
  });
});

describe("isCurrentMonth", () => {
  it("flips at Kathmandu midnight, not UTC midnight", () => {
    expect(isCurrentMonth("2026-09", new Date("2026-09-30T18:14:59.999Z"))).toBe(true);
    expect(isCurrentMonth("2026-09", new Date("2026-09-30T18:15:00.000Z"))).toBe(false);
    expect(isCurrentMonth("2026-10", new Date("2026-09-30T18:15:00.000Z"))).toBe(true);
  });
});

describe("monthNav", () => {
  const now = new Date("2026-09-26T06:00:00.000Z");

  it("has no next month on the current month", () => {
    expect(monthNav("2026-09", now, "2025-01")).toEqual({ previous: "2026-08", next: null });
  });

  it("steps both ways from a past month", () => {
    expect(monthNav("2026-08", now, "2025-01")).toEqual({ previous: "2026-07", next: "2026-09" });
  });

  it("crosses the year boundary", () => {
    expect(monthNav("2026-01", now, "2025-01")).toEqual({ previous: "2025-12", next: "2026-02" });
  });

  it("stops at the first month with a collection", () => {
    expect(monthNav("2026-06", now, "2026-06")).toEqual({ previous: null, next: "2026-07" });
  });

  it("has no earlier month before the first collection", () => {
    expect(monthNav("2026-03", now, "2026-06")).toEqual({ previous: null, next: "2026-04" });
  });

  it("goes nowhere back without any collection", () => {
    expect(monthNav("2026-09", now, null)).toEqual({ previous: null, next: null });
  });
});

describe("monthName", () => {
  it.each([
    ["2026-09", "September 2026"],
    ["2027-01", "January 2027"],
  ])("names %s as %s", (month, name) => {
    expect(monthName(month)).toBe(name);
  });
});
