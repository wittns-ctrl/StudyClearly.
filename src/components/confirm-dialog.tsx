"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** Asks before doing something that is hard to undo or costs money. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  cancelLabel = "Cancel",
  children,
}: {
  /** The button that opens the question. */
  trigger: React.ReactElement;
  title: string;
  /** What will happen, and what will not. */
  description: React.ReactNode;
  cancelLabel?: string;
  /** The button that goes ahead: a form, or a DialogClose for something done at once. */
  children: React.ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {children}
          <DialogClose render={<Button variant="outline" size="lg" />}>{cancelLabel}</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
