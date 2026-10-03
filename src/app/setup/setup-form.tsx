"use client";

import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { startSetup, type SetupState } from "./actions";

const initialState: SetupState = { kind: "form", error: null, room: "" };

export function SetupForm() {
  const [state, formAction, pending] = useActionState(startSetup, initialState);
  if (state.kind === "ready") return <AddBotSteps {...state} />;

  const invalid = state.error ? true : undefined;
  return (
    <form action={formAction}>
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
          <FieldDescription>Everyone types this to log in. Letters, numbers and dashes.</FieldDescription>
        </Field>
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-invalid={invalid}
            className="h-11 text-base md:text-base"
          />
        </Field>
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="confirm">Password again</FieldLabel>
          <Input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-invalid={invalid}
            className="h-11 text-base md:text-base"
          />
          {state.error && <FieldError>{state.error}</FieldError>}
        </Field>
        <Button type="submit" size="lg" className="h-12 w-full" disabled={pending} aria-busy={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {pending ? "Preparing…" : "Continue"}
        </Button>
      </FieldGroup>
    </form>
  );
}

function AddBotSteps({ room, taken, addToGroup, command }: Extract<SetupState, { kind: "ready" }>) {
  return (
    <div className="grid gap-5">
      {taken && (
        <Alert>
          <AlertDescription>
            A room named <strong>{room}</strong> already exists. This only works in that room&apos;s own group,
            and it will reset its password.
          </AlertDescription>
        </Alert>
      )}
      <ol className="grid list-decimal gap-2 pl-5 text-sm">
        <li>Tap the button and pick your room&apos;s Telegram group.</li>
        <li>Roomly replies in the group with your login link.</li>
      </ol>
      <Button size="lg" className="h-12 w-full" nativeButton={false} render={<a href={addToGroup} />}>
        Add Roomly to your group
      </Button>
      <div className="grid gap-2 text-sm">
        <p className="text-muted-foreground">Bot already in the group? Send this message there:</p>
        <code className="rounded-md bg-muted p-3 font-mono text-xs break-all select-all">{command}</code>
      </div>
      <p className="text-sm text-muted-foreground">
        Only a group admin can do this. The link works for 15 minutes.
      </p>
    </div>
  );
}
