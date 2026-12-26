"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_WISH_LENGTH,
  requestPicture,
  requestPicturesLeft,
  type AnswerPicture,
  type PicturesLeft,
} from "@/lib/picture-client";
import type { StudyFailure } from "@/lib/quiz-client";
import { PictureFigure } from "./answer-pictures";
import { CloseContext, Failure } from "./study-failure";

/** Asks what the picture should show, and shows it once it is made. */
export function PictureDialog({
  messageId,
  open,
  onOpenChange,
  onMade,
}: {
  messageId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMade: () => void;
}) {
  const id = useId();
  const [wish, setWish] = useState("");
  const [isMaking, setIsMaking] = useState(false);
  const [made, setMade] = useState<AnswerPicture | null>(null);
  const [failure, setFailure] = useState<StudyFailure | null>(null);
  const [count, setCount] = useState<PicturesLeft | null>(null);

  useEffect(() => {
    if (!open) return;
    let current = true;
    void requestPicturesLeft().then((result) => {
      // Only a hint: the server checks the limit again.
      if (current && !("error" in result)) setCount(result);
    });
    return () => {
      current = false;
    };
  }, [open, made]);

  async function make() {
    if (isMaking) return;
    setIsMaking(true);
    setFailure(null);
    const result = await requestPicture({ messageId, wish });
    setIsMaking(false);
    if ("error" in result) return setFailure(result);
    setMade(result.picture);
    onMade();
  }

  function change(isOpen: boolean) {
    if (!isOpen && !isMaking) {
      setMade(null);
      setFailure(null);
    }
    onOpenChange(isOpen);
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain text-base">
        <CloseContext value={() => change(false)}>
          <DialogHeader>
            <DialogTitle className="text-lg leading-snug">
              {made ? "Your picture is ready" : "Make a picture"}
            </DialogTitle>
            <DialogDescription>
              {made
                ? "You can also find it under the answer."
                : "Sage paints a scene that helps you imagine this answer. For graphs and labelled diagrams, ask in the chat."}
            </DialogDescription>
          </DialogHeader>
          {made ? (
            <>
              <PictureFigure picture={made} />
              <Button size="lg" onClick={() => change(false)}>
                Done
              </Button>
            </>
          ) : isMaking ? (
            <div
              role="status"
              className="grid aspect-4/3 animate-pulse place-items-center rounded-xl bg-muted px-4 text-center text-muted-foreground"
            >
              Painting your picture. This can take half a minute…
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void make();
                setWish("");
              }}
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-wish`} className="text-sm font-medium">
                  What should it show? (optional)
                </label>
                <Textarea
                  id={`${id}-wish`}
                  value={wish}
                  maxLength={MAX_WISH_LENGTH}
                  rows={2}
                  aria-describedby={`${id}-hint`}
                  onChange={(event) => setWish(event.target.value)}
                />
                <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                  Leave it empty, and Sage chooses. Do not write private details.
                </p>
              </div>
              {failure && <Failure failure={failure} />}
              {failure?.code !== "limit" && (
                <Button type="submit" size="lg" disabled={count?.left === 0}>
                  {failure ? "Try again" : "Make the picture"}
                </Button>
              )}
              {count && !failure && (
                <p className="text-center text-sm text-muted-foreground">
                  {count.left === 0
                    ? "No pictures left today. You get new ones at midnight UTC."
                    : `${count.left} of ${count.limit} left today. Pictures do not use your questions.`}
                </p>
              )}
            </form>
          )}
        </CloseContext>
      </DialogContent>
    </Dialog>
  );
}
