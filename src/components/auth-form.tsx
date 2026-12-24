"use client";

import { useActionState, useId } from "react";
import type { AuthState } from "@/app/auth/actions";
import { FormError, Notice } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = {
  action: (state: AuthState, formData: FormData) => Promise<AuthState>;
  submitLabel: string;
  showEmail?: boolean;
  /** Leave out for forms without a password. */
  password?: { label: string; isNew: boolean };
  /** Shown after the address once an email has been sent. */
  sentMessage?: string;
};

export function AuthForm({ action, submitLabel, showEmail = true, password, sentMessage }: Props) {
  const [state, formAction] = useActionState(action, {});
  // Next keeps visited pages mounted but hidden, so fixed ids would clash between forms.
  const id = useId();

  return (
    <form action={formAction} className="flex flex-col gap-5 sm:gap-6">
      {state.sent && (
        <Notice>
          <strong>Check your email.</strong> {sentMessage}{" "}
          <span className="break-all">({state.email})</span>
        </Notice>
      )}
      {showEmail && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-email`}>Email</Label>
          <Input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            required
            className="h-12"
            defaultValue={state.email}
          />
        </div>
      )}
      {password && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-password`}>{password.label}</Label>
          <Input
            id={`${id}-password`}
            name="password"
            type="password"
            autoComplete={password.isNew ? "new-password" : "current-password"}
            minLength={password.isNew ? 8 : undefined}
            aria-describedby={password.isNew ? `${id}-hint` : undefined}
            required
            className="h-12"
          />
          {password.isNew && (
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">
              At least 8 characters.
            </p>
          )}
        </div>
      )}
      <FormError>{state.error}</FormError>
      <SubmitButton className="h-12">{submitLabel}</SubmitButton>
    </form>
  );
}
