"use client";

import { useActionState } from "react";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount } from "@/app/settings/actions";
import { clearAfterSubmit } from "@/lib/clear-form";

/** The button, after asking to type DELETE. */
export function DeleteAccount() {
  const [state, formAction] = useActionState(deleteAccount, {});

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="destructive" size="lg" />}>
        Delete my account
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            Your account and everything saved in it will be gone for good.
          </DialogDescription>
        </DialogHeader>
        <form action={formAction} onSubmit={clearAfterSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirmation">Type DELETE to confirm</Label>
            <Input id="confirmation" name="confirmation" autoComplete="off" required />
          </div>
          <FormError>{state.error}</FormError>
          <div className="flex flex-col gap-2">
            <SubmitButton variant="destructive">Delete for good</SubmitButton>
            <DialogClose render={<Button variant="outline" size="lg" />}>Cancel</DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
