"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import { useId, useState } from "react";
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
import { MAX_TITLE_LENGTH } from "@/lib/chat-limits";
import { deleteChatAction, renameChatAction } from "./actions";

type Open = "menu" | "rename" | "delete" | null;

/** Shows a change at once. Returns a function that undoes it, given the error to show. */
type Optimistic<T extends unknown[]> = (...args: T) => (error: string) => void;

/** Rename and Delete for one chat in the list. */
export function ChatActions({
  chatId,
  title,
  onRename,
  onDelete,
}: {
  chatId: string;
  title: string;
  onRename: Optimistic<[title: string]>;
  onDelete: Optimistic<[]>;
}) {
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  return (
    <>
      <Button
        variant="ghost"
        size="lg"
        className="px-3"
        aria-label={`Options for ${title}`}
        onClick={() => setOpen("menu")}
      >
        <EllipsisVerticalIcon aria-hidden />
      </Button>

      <Dialog open={open === "menu"} onOpenChange={(isOpen) => !isOpen && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="leading-snug wrap-anywhere">{title}</DialogTitle>
            <DialogDescription>What do you want to do with this chat?</DialogDescription>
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

      <Dialog open={open === "rename"} onOpenChange={(isOpen) => !isOpen && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename chat</DialogTitle>
            <DialogDescription>Choose a name that helps you find it later.</DialogDescription>
          </DialogHeader>
          {/* Mounted only while open, so it always starts from the current name. */}
          <RenameForm chatId={chatId} title={title} onRename={onRename} onDone={close} />
        </DialogContent>
      </Dialog>

      <Dialog open={open === "delete"} onOpenChange={(isOpen) => !isOpen && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this chat?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              “{title}” and all its answers will be gone for good. Quizzes and flashcards you made
              from it stay. This does not give back questions used today.
            </DialogDescription>
          </DialogHeader>
          <DeleteForm chatId={chatId} onDelete={onDelete} onDone={close} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function RenameForm({
  chatId,
  title,
  onRename,
  onDone,
}: {
  chatId: string;
  title: string;
  onRename: Optimistic<[title: string]>;
  onDone: () => void;
}) {
  const id = useId();
  const [error, setError] = useState<string>();

  // Not a form action: React would hold the new name back until the server replies.
  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const next = String(formData.get("title") ?? "")
      .replace(/\s+/g, " ")
      .trim();
    if (!next) return setError("Type a name first.");
    if (next === title) return onDone();
    // The new name shows at once; the server confirms it afterwards.
    const undo = onRename(next);
    onDone();
    void renameChatAction(chatId, next)
      .then((result) => result.error && undo(result.error))
      .catch(() => undo("Could not rename the chat. Check your connection and try again."));
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>Name</Label>
        <Input
          id={`${id}-title`}
          name="title"
          defaultValue={title}
          maxLength={MAX_TITLE_LENGTH}
          autoComplete="off"
          required
          className="h-11 text-base"
        />
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" size="lg">
        Save
      </Button>
    </form>
  );
}

function DeleteForm({
  chatId,
  onDelete,
  onDone,
}: {
  chatId: string;
  onDelete: Optimistic<[]>;
  onDone: () => void;
}) {
  function remove() {
    const undo = onDelete();
    onDone();
    void deleteChatAction(chatId)
      .then((result) => result.error && undo(result.error))
      .catch(() => undo("Could not delete the chat. Check your connection and try again."));
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="destructive" size="lg" onClick={remove}>
        Delete for good
      </Button>
      <DialogClose render={<Button variant="outline" size="lg" />}>Cancel</DialogClose>
    </div>
  );
}
