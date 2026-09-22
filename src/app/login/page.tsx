import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RoomlyLogo } from "@/components/roomly/roomly-logo";
import { loginError } from "@/lib/mock-data";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="justify-items-center text-center">
          <RoomlyLogo size={64} />
          <CardTitle>Roomly</CardTitle>
          <CardDescription>Enter the room password to continue.</CardDescription>
        </CardHeader>
        <CardContent>
          <form>
            <FieldGroup>
              <Field data-invalid={loginError ? true : undefined}>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={loginError ? true : undefined}
                  className="h-11 text-base md:text-base"
                />
                {loginError && <FieldError>{loginError}</FieldError>}
              </Field>
              {/* Design only: no auth yet, so the form never submits */}
              <Button type="button" size="lg" className="h-12 w-full">
                Log in
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
