"use client";

import { NotebookPenIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormError } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** "Save to notes" under an answer. Once saved, it opens the note. */
export function SaveNoteButton({
  noteId,
  onSave,
}: {
  /** The note that holds this answer already. */
  noteId: string | undefined;
  onSave: () => Promise<{ noteId: string } | { error: string }>;
}) {
  const [isSaving, startSaving] = useTransition();
  const [error, setError] = useState<string>();
  const link = useRef<HTMLAnchorElement>(null);
  const wasPressed = useRef(false);

  // The link takes the place of the button, so it also takes over the keyboard.
  useEffect(() => {
    if (noteId && wasPressed.current) link.current?.focus({ preventScroll: true });
    wasPressed.current = false;
  }, [noteId]);

  function save() {
    wasPressed.current = true;
    setError(undefined);
    startSaving(async () => {
      const result = await onSave().catch(() => ({
        error: "Could not save the note. Check your connection and try again.",
      }));
      if ("error" in result) setError(result.error);
    });
  }

  return (
    <>
      {noteId ? (
        <Link
          ref={link}
          href={`/notes/${noteId}`}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "text-sm")}
        >
          <NotebookPenIcon aria-hidden />
          Saved. Open the note
        </Link>
      ) : (
        <Button
          variant="outline"
          size="lg"
          className="text-sm"
          aria-disabled={isSaving}
          onClick={() => !isSaving && save()}
        >
          <NotebookPenIcon aria-hidden />
          {isSaving ? "Saving…" : "Save to notes"}
        </Button>
      )}
      {error && (
        <div className="w-full">
          <FormError>{error}</FormError>
        </div>
      )}
    </>
  );
}
