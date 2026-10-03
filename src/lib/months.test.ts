import { describe, expect, it } from "vitest";

import { earliestMonth, isCurrentMonth, monthName, monthNav, resolveMonth } from "./months";

// 10 Ashwin 2083 in Kathmandu
const now = new Date("2026-09-26T06:00:00.000Z");

describe("resolveMonth", () => {
  it.each([
    [undefined, "2083-06"],
    ["2083-05", "2083-05"],
    ["2083-01", "2083-01"],
    ["2083-07", "2083-06"],
    ["2083-13", "2083-06"],
    ["2083-00", "2083-06"],
    ["2083-6", "2083-06"],
    ["2082-12", "2083-06"],
    ["2100-01", "2083-06"],
    ["", "2083-06"],
    ["abc", "2083-06"],
    [["2083-05", "2083-04"], "2083-06"],
  ])("reads %j as %s", (param, expected) => {
    expect(resolveMonth(param, now)).toBe(expected);
  });

  it("accepts Kartik once it is Kartik in Kathmandu", () => {
    expect(resolveMonth("2083-07", new Date("2026-10-17T18:15:00.000Z"))).toBe("2083-07");
  });
});

describe("isCurrentMonth", () => {
  it("flips at Kathmandu midnight, not UTC midnight", () => {
    expect(isCurrentMonth("2083-06", new Date("2026-10-17T18:14:59.999Z"))).toBe(true);
    expect(isCurrentMonth("2083-06", new Date("2026-10-17T18:15:00.000Z"))).toBe(false);
    expect(isCurrentMonth("2083-07", new Date("2026-10-17T18:15:00.000Z"))).toBe(true);
  });
});

describe("monthNav", () => {
  it("has no next month on the current month", () => {
    expect(monthNav("2083-06", now, "2083-01")).toEqual({ previous: "2083-05", next: null });
  });

  it("steps both ways from a past month", () => {
    expect(monthNav("2083-05", now, "2083-01")).toEqual({ previous: "2083-04", next: "2083-06" });
  });

  it("crosses the year boundary", () => {
    expect(monthNav("2083-01", now, "2082-06")).toEqual({ previous: "2082-12", next: "2083-02" });
  });

  it("stops at the first month with a record", () => {
    expect(monthNav("2083-04", now, "2083-04")).toEqual({ previous: null, next: "2083-05" });
  });

  it("has no earlier month before the first record", () => {
    expect(monthNav("2083-02", now, "2083-04")).toEqual({ previous: null, next: "2083-03" });
  });

  it("goes nowhere back without any record", () => {
    expect(monthNav("2083-06", now, null)).toEqual({ previous: null, next: null });
  });
});

describe("monthName", () => {
  it("names the BS month and year", () => {
    expect(monthName("2083-06")).toBe("Ashwin 2083");
  });
});

describe("earliestMonth", () => {
  it("picks the oldest of record times and collection months", () => {
    const kartik = new Date("2026-10-20T06:00:00.000Z");
    const bhadra = new Date("2026-08-20T06:00:00.000Z");
    expect(earliestMonth([kartik, bhadra], ["2083-06"])).toBe("2083-05");
    expect(earliestMonth([kartik], ["2083-04"])).toBe("2083-04");
  });

  it("buckets a record by Kathmandu time", () => {
    expect(earliestMonth([new Date("2026-09-16T18:15:00.000Z")], [])).toBe("2083-06");
  });

  it("is null without records", () => {
    expect(earliestMonth([], [])).toBeNull();
  });
});
