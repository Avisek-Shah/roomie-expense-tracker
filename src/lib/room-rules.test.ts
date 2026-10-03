import { describe, expect, it } from "vitest";

import { hashSetupCode, newSetupCode, parseNewPassword, parseRoomName, setupLinks } from "./room-rules";

describe("parseRoomName", () => {
  it.each([
    ["baneshwor-flat", "baneshwor-flat"],
    ["  Baneshwor Flat ", "baneshwor-flat"],
    ["Room   42", "room-42"],
    ["abc", "abc"],
    ["a".repeat(32), "a".repeat(32)],
  ])("reads %j as %j", (input, name) => {
    expect(parseRoomName(input)).toBe(name);
  });

  it.each([["ab"], ["a".repeat(33)], ["-flat"], ["flat-"], ["flat_1"], ["फ्ल्याट"], ["flat.1"], [""], [null], [42]])(
    "refuses %j",
    (input) => {
      expect(parseRoomName(input)).toBeNull();
    },
  );
});

describe("parseNewPassword", () => {
  it("accepts 8 or more characters typed the same twice", () => {
    expect(parseNewPassword("12345678", "12345678")).toEqual({ ok: true, password: "12345678" });
  });

  it.each([
    ["1234567", "1234567", "short"],
    ["12345678", "12345679", "mismatch"],
    ["x".repeat(201), "x".repeat(201), "long"],
    [null, null, "short"],
  ])("refuses %j / %j as %s", (password, confirm, reason) => {
    expect(parseNewPassword(password, confirm)).toEqual({ ok: false, reason });
  });
});

describe("newSetupCode", () => {
  it("fits Telegram's start parameter: 1-64 of A-Z, a-z, 0-9, _ and -", () => {
    expect(newSetupCode()).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it("is different every time", () => {
    expect(newSetupCode()).not.toBe(newSetupCode());
  });
});

describe("setupLinks", () => {
  it("adds the bot to a group with the code, or gives the command to send", () => {
    expect(setupLinks("RoomlyBot", "abc_123-XYZ")).toEqual({
      addToGroup: "https://t.me/RoomlyBot?startgroup=abc_123-XYZ",
      command: "/start@RoomlyBot abc_123-XYZ",
    });
  });

  it("accepts the username with its @", () => {
    expect(setupLinks("@RoomlyBot", "abc").command).toBe("/start@RoomlyBot abc");
  });
});

describe("hashSetupCode", () => {
  it("is the SHA-256 hex of the code", () => {
    expect(hashSetupCode("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
