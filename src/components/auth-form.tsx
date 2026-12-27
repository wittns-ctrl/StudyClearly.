"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import type { AuthState } from "@/app/auth/actions";
import { FormError, Notice } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearAfterSubmit } from "@/lib/clear-form";

type Props = {
  action: (state: AuthState, formData: FormData) => Promise<AuthState>;
  submitLabel: string;
  showEmail?: boolean;
  /** Leave out for forms without a password. */
  password?: { label: string; isNew: boolean };
  /** Shown after the address once an email has been sent. */
  sentMessage?: string;
  /** Goes above the button. */
  children?: React.ReactNode;
};

export function AuthForm({
  action,
  submitLabel,
  showEmail = true,
  password,
  sentMessage,
  children,
}: Props) {
  const [state, formAction] = useActionState(action, {});
  // Next keeps visited pages mounted but hidden, so fixed ids would clash between forms.
  const id = useId();

  return (
    <form action={formAction} onSubmit={clearAfterSubmit} className="flex flex-col gap-5 sm:gap-6">
      {state.sent && (
        <Notice>
          <strong>Check your email.</strong> {sentMessage}{" "}
          <span className="break-all">({state.email})</span>
        </Notice>
      )}
      {state.hasAccount && (
        <Notice>
          <strong>You already have an account.</strong> Each inbox can have one. Dots in a Gmail
          address, or a + and anything after it, do not make a new one.{" "}
          <Link href="/login" className="font-medium underline underline-offset-4">
            Log in
          </Link>{" "}
          with the address you used first, or{" "}
          <Link href="/forgot-password" className="font-medium underline underline-offset-4">
            choose a new password
          </Link>
          .
        </Notice>
      )}
      {showEmail && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-email`}>Email</Label>
          <Input
            id={`${id}-email`}
            name="email"
            type="email"
            // Learners share computers, so the browser must not show who used Sage before.
            autoComplete="off"
            required
            className="h-12"
          />
        </div>
      )}
      {password && <PasswordField {...password} />}
      {children}
      <FormError>{state.error}</FormError>
      <SubmitButton className="h-12">{submitLabel}</SubmitButton>
    </form>
  );
}
