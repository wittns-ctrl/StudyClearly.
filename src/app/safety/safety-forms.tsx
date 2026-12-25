"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import type { Outcome } from "@/lib/safety";
import { settleReportAction } from "./actions";

export function SettleReport({
  id,
  name,
  hasItem,
  hasPerson,
}: {
  id: string;
  name: string;
  hasItem: boolean;
  hasPerson: boolean;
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
            title="Remove this from the group?"
            description="Nobody in the group can see it any more. Copies that learners saved for themselves stay."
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
                Remove the person
              </Button>
            }
            title={`Take ${name} out of the group?`}
            description="Everything they shared there goes, too, and they cannot join this group again. They keep their account."
          >
            <DialogClose
              render={<Button variant="destructive" size="lg" />}
              onClick={() => settle("person_removed")}
            >
              Take them out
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
