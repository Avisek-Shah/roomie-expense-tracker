import { describe, expect, it } from "vitest";

import { Prisma } from "../generated/prisma/browser";
import {
  COLLECT_FORMAT,
  COLLECTION_EDIT_TEXT,
  describeProblem,
  formatCollectionCreated,
  formatCollectionExists,
  formatCommandReject,
  formatEditNotApplied,
  formatEditReject,
  formatPaymentRemoved,
  formatPaymentStatus,
  formatPaymentUpdated,
  formatRemoved,
  formatReject,
  formatUnknownCollection,
  formatUpdated,
  HELP_TEXT,
  PAID_FORMAT,
} from "./messages";

const d = (value: string) => new Prisma.Decimal(value);

describe("messages", () => {
  it("names every outcome in the help text", () => {
    expect(HELP_TEXT).toContain("200 milk");
    expect(HELP_TEXT).toContain("👍");
    expect(HELP_TEXT).toContain("2kg aalu 200");
  });

  it("quotes the segment and gives a fix hint", () => {
    expect(describeProblem({ segment: "chicken", reason: "no_amount" })).toBe(
      '• "chicken": no amount found (write it like: 200 chicken)',
    );
  });

  it("truncates a long segment to 60 characters", () => {
    const quoted = describeProblem({ segment: "x".repeat(200), reason: "no_amount" });
    expect(quoted).toContain(`"${"x".repeat(59)}…"`);
  });

  it("lists every problem in one reply", () => {
    expect(
      formatReject([
        { segment: "chicken", reason: "no_amount" },
        { segment: "2 kg aalu 200", reason: "multiple_numbers" },
      ]),
    ).toBe(
      [
        "Nothing was saved. I couldn't read:",
        '• "chicken": no amount found (write it like: 200 chicken)',
        '• "2 kg aalu 200": more than one number (write units together: 2kg aalu 200)',
        "Fix it and send the whole message again.",
      ].join("\n"),
    );
  });

  it("summarises the items kept after an edit", () => {
    expect(
      formatUpdated([
        { index: 0, amount: "200", description: "aalu" },
        { index: 1, amount: "110", description: "sabji" },
      ]),
    ).toBe("Updated: 200 aalu, 110 sabji");
  });

  it("reports how many expenses an edit removed", () => {
    expect(formatRemoved(3)).toBe("Removed 3 expense(s) from that message.");
  });

  it("says the old values stand when an edit cannot be read", () => {
    const reply = formatEditReject([{ segment: "chicken", reason: "no_amount" }]);
    expect(reply.split("\n")[0]).toBe("Edit not applied, old values kept.");
    expect(reply).toContain('• "chicken": no amount found');
  });
});

describe("messages: collections and payments", () => {
  const grocery = { label: "grocery", month: "2026-09", amountPerPerson: d("1500.00") };

  it("keeps the expense help and adds the commands", () => {
    expect(HELP_TEXT.startsWith("Roomly: how to add expenses")).toBe(true);
    expect(HELP_TEXT).toContain("Collections and payments:");
    expect(HELP_TEXT).toContain("/collect grocery 1500");
    expect(HELP_TEXT).toContain("/paid 1500 grocery");
  });

  it("confirms a new collection without trailing zeros", () => {
    expect(formatCollectionCreated(grocery)).toBe("Created: grocery, 1500 each for 2026-09");
    expect(formatCollectionCreated({ ...grocery, label: "wifi", amountPerPerson: d("269.50") })).toBe(
      "Created: wifi, 269.5 each for 2026-09",
    );
  });

  it("says an existing collection was left alone", () => {
    expect(formatCollectionExists(grocery)).toBe(
      'There\'s already a "grocery" collection for 2026-09 (1500 each). Nothing changed.',
    );
  });

  it("shows what is still to pay", () => {
    expect(formatPaymentStatus("D", grocery, d("1000"))).toBe(
      "D: grocery (2026-09), 1000 of 1500, 500 still to pay",
    );
  });

  it("shows a payment in full", () => {
    expect(formatPaymentStatus("A", grocery, d("1500"))).toBe(
      "A: grocery (2026-09), 1500 of 1500, paid in full",
    );
  });

  it("shows an over-payment as extra", () => {
    expect(formatPaymentStatus("A", grocery, d("1600"))).toBe(
      "A: grocery (2026-09), 1600 of 1500, paid in full (100 extra)",
    );
  });

  it("lists this month's collections when the label is unknown", () => {
    expect(
      formatUnknownCollection("grocry", "2026-09", [grocery, { label: "wifi", month: "2026-09" }]),
    ).toBe(
      'I don\'t see a "grocry" collection. Open collections: grocery (2026-09), wifi (2026-09). To create one: /collect <label> <amount each>',
    );
  });

  it("says when the month has no collections at all", () => {
    expect(formatUnknownCollection("grocery", "2026-10", [])).toBe(
      "There are no collections for 2026-10 yet. Create one with: /collect <label> <amount each>",
    );
  });

  it.each([
    ["no_amount", "No amount found"],
    ["no_description", "Missing the collection name"],
    ["empty", "Nothing after the command"],
    ["label_too_long", "The name is too long (max 40 characters)"],
    ["too_many_decimals", "Too many decimal places (max 2 decimals)"],
  ] as const)("explains %s with the command format", (reason, hint) => {
    expect(formatCommandReject(reason, PAID_FORMAT)).toBe(
      `Nothing was saved. ${hint}. Format: /paid <amount> <label>`,
    );
  });

  it("shows the /collect format for a /collect problem", () => {
    expect(formatCommandReject("empty", COLLECT_FORMAT)).toBe(
      "Nothing was saved. Nothing after the command. Format: /collect <label> <amount each>",
    );
  });
});

describe("messages: edited payments", () => {
  const grocery = { label: "grocery", month: "2026-09", amountPerPerson: d("1500") };

  it("tells the group how to fix a /paid typo", () => {
    expect(HELP_TEXT).toContain('Typo in /paid? Edit the message. To remove it, edit it to "cancel".');
  });

  it("prefixes the new status with Updated", () => {
    expect(formatPaymentUpdated("D", grocery, d("1200"))).toBe(
      "Updated: D: grocery (2026-09), 1200 of 1500, 300 still to pay",
    );
  });

  it("confirms a removed payment", () => {
    expect(formatPaymentRemoved(d("1000.00"), "grocery")).toBe(
      "Removed your payment of 1000 for grocery.",
    );
  });

  it("says a bad /paid edit kept the old values", () => {
    expect(formatEditNotApplied(formatCommandReject("no_amount", PAID_FORMAT))).toBe(
      "Edit not applied, old values kept.\nNothing was saved. No amount found. Format: /paid <amount> <label>",
    );
  });

  it("refuses to change a collection by editing", () => {
    expect(COLLECTION_EDIT_TEXT).toBe(
      "Collections can't be changed by editing. Ask the person who runs Roomly to fix it.",
    );
  });
});
