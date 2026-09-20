import { describe, expect, it } from "vitest";

import { parseMessage } from "./parseMessage";

describe("parseMessage: ignore", () => {
  it("ignores chat with no digit in it", () => {
    expect(parseMessage("haha ok")).toEqual({ kind: "ignore" });
  });

  it("ignores a bot command", () => {
    expect(parseMessage("/help")).toEqual({ kind: "ignore" });
    expect(parseMessage("/help@roomly_bot")).toEqual({ kind: "ignore" });
  });
});

describe("parseMessage: single item", () => {
  it("parses an amount followed by a description", () => {
    expect(parseMessage("200 milk")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "200", description: "milk" }],
    });
  });

  it("parses an amount that comes last", () => {
    expect(parseMessage("sabji 110")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "110", description: "sabji" }],
    });
  });

  it("parses an amount that sits in the middle", () => {
    expect(parseMessage("aasti ko 200 ko aalu")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "200", description: "aasti ko ko aalu" }],
    });
  });

  it("treats a comma between digits as a thousands separator", () => {
    expect(parseMessage("1,200 rice")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "1200", description: "rice" }],
    });
  });

  it("parses two decimal places", () => {
    expect(parseMessage("12.50 tea")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "12.50", description: "tea" }],
    });
  });

  it("keeps a unit written together with its number inside the description", () => {
    expect(parseMessage("2kg aalu 200")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "200", description: "2kg aalu" }],
    });
  });

  it("keeps bracketed notes in the description", () => {
    expect(parseMessage("200 milk (amul)")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "200", description: "milk (amul)" }],
    });
  });

  it("collapses whitespace and trims the message and the description", () => {
    expect(parseMessage("  150   eggs and bread  ")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "150", description: "eggs and bread" }],
    });
  });
});

describe("parseMessage: currency markers", () => {
  it.each(["Rs 200 milk", "Rs.200 milk", "200/- milk", "रु 200 milk", "NPR 200 milk"])(
    "strips the currency marker from %s",
    (text) => {
      expect(parseMessage(text)).toEqual({
        kind: "expenses",
        items: [{ index: 0, amount: "200", description: "milk" }],
      });
    },
  );

  it("does not strip letters that merely end in rs", () => {
    expect(parseMessage("cars 200")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "200", description: "cars" }],
    });
  });
});

describe("parseMessage: several items", () => {
  const threeItems = {
    kind: "expenses",
    items: [
      { index: 0, amount: "110", description: "sabji" },
      { index: 1, amount: "200", description: "chicken" },
      { index: 2, amount: "10", description: "dhaniya" },
    ],
  };

  it("splits on commas", () => {
    expect(parseMessage("110 sabji, 200 chicken, 10 dhaniya")).toEqual(threeItems);
  });

  it("splits on new lines", () => {
    expect(parseMessage("110 sabji\n200 chicken\n10 dhaniya")).toEqual(threeItems);
  });

  it("drops a trailing comma and blank lines", () => {
    expect(parseMessage("110 sabji,\n\n200 chicken")).toEqual({
      kind: "expenses",
      items: [
        { index: 0, amount: "110", description: "sabji" },
        { index: 1, amount: "200", description: "chicken" },
      ],
    });
  });
});

describe("parseMessage: reject", () => {
  it("rejects a segment with more than one number", () => {
    expect(parseMessage("2 kg aalu 200")).toEqual({
      kind: "reject",
      problems: [{ segment: "2 kg aalu 200", reason: "multiple_numbers" }],
    });
  });

  it("rejects the whole message when one segment has no amount", () => {
    expect(parseMessage("110 sabji, chicken")).toEqual({
      kind: "reject",
      problems: [{ segment: "chicken", reason: "no_amount" }],
    });
  });

  it("rejects an amount with no description", () => {
    expect(parseMessage("200")).toEqual({
      kind: "reject",
      problems: [{ segment: "200", reason: "no_description" }],
    });
  });

  it.each(["0 milk", "-50 milk"])("rejects %s as zero or negative", (text) => {
    expect(parseMessage(text)).toEqual({
      kind: "reject",
      problems: [{ segment: text, reason: "zero_or_negative" }],
    });
  });

  it("rejects more than two decimal places", () => {
    expect(parseMessage("200.505 milk")).toEqual({
      kind: "reject",
      problems: [{ segment: "200.505 milk", reason: "too_many_decimals" }],
    });
  });

  it("rejects an amount too large for Decimal(12, 2)", () => {
    expect(parseMessage("99999999999 milk")).toEqual({
      kind: "reject",
      problems: [{ segment: "99999999999 milk", reason: "too_large" }],
    });
  });

  it("accepts the largest amount the column can hold", () => {
    expect(parseMessage("9999999999.99 rent")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "9999999999.99", description: "rent" }],
    });
  });

  it("reports every bad segment at once and saves nothing", () => {
    expect(parseMessage("chicken, 2 kg aalu 200, 200 milk")).toEqual({
      kind: "reject",
      problems: [
        { segment: "chicken", reason: "no_amount" },
        { segment: "2 kg aalu 200", reason: "multiple_numbers" },
      ],
    });
  });
});

describe("parseMessage: known false positive", () => {
  // The parser reads structure, not meaning, so any chat line holding exactly
  // one number looks like an expense. HELP_TEXT warns the group about this.
  // Tightening it would mean requiring the amount first or last in a segment.
  it("saves ordinary chat that contains a single number", () => {
    expect(parseMessage("coming in 5 min")).toEqual({
      kind: "expenses",
      items: [{ index: 0, amount: "5", description: "coming in min" }],
    });
  });
});
