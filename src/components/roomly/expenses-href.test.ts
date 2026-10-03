import { describe, expect, it } from "vitest";

import { expensesHref } from "./expenses-href";

describe("expensesHref", () => {
  it("keeps the member and preview while stepping months", () => {
    expect(expensesHref({ month: "2083-05", member: "u1", preview: "low" })).toBe("?month=2083-05&member=u1&preview=low");
  });

  it("drops an empty member and an array preview", () => {
    expect(expensesHref({ month: "2083-06", member: null, preview: ["low", "empty"] })).toBe("?month=2083-06");
  });
});
