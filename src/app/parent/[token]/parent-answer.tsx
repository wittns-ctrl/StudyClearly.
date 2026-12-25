"use client";

import { useActionState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { answerParent } from "./actions";

export function ParentAnswer({ token, canRefuse }: { token: string; canRefuse: boolean }) {
  const [state, submit, isSaving] = useActionState(answerParent.bind(null, token), {});
  return (
    <div className="flex flex-col gap-3">
      <form action={submit} className="flex flex-col gap-4">
        <input type="hidden" name="answer" value="yes" />
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
          <input
            type="checkbox"
            name="isParent"
            className="mt-1 size-4 shrink-0 accent-brand-text outline-none"
          />
          I am 18 or over, and I am the parent or guardian of this learner.
        </label>
        <FormError>{state.error}</FormError>
        <SubmitButton>Yes, I agree</SubmitButton>
      </form>
      {canRefuse && (
        <form action={submit} className="grid">
          <input type="hidden" name="answer" value="no" />
          <Button type="submit" variant="outline" size="lg" disabled={isSaving}>
            No, I do not agree
          </Button>
        </form>
      )}
    </div>
  );
}

export function TakeBack({ token }: { token: string }) {
  const [state, submit] = useActionState(answerParent.bind(null, token), {});
  return (
    <>
      <FormError>{state.error}</FormError>
      <ConfirmDialog
        trigger={
          <Button variant="outline" size="lg">
            Take back my yes
          </Button>
        }
        title="Take back your yes?"
        description="The learner can no longer use the account. This can take up to an hour. What they saved stays until they delete the account, and you can say yes again with the same link."
      >
        <form action={submit} className="grid">
          <input type="hidden" name="answer" value="no" />
          <SubmitButton variant="destructive">Take it back</SubmitButton>
        </form>
      </ConfirmDialog>
    </>
  );
}
