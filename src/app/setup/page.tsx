import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { RoomlyLogo } from "@/components/roomly/roomly-logo";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up a room" };

export default function SetupPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="justify-items-center text-center">
          <RoomlyLogo size={64} />
          <CardTitle>Set up your room</CardTitle>
          <CardDescription>
            Pick a room name and password. Use the same name again to reset a forgotten password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SetupForm />
        </CardContent>
        <CardFooter className="justify-center text-sm text-muted-foreground">
          <p>
            Already set up?{" "}
            <Link href="/login" className="underline underline-offset-4 hover:text-primary">
              Log in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </main>
  );
}
