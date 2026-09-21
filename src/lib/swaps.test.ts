import { describe, expect, it } from "vitest";

import { daysBetween, formatDayMonth, lastedDays, parseSwapArgs } from "./swaps";

const dates = (values: string[]) => values.map((value) => new Date(value));

describe("daysBetween", () => {
  it.each([
    ["2026-10-01", "2026-11-08", 38],
    ["2026-12-20", "2027-01-10", 21],
    ["2026-11-08", "2026-11-08", 0],
    ["2028-02-28", "2028-03-01", 2],
    ["2026-11-08", "2026-10-01", -38],
  ])("counts %s to %s as %i", (fromDay, toDay, days) => {
    expect(daysBetween(fromDay, toDay)).toBe(days);
  });
});

describe("lastedDays", () => {
  it.each([
    ["no swaps", [], []],
    ["one swap, nothing to measure", ["2026-10-01T00:15:00Z"], []],
    // UTC dates would give 37.
    ["an early-morning swap", ["2026-10-01T00:15:00Z", "2026-11-07T23:15:00Z"], [38]],
    ["the same Kathmandu day", ["2026-11-08T00:15:00Z", "2026-11-08T03:15:00Z"], [0]],
    ["across the year boundary", ["2026-12-20T04:15:00Z", "2027-01-10T04:15:00Z"], [21]],
    // UTC dates would give 0.
    ["23:30 then 00:30 in Kathmandu", ["2026-10-01T17:45:00Z", "2026-10-01T18:45:00Z"], [1]],
    [
      "three swaps as two gaps",
      ["2026-09-01T04:15:00Z", "2026-10-01T04:15:00Z", "2026-10-31T04:15:00Z"],
      [30, 30],
    ],
  ])("measures %s", (_, swapDates, expected) => {
    expect(lastedDays(dates(swapDates))).toEqual(expected);
  });
});

describe("formatDayMonth", () => {
  it.each([
    ["2026-10-01", "1 Oct"],
    ["2026-11-08", "8 Nov"],
    ["2026-09-30", "30 Sep"],
  ])("shows %s as %s", (day, expected) => {
    expect(formatDayMonth(day)).toBe(expected);
  });
});

describe("parseSwapArgs: accept", () => {
  it.each([
    ["gas", "gas"],
    ["  Gas  ", "gas"],
    ["RICE", "rice"],
    ["gas2", "gas2"],
    ["चामल", "चामल"],
  ])("reads %j as %s", (args, item) => {
    expect(parseSwapArgs(args)).toEqual({ ok: true, item });
  });

  it("accepts an item of exactly 40 characters", () => {
    const item = "a".repeat(40);
    expect(parseSwapArgs(item)).toEqual({ ok: true, item });
  });
});

describe("parseSwapArgs: reject", () => {
  it.each([
    ["", "missing"],
    ["   ", "missing"],
    ["gas cylinder", "too_many"],
    // The word count is checked before the letter check.
    ["200 gas", "too_many"],
    ["200", "no_letter"],
    ["a".repeat(41), "label_too_long"],
  ])("rejects %j as %s", (args, reason) => {
    expect(parseSwapArgs(args)).toEqual({ ok: false, reason });
  });
});
