import { describe, expect, it } from "vitest";

import {
  describeProblem,
  formatEditReject,
  formatRemoved,
  formatReject,
  formatUpdated,
  HELP_TEXT,
} from "./messages";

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
