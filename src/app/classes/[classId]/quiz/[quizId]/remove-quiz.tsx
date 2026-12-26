"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { useChange } from "@/components/use-change";
import { removeQuizAction } from "../../../actions";

export function RemoveQuiz({ classId, quizId }: { classId: string; quizId: string }) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <ConfirmDialog
        trigger={
          <Button variant="outline" size="lg" className="self-start text-sm" disabled={isBusy}>
            {isBusy ? "Removing…" : "Remove from the class"}
          </Button>
        }
        title="Remove this quiz from the class?"
        description="You lose the results of this quiz. Learners keep the quizzes they took, and your own quiz stays."
      >
        <DialogClose
          render={<Button variant="destructive" size="lg" />}
          onClick={() => run(() => removeQuizAction(classId, quizId))}
        >
          Remove it
        </DialogClose>
      </ConfirmDialog>
    </div>
  );
}
