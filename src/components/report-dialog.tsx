"use client";

import { useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { useChange } from "@/components/use-change";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { clearAfterSubmit } from "@/lib/clear-form";
import { MAX_REPORT_DETAILS, REPORT_REASONS, type ReportReason } from "@/lib/group";

export function ReportDialog({
  onSend,
  hidesItem,
  name,
  helpline,
  onClose,
}: {
  onSend: (reason: ReportReason, details: string) => Promise<{ error?: string }>;
  /** The learner does not see the item any more. */
  hidesItem: boolean;
  /** The person, or the title of the item. */
  name: string;
  /** Empty until the team has checked a number. */
  helpline: string;
  onClose: (isSent: boolean) => void;
}) {
  const id = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [isSent, setIsSent] = useState(false);
  const { error, isBusy, run } = useChange();
  const help = (
    <p className="rounded-2xl bg-brand-soft p-4 text-sm">
      Are you afraid or in danger? Talk to an adult you trust now
      {helpline && (
        <>
          , or call <span className="font-medium">{helpline}</span>
        </>
      )}
      .
    </p>
  );
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose(isSent)}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {isSent ? (
          <>
            <DialogHeader>
              <DialogTitle>Thank you for telling us</DialogTitle>
              <DialogDescription role="status">
                A person from the Sage team will look at it. We do not tell anyone else who reported
                it.
                {hidesItem && " You do not see it any more."}
              </DialogDescription>
            </DialogHeader>
            {help}
            <DialogClose render={<Button size="lg" />}>Done</DialogClose>
          </>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!reason) return;
              run(
                () => onSend(reason, details),
                () => setIsSent(true),
              );
              clearAfterSubmit(event);
              setReason(null);
            }}
          >
            <DialogHeader>
              <DialogTitle className="wrap-anywhere">Report: {name}</DialogTitle>
              <DialogDescription>
                A person from the Sage team reads it. Nobody else learns who sent it.
              </DialogDescription>
            </DialogHeader>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">What is wrong?</legend>
              {REPORT_REASONS.map((option) => (
                <label
                  key={option.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                >
                  <input
                    type="radio"
                    name={`${id}-reason`}
                    checked={reason === option.id}
                    onChange={() => setReason(option.id)}
                    className="size-4 shrink-0 accent-brand-text outline-none"
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-details`}>Do you want to say more? (optional)</Label>
              <Textarea
                id={`${id}-details`}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={MAX_REPORT_DETAILS}
              />
            </div>
            {help}
            <FormError>{error}</FormError>
            <div className="flex flex-col gap-2">
              <Button type="submit" size="lg" disabled={!reason || isBusy}>
                {isBusy ? "Sending…" : "Send the report"}
              </Button>
              <DialogClose render={<Button variant="outline" size="lg" />}>Cancel</DialogClose>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
