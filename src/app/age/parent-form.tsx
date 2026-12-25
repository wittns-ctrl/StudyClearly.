"use client";

import { useActionState, useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { askParentAction, checkAnswer } from "./actions";

export function ParentForm() {
  const id = useId();
  const [state, submit] = useActionState(askParentAction, {});
  return (
    <form action={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Their email address</Label>
        <Input
          id={id}
          name="email"
          type="email"
          autoComplete="off"
          required
          maxLength={254}
          aria-describedby={`${id}-help`}
        />
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          We use it only for this question, and delete it when they answer.
        </p>
      </div>
      <FormError>{state.error}</FormError>
      <SubmitButton>Send the email</SubmitButton>
    </form>
  );
}

export function WaitingForParent({ sentTo }: { sentTo: string }) {
  const [state, submit] = useActionState(checkAnswer, {});
  const [isAgain, setIsAgain] = useState(false);
  return (
    <>
      <h1 className="text-xl font-semibold">Waiting for your parent or guardian</h1>
      <p>
        We wrote to <span className="font-medium wrap-anywhere">{sentTo}</span>. Ask them to open
        the email and answer. The link works for 7 days.
      </p>
      <form action={submit} className="flex flex-col gap-4">
        <FormError>{state.error}</FormError>
        <SubmitButton>They answered</SubmitButton>
      </form>
      {isAgain ? (
        <ParentForm key={sentTo} />
      ) : (
        <Button variant="outline" size="lg" onClick={() => setIsAgain(true)}>
          Send another email
        </Button>
      )}
    </>
  );
}
