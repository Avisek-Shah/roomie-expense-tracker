import { describe, expect, it } from "vitest";

import { Prisma } from "../generated/prisma/browser";
import { displayName, formatDayLabel, formatMoney, formatTime, formatWhen, initials } from "./format";

const d = (value: string) => new Prisma.Decimal(value);
// Thu 24 Sep 2026, 10:42 AM in Kathmandu
const now = new Date("2026-09-24T04:57:00.000Z");

describe("formatMoney", () => {
  it.each([
    ["0", "Rs 0.00"],
    ["200", "Rs 200.00"],
    ["269.5", "Rs 269.50"],
    ["999.99", "Rs 999.99"],
    ["1500", "Rs 1,500.00"],
    ["24700", "Rs 24,700.00"],
    ["1000000", "Rs 1,000,000.00"],
  ])("formats %s as %s", (amount, text) => {
    expect(formatMoney(d(amount))).toBe(text);
  });
});

describe("formatTime", () => {
  it.each([
    ["2026-09-24T02:25:00.000Z", "8:10 AM"],
    ["2026-09-23T12:57:00.000Z", "6:42 PM"],
    ["2026-09-23T18:15:00.000Z", "12:00 AM"],
    ["2026-09-24T06:15:00.000Z", "12:00 PM"],
  ])("shows %s as %s", (utc, text) => {
    expect(formatTime(new Date(utc))).toBe(text);
  });
});

describe("formatDayLabel", () => {
  it.each([
    ["2026-09-24T02:25:00.000Z", "Today"],
    ["2026-09-23T18:15:00.000Z", "Today"],
    ["2026-09-23T18:14:59.000Z", "Yesterday"],
    ["2026-09-23T12:57:00.000Z", "Yesterday"],
    ["2026-09-20T03:30:00.000Z", "Sun 4 Ashwin"],
  ])("labels %s as %s", (utc, label) => {
    expect(formatDayLabel(new Date(utc), now)).toBe(label);
  });

  it("adds the BS year when it is not this year", () => {
    expect(formatDayLabel(new Date("2027-04-13T06:00:00.000Z"), new Date("2027-04-20T06:00:00.000Z"))).toBe(
      "Tue 30 Chaitra 2083",
    );
  });
});

describe("formatWhen", () => {
  it("joins today with a space", () => {
    expect(formatWhen(new Date("2026-09-24T02:25:00.000Z"), now)).toBe("Today 8:10 AM");
  });

  it("joins older days with a comma", () => {
    expect(formatWhen(new Date("2026-09-20T03:30:00.000Z"), now)).toBe("Sun 4 Ashwin, 9:15 AM");
  });
});

describe("displayName", () => {
  it.each([
    [{ displayName: "Ram", username: "ram_k" }, "Ram"],
    [{ displayName: null, username: "ram_k" }, "ram_k"],
    [{ displayName: "", username: null }, "Someone"],
  ])("names %j as %s", (user, name) => {
    expect(displayName(user)).toBe(name);
  });
});

describe("initials", () => {
  it.each([
    ["mina", "M"],
    ["चिया", "च"],
    ["", "?"],
  ])("takes %s to %s", (name, letter) => {
    expect(initials(name)).toBe(letter);
  });
});
