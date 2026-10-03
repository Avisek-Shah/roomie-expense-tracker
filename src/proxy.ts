import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionKey, verifySession } from "@/lib/auth/token";

export function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (verifySession(token, sessionKey(process.env), Date.now())) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  // Login, setup, the Telegram webhook and files with an extension stay public
  matcher: ["/((?!login|setup|api/telegram_webhook|_next/static|_next/image|.*\\..*).*)"],
};
