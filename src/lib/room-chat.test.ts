import { describe, expect, it } from "vitest";

import { isRoomChat } from "./room-chat";

describe("isRoomChat", () => {
  it.each([
    [-100123, "-100123", true],
    [-100123, "-100999", false],
    [-100123, undefined, false],
    [-100123, "", false],
    [undefined, "-100123", false],
  ])("chat %j with ROOM_CHAT_ID %j is %s", (chatId, roomChatId, expected) => {
    expect(isRoomChat(chatId, roomChatId)).toBe(expected);
  });
});
