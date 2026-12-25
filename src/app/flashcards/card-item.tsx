"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { LocalDate } from "@/components/local-date";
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
import {
  checkCard,
  MAX_BACK_LENGTH,
  MAX_FRONT_LENGTH,
  noon,
  type CardText,
} from "@/lib/flashcards";
import { deleteCardAction, editCardAction } from "./actions";

const AnswerText = dynamic(() =>
  import("@/components/chat/answer-text").then((module) => module.AnswerText),
);

/** One card in a topic. Changes show at once and are undone if they fail. */
export function CardItem({ card }: { card: CardText & { id: number; dueOn: string } }) {
  const [text, setText] = useState<CardText>({ front: card.front, back: card.back });
  const [isDeleted, setIsDeleted] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string>();
  if (isDeleted) return null;

  function save(next: CardText) {
    const before = text;
    setError(undefined);
    setText(next);
    setIsEditing(false);
    const undo = (failure: string) => {
      setText(before);
      setError(failure);
    };
    void editCardAction(card.id, next.front, next.back)
      .then((result) => result.error && undo(result.error))
      .catch(() => undo("Could not save the card. Check your connection and try again."));
  }

  function remove() {
    setError(undefined);
    setIsDeleted(true);
    const undo = (failure: string) => {
      setIsDeleted(false);
      setError(failure);
    };
    void deleteCardAction(card.id)
      .then((result) => result.error && undo(result.error))
      .catch(() => undo("Could not delete the card. Check your connection and try again."));
  }

  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <div className="font-medium">
        <AnswerText>{text.front}</AnswerText>
      </div>
      <div className="border-t pt-3">
        <AnswerText>{text.back}</AnswerText>
      </div>
      <div className="flex items-center gap-1">
        <p className="flex-1 text-sm text-muted-foreground">
          Next review: <LocalDate iso={noon(card.dueOn)} />
        </p>
        <Button
          variant="ghost"
          size="lg"
          className="w-11 px-0"
          aria-label={`Edit card: ${text.front}`}
          onClick={() => setIsEditing(true)}
        >
          <PencilIcon aria-hidden />
        </Button>
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              size="lg"
              className="w-11 px-0"
              aria-label={`Delete card: ${text.front}`}
            >
              <Trash2Icon aria-hidden />
            </Button>
          }
          title="Delete this card?"
          description="The card and its review history will be gone for good. Your other cards stay."
        >
          <DialogClose render={<Button variant="destructive" size="lg" />} onClick={remove}>
            Delete for good
          </DialogClose>
        </ConfirmDialog>
      </div>
      <FormError>{error}</FormError>

      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit card</DialogTitle>
            <DialogDescription>Your review dates stay the same.</DialogDescription>
          </DialogHeader>
          {/* Mounted only while open, so it always starts from the current text. */}
          <EditForm text={text} onSave={save} />
        </DialogContent>
      </Dialog>
    </li>
  );
}

function EditForm({ text, onSave }: { text: CardText; onSave: (next: CardText) => void }) {
  const id = useId();
  const [error, setError] = useState<string>();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const checked = checkCard(formData.get("front"), formData.get("back"));
        if ("error" in checked) setError(checked.error);
        else onSave(checked);
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-front`}>Question</Label>
        <Textarea
          id={`${id}-front`}
          name="front"
          defaultValue={text.front}
          maxLength={MAX_FRONT_LENGTH}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-back`}>Answer</Label>
        <Textarea
          id={`${id}-back`}
          name="back"
          defaultValue={text.back}
          maxLength={MAX_BACK_LENGTH}
          required
        />
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" size="lg">
        Save
      </Button>
    </form>
  );
}
