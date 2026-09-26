import { describe, expect, it } from "vitest";

import { testDatabaseUrl } from "./test-database";

const dev = "postgresql://me:pw@localhost:5432/roomly_exp_tracker?schema=public";
const test = "postgresql://me:pw@localhost:5432/roomly_exp_tracker_test?schema=public";

describe("testDatabaseUrl", () => {
  it("accepts a separate _test database", () => {
    expect(testDatabaseUrl({ DATABASE_URL: dev, TEST_DATABASE_URL: test })).toBe(test);
  });

  it("needs TEST_DATABASE_URL", () => {
    expect(() => testDatabaseUrl({ DATABASE_URL: dev })).toThrow("Set TEST_DATABASE_URL");
  });

  it("refuses a database not named _test", () => {
    expect(() => testDatabaseUrl({ DATABASE_URL: dev, TEST_DATABASE_URL: dev })).toThrow('not "roomly_exp_tracker"');
  });

  it("refuses the app's own database even when it ends in _test", () => {
    expect(() => testDatabaseUrl({ DATABASE_URL: test, TEST_DATABASE_URL: test })).toThrow("separate database");
  });
});
