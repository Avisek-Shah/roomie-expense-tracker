import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  authConfig,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  signSession,
  verifySession,
  type AuthConfig,
} from "./token";

export async function hasSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token, authConfig(process.env).key, Date.now());
}

// Also checked at the data, in case the proxy matcher misses a path
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) redirect("/login");
}

export async function startSession(config: AuthConfig): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, signSession(Date.now(), config.key), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}
