"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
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
            Create a free account to keep asking, with 15 questions a day. Want unlimited questions?
            A Pro plan is coming soon.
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
