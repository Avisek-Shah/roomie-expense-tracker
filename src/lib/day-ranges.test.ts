import { describe, expect, it } from "vitest";

import { kathmanduDay } from "./collections";
import { dayRangeBounds, formatDayRange, rangePresets, resolveDayRange, shiftDay } from "./day-ranges";

const today = "2026-09-24";

describe("resolveDayRange", () => {
  it("keeps a valid range", () => {
    expect(resolveDayRange("2026-08-05", "2026-09-10", today)).toEqual({ from: "2026-08-05", to: "2026-09-10" });
  });

  it.each([
    [undefined, undefined],
    ["2026-08-05", undefined],
    ["2026-8-5", "2026-09-10"],
    ["2026-02-30", "2026-09-10"],
    [["2026-08-05"], "2026-09-10"],
    ["yesterday", "2026-09-10"],
  ])("falls back to this month for %j to %j", (from, to) => {
    expect(resolveDayRange(from, to, today)).toEqual({ from: "2026-09-01", to: today });
  });

  it("swaps a backwards range", () => {
    expect(resolveDayRange("2026-09-10", "2026-08-05", today)).toEqual({ from: "2026-08-05", to: "2026-09-10" });
  });

  it("clamps future days to today", () => {
    expect(resolveDayRange("2026-09-20", "2026-12-01", today)).toEqual({ from: "2026-09-20", to: today });
    expect(resolveDayRange("2026-10-01", "2026-12-01", today)).toEqual({ from: today, to: today });
  });
});

describe("dayRangeBounds", () => {
  it("covers whole Kathmandu days", () => {
    const { start, end } = dayRangeBounds({ from: "2026-08-05", to: "2026-09-10" });
    expect(start.toISOString()).toBe("2026-08-04T18:15:00.000Z");
    expect(end.toISOString()).toBe("2026-09-10T18:15:00.000Z");
    expect(kathmanduDay(start)).toBe("2026-08-05");
    expect(kathmanduDay(new Date(end.getTime() - 1))).toBe("2026-09-10");
  });

  it("covers one full day when from equals to", () => {
    const { start, end } = dayRangeBounds({ from: today, to: today });
    expect(end.getTime() - start.getTime()).toBe(86_400_000);
  });
});

describe("shiftDay", () => {
  it.each([
    ["2026-09-01", -1, "2026-08-31"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2028-02-28", 1, "2028-02-29"],
  ])("shifts %s by %i to %s", (day, delta, expected) => {
    expect(shiftDay(day, delta)).toBe(expected);
  });
});

describe("rangePresets", () => {
  it("builds ranges ending today or last month", () => {
    expect(rangePresets(today)).toEqual([
      { label: "Last 7 days", from: "2026-09-18", to: today },
      { label: "This month", from: "2026-09-01", to: today },
      { label: "Last month", from: "2026-08-01", to: "2026-08-31" },
      { label: "Last 3 months", from: "2026-07-01", to: today },
    ]);
  });

  it("rolls back across the new year", () => {
    expect(rangePresets("2026-01-03")[2]).toEqual({ label: "Last month", from: "2025-12-01", to: "2025-12-31" });
  });
});

describe("formatDayRange", () => {
  it.each([
    [{ from: "2026-08-05", to: "2026-09-10" }, "5 Aug – 10 Sep 2026"],
    [{ from: "2025-12-20", to: "2026-01-05" }, "20 Dec 2025 – 5 Jan 2026"],
    [{ from: today, to: today }, "24 Sep 2026"],
  ])("labels %j as %s", (range, expected) => {
    expect(formatDayRange(range)).toBe(expected);
  });
});
