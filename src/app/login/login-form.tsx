"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { logIn, type LoginState } from "./actions";

export function LoginForm({ next, room }: { next: string; room: string }) {
  const [state, formAction, pending] = useActionState(logIn, { error: null, room } satisfies LoginState);
  const invalid = state.error ? true : undefined;

  return (
    <form action={formAction}>
      <input type="hidden" name="next" value={next} />
      <FieldGroup>
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="room">Room name</FieldLabel>
          <Input
            id="room"
            name="room"
            defaultValue={state.room}
            placeholder="baneshwor-flat"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-invalid={invalid}
            className="h-11 text-base md:text-base"
          />
        </Field>
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus={Boolean(room)}
            aria-invalid={invalid}
            className="h-11 text-base md:text-base"
          />
          {state.error && <FieldError>{state.error}</FieldError>}
        </Field>
        <Button type="submit" size="lg" className="h-12 w-full" disabled={pending} aria-busy={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </FieldGroup>
    </form>
  );
}
