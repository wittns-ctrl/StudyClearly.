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
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You have used your 3 guest questions</DialogTitle>
          <DialogDescription>
            Create a free account to keep asking, with 15 questions a day. Want unlimited questions?
            A Pro plan is coming soon.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Link href="/signup" onClick={close} className={buttonVariants({ size: "lg" })}>
            Create a free account
          </Link>
          <Link
            href="/login"
            onClick={close}
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Log in
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
