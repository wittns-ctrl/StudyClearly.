"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { useChange } from "@/components/use-change";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import type { Outcome, TeacherRequest } from "@/lib/safety";
import { settleReportAction, settleTeacherAction } from "./actions";

export function SettleReport({
  id,
  name,
  hasItem,
  hasPerson,
  isTeacher,
}: {
  id: string;
  name: string;
  hasItem: boolean;
  hasPerson: boolean;
  isTeacher: boolean;
}) {
  const [error, setError] = useState<string>();
  const [isSaving, startSaving] = useTransition();
  const settle = (outcome: Outcome) =>
    startSaving(async () => {
      const result = await settleReportAction(id, outcome).catch(() => ({
        error: "The connection was lost. Check it and try again.",
      }));
      setError(result.error);
    });
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        {hasItem && (
          <ConfirmDialog
            trigger={
              <Button variant="destructive" size="lg" className="text-sm" disabled={isSaving}>
                Remove it
              </Button>
            }
            title={isTeacher ? "Remove this from the class?" : "Remove this from the group?"}
            description="Nobody there can see it any more. Copies that learners have already stay."
          >
            <DialogClose
              render={<Button variant="destructive" size="lg" />}
              onClick={() => settle("item_removed")}
            >
              Remove it
            </DialogClose>
          </ConfirmDialog>
        )}
        {hasPerson && (
          <ConfirmDialog
            trigger={
              <Button variant="destructive" size="lg" className="text-sm" disabled={isSaving}>
                {isTeacher ? "Stop the teacher" : "Remove the person"}
              </Button>
            }
            title={isTeacher ? `Stop ${name} from teaching?` : `Take ${name} out of the group?`}
            description={
              isTeacher
                ? "This closes all their classes for good. They keep their account."
                : "Everything they shared there goes, too, and they cannot join this group again. They keep their account."
            }
          >
            <DialogClose
              render={<Button variant="destructive" size="lg" />}
              onClick={() => settle("person_removed")}
            >
              {isTeacher ? "Close their classes" : "Take them out"}
            </DialogClose>
          </ConfirmDialog>
        )}
        <Button
          variant="outline"
          size="lg"
          className="text-sm"
          disabled={isSaving}
          onClick={() => settle("fine")}
        >
          {isSaving ? "Please wait…" : hasItem ? "Nothing is wrong" : "Mark as finished"}
        </Button>
      </div>
    </div>
  );
}

export function SettleTeacher({
  id,
  name,
  status,
}: Pick<TeacherRequest, "id" | "name" | "status">) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        {status !== "approved" && (
          <ConfirmDialog
            trigger={
              <Button size="lg" className="text-sm" disabled={isBusy}>
                {isBusy ? "Please wait…" : "Yes, they may teach"}
              </Button>
            }
            title={`Let ${name} teach?`}
            description="Did you check who this is? They can start classes and see the names and quiz results of learners who join."
          >
            <DialogClose
              render={<Button size="lg" />}
              onClick={() => run(() => settleTeacherAction(id, true))}
            >
              Yes, I checked
            </DialogClose>
          </ConfirmDialog>
        )}
        {status !== "refused" && (
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="lg" className="text-sm" disabled={isBusy}>
                {status === "approved" ? "Stop" : "No"}
              </Button>
            }
            title={status === "approved" ? `Stop ${name} from teaching?` : `Say no to ${name}?`}
            description={
              status === "approved"
                ? "This closes all their classes for good. Learners keep their own results."
                : "They cannot start classes. You can change this later."
            }
          >
            <DialogClose
              render={<Button variant="destructive" size="lg" />}
              onClick={() => run(() => settleTeacherAction(id, false))}
            >
              {status === "approved" ? "Close their classes" : "Say no"}
            </DialogClose>
          </ConfirmDialog>
        )}
      </div>
    </div>
  );
}
