import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { RoomlyLogo } from "@/components/roomly/roomly-logo";
import { currentRoom } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/token";
import { parseRoomName } from "@/lib/room-rules";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const room = parseRoomName(params.room) ?? "";
  // A room link means "log in to this room", even when logged in elsewhere
  if (!room && (await currentRoom())) redirect(next);

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="justify-items-center text-center">
          <RoomlyLogo size={64} />
          <CardTitle>Roomly</CardTitle>
          <CardDescription>Enter your room name and password.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm next={next} room={room} />
        </CardContent>
        <CardFooter className="justify-center text-sm text-muted-foreground">
          <p>
            New room?{" "}
            <Link href="/setup" className="underline underline-offset-4 hover:text-primary">
              Set it up
            </Link>
          </p>
        </CardFooter>
      </Card>
    </main>
  );
}
