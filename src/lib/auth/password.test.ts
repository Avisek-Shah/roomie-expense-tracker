import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./password";

// Made with node:crypto scryptSync("correct horse", 16 bytes of 0x01, 64)
const STORED =
  "scrypt$AQEBAQEBAQEBAQEBAQEBAQ$QSBFMPDDQiHy_dun6VfbFjB-q8Y3MEcV4Q5YMXRXnUj3GwvIhDCeMVRhjKlkRQZlIiVnWmhsIlYllPA4jgtuRA";

describe("verifyPassword", () => {
  it("accepts the right password for a stored hash", async () => {
    expect(await verifyPassword("correct horse", STORED)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    expect(await verifyPassword("correct horsE", STORED)).toBe(false);
  });

  it.each([[""], ["scrypt$AQEB"], ["bcrypt$AQEB$QSBF"], ["scrypt$$"], [null]])(
    "rejects a missing or broken stored value: %j",
    async (stored) => {
      expect(await verifyPassword("correct horse", stored)).toBe(false);
    },
  );
});

describe("hashPassword", () => {
  it("makes a hash that verifies", async () => {
    const stored = await hashPassword("a new passphrase");
    expect(await verifyPassword("a new passphrase", stored)).toBe(true);
    expect(await verifyPassword("another passphrase", stored)).toBe(false);
  });

  it("salts every hash, so equal passwords look different", async () => {
    expect(await hashPassword("same password")).not.toBe(await hashPassword("same password"));
  });

  it("never stores the password itself", async () => {
    expect(await hashPassword("plain secret")).not.toContain("plain secret");
  });
});
