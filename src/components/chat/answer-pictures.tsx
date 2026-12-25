"use client";

import { DownloadIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { cleanName } from "@/lib/files/request";
import { PICTURE_NOTE, pictureUrl, type AnswerPicture } from "@/lib/picture-client";
import { cn } from "@/lib/utils";

const actionClass = "px-3 text-sm text-muted-foreground";

/** An AI picture. It always says that it was made with AI. */
export function PictureFigure({
  picture: { id, about },
  children,
}: {
  picture: AnswerPicture;
  /** More buttons beside Save. */
  children?: React.ReactNode;
}) {
  return (
    <figure className="flex flex-col gap-1.5">
      {/* A private picture of one learner, which Next's image service must not keep. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={pictureUrl(id)}
        alt={about}
        width={1024}
        height={820}
        loading="lazy"
        className="h-auto w-full rounded-xl border bg-muted"
      />
      <figcaption className="text-sm text-muted-foreground">{PICTURE_NOTE}</figcaption>
      <div className="-ml-3 flex flex-wrap">
        <a
          href={pictureUrl(id)}
          download={`Sage - AI picture - ${cleanName(about)}.jpg`}
          className={cn(buttonVariants({ variant: "ghost", size: "lg" }), actionClass)}
        >
          <DownloadIcon aria-hidden />
          Save picture
        </a>
        {children}
      </div>
    </figure>
  );
}

/** The pictures under a saved answer. */
export function AnswerPictures({
  pictures,
  onDelete,
}: {
  pictures: AnswerPicture[];
  onDelete: (id: string) => Promise<{ error?: string }>;
}) {
  const [deleted, setDeleted] = useState<string[]>([]);
  const [error, setError] = useState<string>();

  async function remove(id: string) {
    setError(undefined);
    setDeleted((ids) => [...ids, id]);
    const result = await onDelete(id).catch(() => ({
      error: "Could not delete the picture. Check your connection and try again.",
    }));
    if (!result.error) return;
    setDeleted((ids) => ids.filter((other) => other !== id));
    setError(result.error);
  }

  return (
    <>
      {pictures
        .filter(({ id }) => !deleted.includes(id))
        .map((picture) => (
          <PictureFigure key={picture.id} picture={picture}>
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="lg" className={actionClass}>
                  <Trash2Icon aria-hidden />
                  Delete
                </Button>
              }
              title="Delete this picture?"
              description="The picture is deleted for good. The answer stays. It still counts as one of today's pictures."
            >
              <DialogClose
                render={
                  <Button variant="destructive" size="lg" onClick={() => void remove(picture.id)} />
                }
              >
                Delete picture
              </DialogClose>
            </ConfirmDialog>
          </PictureFigure>
        ))}
      <FormError>{error}</FormError>
    </>
  );
}
