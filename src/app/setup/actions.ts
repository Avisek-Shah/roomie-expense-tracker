"use server";

import { parseNewPassword, parseRoomName, setupLinks } from "@/lib/room-rules";
import { createRoomSetup, roomNameTaken } from "@/lib/rooms";

export type SetupState =
  | { kind: "form"; error: string | null; room: string }
  | { kind: "ready"; room: string; taken: boolean; addToGroup: string; command: string };

const PASSWORD_ERRORS = {
  short: "Use at least 8 characters for the password.",
  long: "Use at most 200 characters for the password.",
  mismatch: "The two passwords are different. Type them again.",
};

export async function startSetup(_state: SetupState, formData: FormData): Promise<SetupState> {
  const typedRoom = String(formData.get("room") ?? "");
  const room = parseRoomName(typedRoom);
  if (!room) {
    return { kind: "form", error: "Use 3 to 32 letters, numbers or dashes for the room name.", room: typedRoom };
  }

  const password = parseNewPassword(formData.get("password"), formData.get("confirm"));
  if (!password.ok) return { kind: "form", error: PASSWORD_ERRORS[password.reason], room };

  const botUsername = process.env.BOT_USERNAME;
  if (!botUsername) {
    console.error("BOT_USERNAME is not set");
    return { kind: "form", error: "Setup is not available right now. Try again later.", room };
  }

  const [code, taken] = await Promise.all([createRoomSetup(room, password.password), roomNameTaken(room)]);
  return { kind: "ready", room, taken, ...setupLinks(botUsername, code) };
}
