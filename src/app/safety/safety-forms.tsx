"use client";

import { useActionState, useId } from "react";
import { FormError, Notice } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { askAgeAgain, closeReportAction } from "./actions";

export function CloseReport({ id, isClosed }: { id: string; isClosed: boolean }) {
  const [state, submit] = useActionState(closeReportAction.bind(null, id, !isClosed), {});
  return (
    <form action={submit} className="flex flex-col items-start gap-2">
      <FormError>{state.error}</FormError>
      <SubmitButton variant="outline">{isClosed ? "Open again" : "Mark as finished"}</SubmitButton>
    </form>
  );
}

export function AskAgeAgain() {
  const id = useId();
  const [state, submit] = useActionState(askAgeAgain, {});
  return (
    <form action={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Email address of the account</Label>
        <Input id={id} name="email" type="email" autoComplete="off" required />
      </div>
      <FormError>{state.error}</FormError>
      {state.done && <Notice>{state.done}</Notice>}
      <SubmitButton variant="outline">Ask their age again</SubmitButton>
    </form>
  );
}
