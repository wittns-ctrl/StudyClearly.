"use client";

import { LayersIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { requestCards, type CardResults } from "@/lib/card-client";
import type { CategoryId } from "@/lib/categories";
import type { StudyFailure, UploadSource } from "@/lib/quiz-client";
import { cn } from "@/lib/utils";
import { CloseContext, Failure } from "./study-failure";
import { forgetIfUsed, uploadForStudy } from "./upload-file";

const BUSY_WAIT_MS = 3_000;
const MAX_BUSY_WAITS = 40;

const ALREADY_MADE = {
  chat: "You already made cards from this chat. Ask something new to make more.",
  note: "You already made cards from this note. Change the note to make more.",
  file: "You already made cards from this file.",
};

/** What to make cards from. A file is still on the learner's device. */
export type CardsSource =
  { chatId: string } | { noteId: string } | { file: File; category: CategoryId };

/** "Make flashcards", at the end of a saved chat, under a note, or for a file. */
export function CardsButton({
  source,
  onMade,
  label = "Make flashcards",
  className = "self-center",
  disabled,
}: {
  source: CardsSource;
  onMade: () => void;
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isWriting, setIsWriting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const place = "file" in source ? "file" : "noteId" in source ? "note" : "chat";
  const [made, setMade] = useState<CardResults["make"] | null>(null);
  const [failure, setFailure] = useState<StudyFailure | null>(null);
  const close = () => setOpen(false);

  async function make() {
    setIsWriting(true);
    setFailure(null);
    let from: { chatId: string } | { noteId: string } | UploadSource;
    if ("file" in source) {
      setIsSending(true);
      const upload = await uploadForStudy(source.file);
      setIsSending(false);
      if ("error" in upload) {
        setIsWriting(false);
        return setFailure(upload);
      }
      from = { ...upload, category: source.category };
    } else {
      from = source;
    }
    for (let waits = 0; ; waits += 1) {
      const result = await requestCards({ action: "make", ...from });
      if ("file" in source) forgetIfUsed(source.file, result);
      // Another tab is making these cards; look again shortly.
      if ("error" in result && result.code === "busy" && waits < MAX_BUSY_WAITS) {
        await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
        continue;
      }
      setIsWriting(false);
      if ("error" in result) return setFailure(result);
      setMade(result);
      if (result.count !== null) onMade();
      return;
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="lg"
        className={cn("text-sm", className)}
        disabled={disabled}
        onClick={() => {
          // The chat may have new answers since the last time.
          if (!isWriting) {
            setMade(null);
            setFailure(null);
          }
          setOpen(true);
        }}
      >
        <LayersIcon aria-hidden />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="text-base">
          <CloseContext value={close}>
            <DialogHeader>
              <DialogTitle className="text-lg leading-snug">
                {made ? "Your cards are ready" : "Make flashcards"}
              </DialogTitle>
              <DialogDescription>
                {made
                  ? made.count === null
                    ? ALREADY_MADE[place]
                    : `${made.count} new cards. Review them now, and Sage brings each one back when it is time to see it again.`
                  : `Sage picks the key ideas in this ${place} and turns them into cards that help you remember.`}
              </DialogDescription>
            </DialogHeader>
            {made ? (
              <div className="flex flex-col gap-2">
                <Link
                  href="/flashcards/review"
                  onClick={close}
                  className={buttonVariants({ size: "lg" })}
                >
                  Review today&apos;s cards
                </Link>
                <Link
                  href={`/flashcards/${made.topicId}`}
                  onClick={close}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  See these cards
                </Link>
              </div>
            ) : isWriting ? (
              <p role="status" className="animate-pulse py-4 text-center text-muted-foreground">
                {isSending ? "Sending your file…" : "Making your cards…"}
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {failure ? (
                  <Failure failure={failure} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    A new set uses one of today&apos;s questions. Reviewing is always free.
                    {place === "file" && " Sage deletes the file afterwards."}
                  </p>
                )}
                {failure?.code !== "limit" && failure?.code !== "refused" && (
                  <Button size="lg" onClick={() => void make()}>
                    {failure ? "Try again" : "Make the cards"}
                  </Button>
                )}
              </div>
            )}
          </CloseContext>
        </DialogContent>
      </Dialog>
    </>
  );
}
