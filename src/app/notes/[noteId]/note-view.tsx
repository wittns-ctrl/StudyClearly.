"use client";

import { ChevronLeftIcon, PencilIcon, Trash2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CanvasProvider } from "@/components/canvas/canvas-context";
import { CopyButton, TrustedLinks } from "@/components/chat/answer-parts";
import { CardsButton } from "@/components/chat/cards-button";
import { QuizButton } from "@/components/chat/quiz-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DownloadButton } from "@/components/download/download-button";
import { FormError } from "@/components/form-message";
import { LocalDate } from "@/components/local-date";
import { PageBand } from "@/components/page-band";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { findCategory } from "@/lib/categories";
import { noteMarkdown } from "@/lib/note";
import type { Note, NoteFolder } from "@/lib/notes";
import { deleteNoteAction } from "../actions";
import { NoteEditor } from "../note-editor";

const AnswerText = dynamic(() =>
  import("@/components/chat/answer-text").then((module) => module.AnswerText),
);
const ListenButton = dynamic(() =>
  import("@/components/chat/listen-button").then((module) => module.ListenButton),
);

/** One note, to read, study from or change. */
export function NoteView({ note, folders }: { note: Note; folders: NoteFolder[] }) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [isLeaving, startLeaving] = useTransition();
  const [isDeleting, startDeleting] = useTransition();
  const [problem, setProblem] = useState<string>();
  const subject = findCategory(note.category)?.label ?? "General";
  const hasText = note.content.trim() !== "";

  function closeEditor(noteId: string | null) {
    startLeaving(() => {
      // Kept as a new note, because this one was changed or deleted on another screen.
      if (noteId && noteId !== note.id) router.replace(`/notes/${noteId}`);
      else router.refresh();
      setIsEditing(false);
    });
  }

  function remove() {
    setProblem(undefined);
    // It opens the folder or the subject once the note is gone.
    startDeleting(async () => {
      const result = await deleteNoteAction(note.id).catch((cause: unknown) => {
        if (cause instanceof TypeError) {
          return { error: "Could not delete the note. Check your connection and try again." };
        }
        throw cause;
      });
      setProblem(result?.error);
    });
  }

  return (
    <>
      <PageBand compact>
        <div className="flex flex-col gap-2.5">
          <Link
            href={
              note.folderId === null
                ? `/notes/subject/${note.category}`
                : `/notes/folder/${note.folderId}`
            }
            className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeftIcon aria-hidden className="size-4 shrink-0" />
            <span className="wrap-anywhere">{note.folder ?? subject}</span>
          </Link>
          <h1 className="text-xl font-semibold wrap-anywhere sm:text-2xl">
            {isEditing ? "Edit note" : note.title}
          </h1>
        </div>
      </PageBand>
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 pt-5">
        {isEditing ? (
          <NoteEditor
            id={note.id}
            version={note.version}
            start={note}
            folders={folders}
            isLeaving={isLeaving}
            onDone={closeEditor}
            onNewest={() => closeEditor(null)}
          />
        ) : (
          <>
            <article
              aria-label={note.title}
              className="flex flex-col gap-3 rounded-3xl bg-card p-4 shadow-soft sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-sm text-muted-foreground">
                  Changed <LocalDate iso={note.updatedAt} />
                  {note.chatId && (
                    <>
                      {" · "}
                      <Link
                        href={`/chat/${note.chatId}`}
                        className="inline-block py-1 underline underline-offset-4"
                      >
                        Open the chat
                      </Link>
                    </>
                  )}
                </p>
                <div className="flex items-center">
                  {hasText && (
                    <ListenButton text={noteMarkdown(note.content)} onProblem={setProblem} />
                  )}
                  {hasText && <CopyButton text={note.content} />}
                  <Button
                    variant="outline"
                    size="lg"
                    className="ml-1 px-3 text-sm"
                    onClick={() => setIsEditing(true)}
                  >
                    <PencilIcon aria-hidden />
                    Edit
                  </Button>
                </div>
              </div>
              {hasText ? (
                <CanvasProvider>
                  <AnswerText>{noteMarkdown(note.content)}</AnswerText>
                </CanvasProvider>
              ) : (
                <p className="text-muted-foreground">This note is empty.</p>
              )}
              <TrustedLinks urls={note.links} />
            </article>
            <FormError>{problem}</FormError>
            <div className="flex flex-wrap gap-2">
              {hasText && (
                <>
                  {/* After a change, a new quiz and new cards can be made. */}
                  <QuizButton
                    key={`quiz ${note.version}`}
                    source={{ noteId: note.id }}
                    onCounted={() => router.refresh()}
                  />
                  <CardsButton
                    source={{ noteId: note.id }}
                    className=""
                    onMade={() => router.refresh()}
                  />
                </>
              )}
              <DownloadButton source={{ type: "note", noteId: note.id }} className="text-sm" />
              <ConfirmDialog
                trigger={
                  <Button variant="outline" size="lg" className="text-sm" disabled={isDeleting}>
                    <Trash2Icon aria-hidden />
                    {isDeleting ? "Deleting…" : "Delete"}
                  </Button>
                }
                title="Delete this note?"
                description={
                  <>
                    “{note.title}” will be gone for good. Quizzes and flashcards you made from it
                    stay{note.chatId && ", and so does the chat it came from"}.
                  </>
                }
              >
                <DialogClose render={<Button variant="destructive" size="lg" />} onClick={remove}>
                  Delete for good
                </DialogClose>
              </ConfirmDialog>
            </div>
          </>
        )}
      </div>
    </>
  );
}
