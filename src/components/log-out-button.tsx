"use client";

import { LogOutIcon } from "lucide-react";
import { logOut } from "@/app/auth/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";

/** Logs out, after asking to confirm. */
export function LogOutButton({ iconOnly }: { iconOnly?: boolean }) {
  return (
    <ConfirmDialog
      trigger={
        iconOnly ? (
          <Button variant="ghost" size="icon-lg" aria-label="Log out" title="Log out">
            <LogOutIcon aria-hidden />
          </Button>
        ) : (
          <Button variant="outline" size="lg">
            Log out
          </Button>
        )
      }
      title="Log out of Sage?"
      description="Your chats stay saved. You will need to log in again to see them."
      cancelLabel="Stay logged in"
    >
      <form action={logOut} className="grid">
        <SubmitButton>Log out</SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
