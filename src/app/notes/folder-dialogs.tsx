"use client";

import { EllipsisVerticalIcon, FolderPlusIcon } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CategoryId } from "@/lib/categories";
import { clearAfterSubmit } from "@/lib/clear-form";
import { checkFolderName, MAX_FOLDER_NAME } from "@/lib/note";
import type { NoteFolder } from "@/lib/notes";
import { addFolderAction, deleteFolderAction, renameFolderAction } from "./actions";

const LOST = { error: "The connection was lost. Check it and try again." };

export function AddFolderButton({
  category,
  onAdded,
  disabled,
}: {
  category: CategoryId;
  onAdded?: (folder: NoteFolder) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <FolderPlusIcon aria-hidden />
        New folder
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>For example, a chapter or a school term.</DialogDescription>
          </DialogHeader>
          <NameForm
            label="Make the folder"
            onSave={async (name) => {
              const result = await addFolderAction(category, name).catch(() => LOST);
              if ("error" in result) return result.error;
              onAdded?.({ id: result.folderId, name, category, notes: 0 });
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Rename and Delete, on a folder's page. */
export function FolderActions({ folder: { id, name } }: { folder: NoteFolder }) {
  const [open, setOpen] = useState<"menu" | "rename" | "delete" | null>(null);
  const [error, setError] = useState<string>();
  const [isDeleting, startDeleting] = useTransition();
  const close = (isOpen: boolean) => !isOpen && !isDeleting && setOpen(null);

  return (
    <>
      <Button
        variant="ghost"
        size="lg"
        className="px-3"
        aria-label={`Options for ${name}`}
        onClick={() => setOpen("menu")}
      >
        <EllipsisVerticalIcon aria-hidden />
      </Button>
      <Dialog open={open === "menu"} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="leading-snug wrap-anywhere">{name}</DialogTitle>
            <DialogDescription>What do you want to do with this folder?</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button variant="outline" size="lg" onClick={() => setOpen("rename")}>
              Rename
            </Button>
            <Button variant="destructive" size="lg" onClick={() => setOpen("delete")}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={open === "rename"} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
            <DialogDescription>Its notes stay where they are.</DialogDescription>
          </DialogHeader>
          <NameForm
            name={name}
            label="Save"
            onSave={async (next) => {
              const result = await renameFolderAction(id, next).catch(() => LOST);
              if (result.error) return result.error;
              setOpen(null);
            }}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={open === "delete"} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this folder?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              Only the folder “{name}” goes. Its notes stay in the subject, outside any folder.
            </DialogDescription>
          </DialogHeader>
          <FormError>{error}</FormError>
          <div className="flex flex-col gap-2">
            <Button
              variant="destructive"
              size="lg"
              disabled={isDeleting}
              onClick={() => {
                setError(undefined);
                // It opens the subject once the folder is gone.
                startDeleting(async () => {
                  const result = await deleteFolderAction(id).catch((cause: unknown) => {
                    if (cause instanceof TypeError) return LOST;
                    throw cause;
                  });
                  setError(result?.error);
                });
              }}
            >
              {isDeleting ? "Deleting…" : "Delete the folder"}
            </Button>
            <DialogClose render={<Button variant="outline" size="lg" />}>Cancel</DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NameForm({
  name = "",
  label,
  onSave,
}: {
  name?: string;
  label: string;
  /** Returns an error, if there is one. */
  onSave: (name: string) => Promise<string | undefined>;
}) {
  const id = useId();
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  async function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // In the note editor, this window is inside another form.
    event.stopPropagation();
    if (isSaving) return;
    const checked = checkFolderName(new FormData(event.currentTarget).get("name"));
    // With a name, it renames a folder.
    if (!name) clearAfterSubmit(event);
    if ("error" in checked) return setError(checked.error);
    setError(undefined);
    setIsSaving(true);
    setError(await onSave(checked.name));
    setIsSaving(false);
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <Input
          id={`${id}-name`}
          name="name"
          defaultValue={name}
          maxLength={MAX_FOLDER_NAME}
          autoComplete="off"
          className="h-11 text-base"
        />
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" disabled={isSaving}>
        {isSaving ? "Saving…" : label}
      </Button>
    </form>
  );
}
