import { describe, expect, it } from "vitest";

import { parseExpenseMessage } from "./parseExpense";

describe("parseExpenseMessage", () => {
  it("parses a whole-number amount and its description", () => {
    expect(parseExpenseMessage("200 milk")).toEqual({
      amount: 200,
      description: "milk",
    });
  });

  it("parses an amount with two decimal places", () => {
    expect(parseExpenseMessage("200.50 milk")).toEqual({
      amount: 200.5,
      description: "milk",
    });
  });

  it("trims surrounding whitespace from the message and the description", () => {
    expect(parseExpenseMessage("  150   eggs and bread  ")).toEqual({
      amount: 150,
      description: "eggs and bread",
    });
  });

  it("ignores a message that is not in the expense format", () => {
    expect(parseExpenseMessage("hey what's up")).toBeNull();
  });

  it("ignores an amount with no description", () => {
    expect(parseExpenseMessage("200")).toBeNull();
  });

  it("ignores a zero amount", () => {
    expect(parseExpenseMessage("0 test")).toBeNull();
  });

  it("ignores a negative amount", () => {
    expect(parseExpenseMessage("-50 test")).toBeNull();
  });

  // The amount column is Decimal(12, 2): more than two decimal places would be
  // rounded by the database, storing a different number than the user typed.
  it("ignores an amount with more than two decimal places", () => {
    expect(parseExpenseMessage("200.505 milk")).toBeNull();
  });

  it("accepts an amount with exactly two decimal places", () => {
    expect(parseExpenseMessage("200.50 milk")).not.toBeNull();
  });

  // Decimal(12, 2) holds ten integer digits, so 10,000,000,000 overflows.
  it("ignores an amount of ten billion or more", () => {
    expect(parseExpenseMessage("10000000000 rent")).toBeNull();
  });

  it("accepts the largest amount the column can hold", () => {
    expect(parseExpenseMessage("9999999999.99 rent")).toEqual({
      amount: 9999999999.99,
      description: "rent",
    });
  });
});
