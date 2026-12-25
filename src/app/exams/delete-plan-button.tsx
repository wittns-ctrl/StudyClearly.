"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { deletePlanAction } from "./actions";

export function DeletePlanButton({ planId, name }: { planId: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await deletePlanAction(planId);
        if (result.error) setError(result.error);
        else router.replace("/exams");
      } catch {
        setError("Could not delete the plan. Check your connection and try again.");
      }
    });
  }

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" size="lg">
          Delete the plan
        </Button>
      }
      title="Delete this plan?"
      description={
        <span className="wrap-anywhere">
          “{name}” and its daily tasks will be gone for good. Your quizzes, flashcards and progress
          stay.
        </span>
      }
    >
      <FormError>{error}</FormError>
      <Button variant="destructive" size="lg" disabled={pending} onClick={remove}>
        {pending ? "Please wait…" : "Delete for good"}
      </Button>
    </ConfirmDialog>
  );
}
