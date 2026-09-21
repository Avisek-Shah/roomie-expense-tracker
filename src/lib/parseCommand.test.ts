import { describe, expect, it } from "vitest";

import { parseCommandArgs } from "./parseCommand";

describe("parseCommandArgs: accept", () => {
  it.each(["grocery 1500", "1500 grocery"])("reads the amount on either side: %s", (args) => {
    expect(parseCommandArgs(args)).toEqual({ ok: true, amount: "1500", label: "grocery" });
  });

  it("lowercases a label of several words", () => {
    expect(parseCommandArgs("Gas Cylinder 500")).toEqual({
      ok: true,
      amount: "500",
      label: "gas cylinder",
    });
  });

  it("keeps a decimal amount as a string", () => {
    expect(parseCommandArgs("wifi 269.5")).toEqual({ ok: true, amount: "269.5", label: "wifi" });
  });

  it.each(["1,500 grocery", "Rs 1500 grocery"])("cleans the amount in %s", (args) => {
    expect(parseCommandArgs(args)).toEqual({ ok: true, amount: "1500", label: "grocery" });
  });

  it("trims and collapses whitespace in the label", () => {
    expect(parseCommandArgs("  1500   Gas    Cylinder  ")).toEqual({
      ok: true,
      amount: "1500",
      label: "gas cylinder",
    });
  });

  it("accepts a label of exactly 40 characters", () => {
    const label = "a".repeat(40);
    expect(parseCommandArgs(`1500 ${label}`)).toEqual({ ok: true, amount: "1500", label });
  });
});

describe("parseCommandArgs: reject", () => {
  it.each([
    ["grocery", "no_amount"],
    ["1500", "no_description"],
    ["2 kg rice 600", "multiple_numbers"],
    ["1500 grocery, 269.5 wifi", "multiple_numbers"],
    ["grocery 0", "zero_or_negative"],
    ["grocery 12.505", "too_many_decimals"],
    ["", "empty"],
    ["   ", "empty"],
    [`1500 ${"a".repeat(41)}`, "label_too_long"],
  ])("rejects %j as %s", (args, reason) => {
    expect(parseCommandArgs(args)).toEqual({ ok: false, reason });
  });
});
