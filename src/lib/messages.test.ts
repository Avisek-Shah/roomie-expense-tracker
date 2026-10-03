import { describe, expect, it } from "vitest";

import { Prisma } from "../generated/prisma/browser";
import {
  ADMINS_ONLY_TEXT,
  COLLECT_FORMAT,
  COLLECTION_EDIT_TEXT,
  describeProblem,
  formatCollectionCreated,
  formatCollectionExists,
  formatCollectionNotCreated,
  formatCommandReject,
  formatDashboardLink,
  formatEditNotApplied,
  formatEditReject,
  formatLinkResult,
  formatPaymentRemoved,
  formatPaymentStatus,
  formatPaymentUpdated,
  formatRemoved,
  formatReject,
  formatSetupHint,
  formatSwapFirst,
  formatSwapHint,
  formatSwapLasted,
  formatSwapRemoved,
  formatSwapSameDay,
  formatSwapSaved,
  formatSwapUpdated,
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
  const grocery = { label: "grocery", month: "2083-06", amountPerPerson: d("1500.00") };

  it("keeps the expense help and adds the commands", () => {
    expect(HELP_TEXT.startsWith("Roomly: how to add expenses")).toBe(true);
    expect(HELP_TEXT).toContain("Collections and payments:");
    expect(HELP_TEXT).toContain("/collect grocery 1500");
    expect(HELP_TEXT).toContain("/paid 1500 grocery");
  });

  it("says months follow the BS calendar", () => {
    expect(HELP_TEXT).toContain(
      "- Months follow the Nepali calendar (BS): a collection belongs to the BS month it was created in.",
    );
  });

  it("confirms a new collection without trailing zeros", () => {
    expect(formatCollectionCreated(grocery)).toBe("Created: grocery, 1500 each for Ashwin 2083");
    expect(formatCollectionCreated({ ...grocery, label: "wifi", amountPerPerson: d("269.50") })).toBe(
      "Created: wifi, 269.5 each for Ashwin 2083",
    );
  });

  it("says an existing collection was left alone", () => {
    expect(formatCollectionExists(grocery)).toBe(
      'There\'s already a "grocery" collection for Ashwin 2083 (1500 each). Nothing changed.',
    );
  });

  it("shows what is still to pay", () => {
    expect(formatPaymentStatus("D", grocery, d("1000"))).toBe(
      "D: grocery (Ashwin 2083), 1000 of 1500, 500 still to pay",
    );
  });

  it("shows a payment in full", () => {
    expect(formatPaymentStatus("A", grocery, d("1500"))).toBe(
      "A: grocery (Ashwin 2083), 1500 of 1500, paid in full",
    );
  });

  it("shows an over-payment as extra", () => {
    expect(formatPaymentStatus("A", grocery, d("1600"))).toBe(
      "A: grocery (Ashwin 2083), 1600 of 1500, paid in full (100 extra)",
    );
  });

  it("lists this month's collections when the label is unknown", () => {
    expect(
      formatUnknownCollection("grocry", "2083-06", [grocery, { label: "wifi", month: "2083-06" }]),
    ).toBe(
      'I don\'t see a "grocry" collection. Open collections: grocery (Ashwin 2083), wifi (Ashwin 2083). To create one: /collect <label> <amount each>',
    );
  });

  it("says when the month has no collections at all", () => {
    expect(formatUnknownCollection("grocery", "2083-07", [])).toBe(
      "There are no collections for Kartik 2083 yet. Create one with: /collect <label> <amount each>",
    );
  });

  it("asks for this month's collection before taking a payment ahead of it", () => {
    expect(formatCollectionNotCreated("grocery", "2083-07")).toBe(
      'Nothing was saved. You\'ve paid every "grocery" collection, and there\'s none for Kartik 2083 yet. Create it first: /collect grocery <amount each>',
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
  const grocery = { label: "grocery", month: "2083-06", amountPerPerson: d("1500") };

  it("tells the group how to fix a /paid typo", () => {
    expect(HELP_TEXT).toContain('Typo in /paid? Edit the message. To remove it, edit it to "cancel".');
  });

  it("prefixes the new status with Updated", () => {
    expect(formatPaymentUpdated("D", grocery, d("1200"))).toBe(
      "Updated: D: grocery (Ashwin 2083), 1200 of 1500, 300 still to pay",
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

describe("messages: swaps", () => {
  const dates = (values: string[]) => values.map((value) => new Date(value));

  it("explains /new in the help text", () => {
    expect(HELP_TEXT).toContain(
      "/new <item>: a fresh one went into use today (like /new gas). Send it on the day you start it, not the day you buy it.",
    );
  });

  it.each([
    ["missing", "Use: /new <item>"],
    ["too_many", "Use one word: /new <item>"],
    ["no_letter", "The item needs a letter: /new <item>"],
    ["label_too_long", "The item is too long (max 40 characters): /new <item>"],
  ] as const)("hints at the format for %s", (reason, hint) => {
    expect(formatSwapHint(reason)).toBe(hint);
  });

  it("says the first record was saved", () => {
    expect(formatSwapFirst("gas")).toBe(
      "gas: first record saved. Send /new gas again when the next one starts.",
    );
  });

  it("uses the singular for one day", () => {
    expect(formatSwapLasted("gas", 1, "1 Kartik", "2 Kartik")).toBe(
      "gas: new one started. The previous one lasted 1 day (1 Kartik to 2 Kartik).",
    );
  });

  it("uses the plural for several days", () => {
    expect(formatSwapLasted("gas", 38, "15 Ashwin", "22 Kartik")).toBe(
      "gas: new one started. The previous one lasted 38 days (15 Ashwin to 22 Kartik).",
    );
  });

  it("warns about a second swap on the same day", () => {
    expect(formatSwapSameDay("gas")).toBe(
      "gas: same day as the previous one. Saved, 0 days. If that was a mistake, edit your message to: cancel",
    );
  });

  it("picks the first-record reply for the only swap", () => {
    expect(formatSwapSaved("gas", dates(["2026-10-01T00:15:00Z"]))).toBe(formatSwapFirst("gas"));
  });

  it("picks the same-day reply for a gap of 0", () => {
    expect(formatSwapSaved("gas", dates(["2026-11-08T00:15:00Z", "2026-11-08T03:15:00Z"]))).toBe(
      formatSwapSameDay("gas"),
    );
  });

  it("measures only the last gap, with Kathmandu dates", () => {
    expect(
      formatSwapSaved(
        "gas",
        dates(["2026-09-01T04:15:00Z", "2026-10-01T00:15:00Z", "2026-11-07T23:15:00Z"]),
      ),
    ).toBe("gas: new one started. The previous one lasted 38 days (15 Ashwin to 22 Kartik).");
  });
});

describe("messages: edited swaps", () => {
  it("prefixes the new reply with Updated", () => {
    expect(formatSwapUpdated(formatSwapFirst("gas"))).toBe(
      "Updated: gas: first record saved. Send /new gas again when the next one starts.",
    );
  });

  it("confirms a removed swap", () => {
    expect(formatSwapRemoved("gas")).toBe("Removed /new gas from that message.");
  });

  it("says a bad /new edit kept the old values", () => {
    expect(formatEditNotApplied(formatSwapHint("too_many"))).toBe(
      "Edit not applied, old values kept.\nUse one word: /new <item>",
    );
  });
});

describe("messages: rooms", () => {
  const app = "https://roomly.app";

  it("points to the dashboard in the help text", () => {
    expect(HELP_TEXT).toContain("/dashboard");
  });

  it.each([
    [
      { kind: "created", slug: "baneshwor-flat" },
      '✅ Roomly is connected. This group is the room "baneshwor-flat".\nLog in: https://roomly.app/login?room=baneshwor-flat\nSend expenses like: 200 milk. Type /help for more.',
    ],
    [
      { kind: "claimed", slug: "baneshwor-flat" },
      '✅ This group is now the room "baneshwor-flat". Your old records are kept.\nLog in: https://roomly.app/login?room=baneshwor-flat',
    ],
    [
      { kind: "reset", slug: "baneshwor-flat" },
      '🔑 New password set for "baneshwor-flat". Everyone needs to log in again:\nhttps://roomly.app/login?room=baneshwor-flat',
    ],
    [
      { kind: "nameTaken", slug: "baneshwor-flat" },
      'Another room already uses the name "baneshwor-flat". Make a new setup link with another name: https://roomly.app/setup',
    ],
    [
      { kind: "otherRoom", slug: "thamel-flat" },
      'This group is already the room "thamel-flat". To reset its password, set up again with that name: https://roomly.app/setup',
    ],
    [
      { kind: "expired" },
      "This setup link has expired or was already used. Make a new one: https://roomly.app/setup",
    ],
  ] as const)("replies to %j", (result, reply) => {
    expect(formatLinkResult(result, app)).toBe(reply);
  });

  it("builds links from an app URL with a trailing slash", () => {
    expect(formatDashboardLink("baneshwor-flat", "https://roomly.app/")).toBe(
      'Dashboard for "baneshwor-flat": https://roomly.app/login?room=baneshwor-flat',
    );
  });

  it("asks an admin to set up a group that has no login yet", () => {
    expect(formatDashboardLink(null, app)).toBe(
      "This group has no dashboard login yet. A group admin can set one up: https://roomly.app/setup",
    );
  });

  it("tells people where to start", () => {
    expect(formatSetupHint(app)).toBe(
      "Hi! I track a room's shared expenses. Add me to your group and connect it here: https://roomly.app/setup",
    );
  });

  it("explains that only admins can connect a group", () => {
    expect(ADMINS_ONLY_TEXT).toBe(
      "Only a group admin can connect Roomly. If you post as an anonymous admin, turn that off and try again.",
    );
  });
});
