"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PLANS } from "@/lib/plans";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function GuestLimitDialog({
  title,
  onClose,
}: {
  /** Why the guest cannot continue. The dialog is closed when this is null. */
  title: string | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={title !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Create a free account to keep asking, with {PLANS.free.questionsPerDay} questions a day.
            Need more? Plus gives {PLANS.plus.questionsPerDay} a day for ${PLANS.plus.priceUsd} a
            month, and Pro is unlimited for ${PLANS.pro.priceUsd}.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Link href="/signup" onClick={onClose} className={buttonVariants({ size: "lg" })}>
            Create a free account
          </Link>
          <Link
            href="/login"
            onClick={onClose}
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Log in
          </Link>
          <Link
            href="/plans"
            onClick={onClose}
            className={buttonVariants({ variant: "link", size: "lg" })}
          >
            See plans
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
