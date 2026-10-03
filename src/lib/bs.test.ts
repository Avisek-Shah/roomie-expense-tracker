import { adToBs as packageAdToBs } from "@sbmdkl/nepali-date-converter";
import { describe, expect, it } from "vitest";

import {
  adToBs,
  BS_MONTH_NAMES,
  bsDateOf,
  bsMonthBounds,
  bsMonthName,
  bsMonthOf,
  bsTableEnd,
  bsToAd,
  daysInBsMonth,
  formatBsDay,
  isBsMonthKey,
  shiftBsMonth,
  type BsDate,
} from "./bs";

const MS_PER_DAY = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");
const ymd = ({ year, month, day }: BsDate) => `${year}-${pad(month)}-${pad(day)}`;
const bs = (value: string): BsDate => {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
};

// Verify against an official calendar before merging
const MONTH_STARTS_2083 = [
  ["2083-01", "2026-04-14", 31],
  ["2083-02", "2026-05-15", 31],
  ["2083-03", "2026-06-15", 32],
  ["2083-04", "2026-07-17", 31],
  ["2083-05", "2026-08-17", 31],
  ["2083-06", "2026-09-17", 31],
  ["2083-07", "2026-10-18", 30],
  ["2083-08", "2026-11-17", 29],
  ["2083-09", "2026-12-16", 30],
  ["2083-10", "2027-01-15", 29],
  ["2083-11", "2027-02-13", 30],
  ["2083-12", "2027-03-15", 30],
] as const;

// Provisional: verify against the official 2084 calendar before merging
const MONTH_STARTS_2084 = [
  ["2084-01", "2027-04-14", 31],
  ["2084-02", "2027-05-15", 31],
  ["2084-03", "2027-06-15", 32],
  ["2084-04", "2027-07-17", 31],
  ["2084-05", "2027-08-17", 31],
  ["2084-06", "2027-09-17", 30],
  ["2084-07", "2027-10-17", 30],
  ["2084-08", "2027-11-16", 30],
  ["2084-09", "2027-12-16", 29],
  ["2084-10", "2028-01-14", 30],
  ["2084-11", "2028-02-13", 30],
  ["2084-12", "2028-03-14", 30],
] as const;

describe("adToBs and bsToAd", () => {
  // Verify against an official calendar before merging
  it.each([
    ["2026-04-14", "2083-01-01"],
    ["2026-05-01", "2083-01-18"],
    ["2026-09-14", "2083-05-29"],
    ["2026-09-17", "2083-06-01"],
    ["2026-10-01", "2083-06-15"],
    ["2026-10-03", "2083-06-17"],
    ["2026-10-17", "2083-06-31"],
    ["2026-10-18", "2083-07-01"],
    ["2026-11-10", "2083-07-24"],
    ["2026-12-30", "2083-09-15"],
    ["2027-02-07", "2083-10-24"],
    ["2027-03-09", "2083-11-25"],
    ["2027-04-13", "2083-12-30"],
  ])("converts %s to %s and back", (ad, bsDay) => {
    expect(ymd(adToBs(ad))).toBe(bsDay);
    expect(bsToAd(bs(bsDay))).toBe(ad);
  });

  // Verify against an official calendar before merging
  it.each(MONTH_STARTS_2083)("round-trips the first and last day of %s", (key, startAd, length) => {
    const [year, month] = key.split("-").map(Number);
    expect(bsToAd({ year, month, day: 1 })).toBe(startAd);
    expect(ymd(adToBs(startAd))).toBe(`${key}-01`);
    const lastAd = bsToAd({ year, month, day: length });
    expect(ymd(adToBs(lastAd))).toBe(`${key}-${pad(length)}`);
  });

  // Provisional: verify against the official 2084 calendar before merging
  it.each(MONTH_STARTS_2084)("round-trips the first and last day of %s", (key, startAd, length) => {
    const [year, month] = key.split("-").map(Number);
    expect(bsToAd({ year, month, day: 1 })).toBe(startAd);
    expect(ymd(adToBs(startAd))).toBe(`${key}-01`);
    const lastAd = bsToAd({ year, month, day: length });
    expect(ymd(adToBs(lastAd))).toBe(`${key}-${pad(length)}`);
  });

  it("accepts day 32 only where the month has it", () => {
    expect(bsToAd(bs("2083-03-32"))).toBe("2026-07-16");
    expect(() => bsToAd(bs("2083-04-32"))).toThrow(RangeError);
  });

  it.each(["2083-00-10", "2083-13-01", "2083-07-31", "2083-08-30", "2083-10-30", "2083-06-00"])(
    "rejects %s",
    (value) => {
      expect(() => bsToAd(bs(value))).toThrow(RangeError);
    },
  );

  it("refuses days outside the table", () => {
    expect(() => adToBs("2026-04-13")).toThrow(RangeError);
    expect(() => bsMonthOf(new Date("2026-04-13T18:14:59.999Z"))).toThrow(RangeError);
  });

  it("agrees with @sbmdkl/nepali-date-converter on every day of 2083", () => {
    for (let day = Date.UTC(2026, 3, 14); day < Date.UTC(2027, 3, 14); day += MS_PER_DAY) {
      const ad = new Date(day).toISOString().slice(0, 10);
      expect(String(packageAdToBs(ad))).toBe(ymd(adToBs(ad)));
    }
  });
});

describe("daysInBsMonth", () => {
  // Verify against an official calendar before merging
  it.each(MONTH_STARTS_2083)("gives %s its length", (key, _startAd, length) => {
    const [year, month] = key.split("-").map(Number);
    expect(daysInBsMonth(year, month)).toBe(length);
  });

  it("covers 29, 30, 31 and 32 day months", () => {
    expect([daysInBsMonth(2083, 8), daysInBsMonth(2083, 7), daysInBsMonth(2083, 6), daysInBsMonth(2083, 3)]).toEqual([
      29, 30, 31, 32,
    ]);
  });
});

describe("bsMonthOf", () => {
  // Verify against an official calendar before merging
  it.each([
    ["2026-09-16T18:14:59.000Z", "2083-05"],
    ["2026-09-16T18:14:59.999Z", "2083-05"],
    ["2026-09-16T18:15:00.000Z", "2083-06"],
    ["2026-10-17T18:14:59.000Z", "2083-06"],
    ["2026-10-17T18:15:00.000Z", "2083-07"],
    // 00:30 on 1 Kartik in Kathmandu; a UTC server still says 17 Oct
    ["2026-10-17T18:45:00.000Z", "2083-07"],
    ["2027-04-13T18:14:59.000Z", "2083-12"],
    ["2027-04-13T18:15:00.000Z", "2084-01"],
  ])("puts %s in %s", (utc, key) => {
    expect(bsMonthOf(new Date(utc))).toBe(key);
  });

  it("keeps one BS month across two AD months", () => {
    expect(bsMonthOf(new Date("2026-09-30T06:00:00.000Z"))).toBe("2083-06");
    expect(bsMonthOf(new Date("2026-10-01T06:00:00.000Z"))).toBe("2083-06");
  });

  it("reads the day in Kathmandu, not UTC", () => {
    expect(ymd(bsDateOf(new Date("2026-10-01T20:00:00.000Z")))).toBe("2083-06-16");
  });
});

describe("bsMonthBounds", () => {
  // Verify against an official calendar before merging
  it.each([
    ["2083-06", "2026-09-16T18:15:00.000Z", "2026-10-17T18:15:00.000Z"],
    ["2083-07", "2026-10-17T18:15:00.000Z", "2026-11-16T18:15:00.000Z"],
    ["2083-12", "2027-03-14T18:15:00.000Z", "2027-04-13T18:15:00.000Z"],
  ])("bounds %s by Kathmandu midnights", (key, start, end) => {
    const bounds = bsMonthBounds(key);
    expect([bounds.start.toISOString(), bounds.end.toISOString()]).toEqual([start, end]);
  });

  it.each(MONTH_STARTS_2083.map(([key]) => key))("agrees with bsMonthOf for %s", (key) => {
    const { start, end } = bsMonthBounds(key);
    expect(bsMonthOf(start)).toBe(key);
    expect(bsMonthOf(new Date(end.getTime() - 1))).toBe(key);
    expect(bsMonthOf(end)).toBe(shiftBsMonth(key, 1));
  });
});

describe("shiftBsMonth", () => {
  it.each([
    ["2083-12", 1, "2084-01"],
    ["2084-01", -1, "2083-12"],
    ["2083-06", 1, "2083-07"],
    ["2083-01", -1, "2082-12"],
    ["2083-03", 12, "2084-03"],
    ["2083-06", -18, "2081-12"],
  ])("moves %s by %i to %s", (key, delta, expected) => {
    expect(shiftBsMonth(key, delta)).toBe(expected);
  });
});

describe("isBsMonthKey", () => {
  it.each(["2083-01", "2083-06", "2084-12"])("accepts %s", (value) => {
    expect(isBsMonthKey(value)).toBe(true);
  });

  it.each([
    ["2083-13"],
    ["2083-00"],
    ["2083-6"],
    ["abc"],
    [""],
    ["1899-01"],
    ["2100-01"],
    ["2082-12"],
    [["2083-06"]],
    [null],
    [undefined],
  ])("rejects %j", (value) => {
    expect(isBsMonthKey(value)).toBe(false);
  });
});

describe("bsMonthName", () => {
  it("uses the canonical names", () => {
    expect(BS_MONTH_NAMES).toEqual([
      "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
      "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
    ]);
  });

  it.each([
    ["2083-01", "Baisakh 2083"],
    ["2083-06", "Ashwin 2083"],
    ["2083-12", "Chaitra 2083"],
  ])("names %s as %s", (key, name) => {
    expect(bsMonthName(key)).toBe(name);
  });

  it("shows an unknown key as is, never as a wrong BS month", () => {
    expect(bsMonthName("2026-09")).toBe("2026-09");
  });
});

describe("formatBsDay", () => {
  const now = new Date("2026-10-03T06:00:00.000Z");

  it.each([
    ["2026-10-03T06:00:00.000Z", "17 Ashwin"],
    ["2026-09-16T18:15:00.000Z", "1 Ashwin"],
    ["2026-07-16T06:00:00.000Z", "32 Ashadh"],
    ["2027-04-14T06:00:00.000Z", "1 Baisakh 2084"],
  ])("shows %s as %s", (utc, label) => {
    expect(formatBsDay(new Date(utc), now)).toBe(label);
  });
});

describe("calendar table", () => {
  // Fails early so next year's calendar is added before it is needed
  it("covers at least 90 more days", () => {
    expect(bsTableEnd().getTime() - Date.now()).toBeGreaterThan(90 * MS_PER_DAY);
  });
});
