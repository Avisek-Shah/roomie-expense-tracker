import { NextResponse, type NextRequest } from "next/server";
import { authConfig, SESSION_COOKIE, verifySession } from "@/lib/auth/token";

export function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (verifySession(token, authConfig(process.env).key, Date.now())) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  // Login, the Telegram webhook and files with an extension stay public
  matcher: ["/((?!login|api/telegram_webhook|_next/static|_next/image|.*\\..*).*)"],
};
