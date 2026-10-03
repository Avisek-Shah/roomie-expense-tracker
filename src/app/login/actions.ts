"use server";

import { redirect } from "next/navigation";
import { startSession } from "@/lib/auth/session";
import { authConfig, passwordMatches, safeNextPath } from "@/lib/auth/token";

export type LoginState = { error: string | null };

export async function logIn(_state: LoginState, formData: FormData): Promise<LoginState> {
  const config = authConfig(process.env);
  const password = formData.get("password");
  if (typeof password !== "string" || !passwordMatches(password, config.password)) {
    return { error: "Wrong password. Try again." };
  }
  await startSession(config);
  redirect(safeNextPath(formData.get("next")));
}
