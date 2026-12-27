"use client";

import { useState } from "react";
import { logIn } from "@/app/auth/actions";
import { AuthForm } from "@/components/auth-form";
import { GoogleButton } from "@/components/google-button";

/** Google and email, with one "Keep me logged in" for both. Off at first: computers are shared. */
export function LogInForms() {
  const [keep, setKeep] = useState(false);
  const choice = keep && <input type="hidden" name="keep" value="1" />;
  return (
    <>
      <GoogleButton>{choice}</GoogleButton>
      <AuthForm action={logIn} submitLabel="Log in" password={{ label: "Password", isNew: false }}>
        {choice}
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            // In no form, because a form unticks its boxes after each try.
            form=""
            checked={keep}
            onChange={(event) => setKeep(event.target.checked)}
            className="size-5 shrink-0 accent-primary"
          />
          <span>
            Keep me logged in
            <span className="block text-muted-foreground">Not on a shared computer.</span>
          </span>
        </label>
      </AuthForm>
    </>
  );
}
