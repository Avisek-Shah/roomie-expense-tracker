import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { roomForSession } from "../rooms";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  sessionKey,
  signSession,
  verifySession,
  type Session,
} from "./token";

export async function readSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token, sessionKey(process.env), Date.now());
}

// The proxy checks only the signature; a password reset is seen here
export async function currentRoom() {
  const session = await readSession();
  return session && roomForSession(session.groupId, session.version);
}

// Also checked at the data, in case the proxy matcher misses a path
export async function requireRoom() {
  const room = await currentRoom();
  if (!room) redirect("/login");
  return room;
}

export async function startSession(session: Session): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, signSession(session, Date.now(), sessionKey(process.env)), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}
