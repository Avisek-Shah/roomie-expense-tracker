"use server";

import { redirect } from "next/navigation";
import { startSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/token";
import { parseRoomName } from "@/lib/room-rules";
import { logInToRoom } from "@/lib/rooms";

export type LoginState = { error: string | null; room: string };

// One message for both, so a wrong guess never confirms a room exists
const WRONG = "Wrong room name or password. Try again.";
const BLOCKED = "Too many tries. Wait 15 minutes, then try again.";

export async function logIn(_state: LoginState, formData: FormData): Promise<LoginState> {
  const typedRoom = String(formData.get("room") ?? "");
  const room = parseRoomName(typedRoom);
  const password = formData.get("password");
  if (!room || typeof password !== "string") return { error: WRONG, room: typedRoom };

  const result = await logInToRoom(room, password);
  if (result.kind !== "ok") return { error: result.kind === "blocked" ? BLOCKED : WRONG, room };

  await startSession({ groupId: result.groupId, version: result.version });
  redirect(safeNextPath(formData.get("next")));
}
