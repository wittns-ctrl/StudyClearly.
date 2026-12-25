"use client";

import { BoldIcon, HeadingIcon, ListIcon, SigmaIcon, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useRef, useState } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import {
  format,
  MAX_NOTE_LENGTH,
  MAX_NOTE_TITLE,
  noteMarkdown,
  type Format,
  type NoteText,
} from "@/lib/note";
import type { NoteFolder } from "@/lib/notes";
import { AddFolderButton } from "./folder-dialogs";
import { useNoteSaving } from "./use-note-saving";

const AnswerText = dynamic(() =>
  import("@/components/chat/answer-text").then((module) => module.AnswerText),
);

const TOOLS: { id: Format; label: string; icon: LucideIcon }[] = [
  { id: "heading", label: "Heading", icon: HeadingIcon },
  { id: "bold", label: "Bold", icon: BoldIcon },
  { id: "list", label: "List", icon: ListIcon },
  { id: "formula", label: "Formula", icon: SigmaIcon },
];

const SELECT =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
/** Shown when only this much is left. */
const NEARLY_FULL = 1_000;

/** Writes a note, and saves it by itself. */
export function NoteEditor({
  id: noteId,
  version,
  start,
  folders,
  onDone,
  onNewest,
  isLeaving,
}: {
  id: string;
  /** Null for a new note. */
  version: string | null;
  start: NoteText;
  folders: NoteFolder[];
  /** Everything is saved, under this id. Null if nothing was written in a new note. */
  onDone: (noteId: string | null) => void;
  /** Gives up what is on the screen, for the text that another screen saved. */
  onNewest: () => void;
  /** After onDone, while the next page loads. */
  isLeaving: boolean;
}) {
  const id = useId();
  const { saver, saving } = useNoteSaving(noteId, version);
  const [note, setNote] = useState(start);
  /** Folders made here, until the page has them too. */
  const [added, setAdded] = useState<NoteFolder[]>([]);
  const [isPreview, setIsPreview] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const all = [...folders, ...added.filter((each) => !folders.some(({ id }) => id === each.id))];
  const isUntouched = version === null && saving.state === "idle" && !saver.hasUnsaved;
  const left = MAX_NOTE_LENGTH - note.content.length;

  function change(part: Partial<NoteText>) {
    const next = { ...note, ...part };
    setNote(next);
    // An empty new note is not worth keeping.
    if (isUntouched && !next.title.trim() && !next.content.trim()) return;
    saver.change(next);
  }

  function press(kind: Format) {
    const field = textarea.current;
    if (!field) return;
    const { from, to, text, select } = format(
      field.value,
      field.selectionStart,
      field.selectionEnd,
      kind,
    );
    field.focus();
    field.setSelectionRange(from, to);
    // Unlike changing the value, this can be undone with Ctrl+Z.
    if (!document.execCommand("insertText", false, text)) {
      field.setRangeText(text, from, to, "end");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    field.setSelectionRange(...select);
  }

  async function finish() {
    if (isFinishing) return;
    if (isUntouched) return onDone(null);
    setIsFinishing(true);
    const isSaved = await saver.flush();
    setIsFinishing(false);
    if (isSaved) onDone(saver.noteId);
  }

  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-soft sm:p-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          value={note.title}
          onChange={(event) => change({ title: event.target.value })}
          maxLength={MAX_NOTE_TITLE}
          autoComplete="off"
          className="h-11 text-base font-medium"
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-content`}>Note</Label>
        <div className="flex items-center gap-1">
          {TOOLS.map(({ id: kind, label, icon: Icon }) => (
            <Button
              key={kind}
              type="button"
              variant="ghost"
              size="lg"
              className="w-11 px-0"
              aria-label={label}
              title={label}
              disabled={isPreview}
              onClick={() => press(kind)}
            >
              <Icon aria-hidden />
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="ml-auto text-sm"
            onClick={() => setIsPreview(!isPreview)}
          >
            {isPreview ? "Write" : "Preview"}
          </Button>
        </div>
        {isPreview && (
          <section aria-label="Preview" className="min-h-60 rounded-xl border p-3">
            {note.content.trim() ? (
              <AnswerText>{noteMarkdown(note.content)}</AnswerText>
            ) : (
              <p className="text-muted-foreground">There is nothing to show yet.</p>
            )}
          </section>
        )}
        <Textarea
          ref={textarea}
          id={`${id}-content`}
          value={note.content}
          onChange={(event) => change({ content: event.target.value })}
          maxLength={MAX_NOTE_LENGTH}
          aria-describedby={`${id}-help`}
          hidden={isPreview}
          className={isPreview ? "hidden" : "min-h-60 leading-relaxed"}
        />
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {left <= NEARLY_FULL
            ? `Room for ${left.toLocaleString("en")} more letters.`
            : "Write formulas between two dollar signs, like $x^2$. Preview shows how it will look."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-subject`}>Subject</Label>
          <select
            id={`${id}-subject`}
            value={note.category}
            onChange={(event) =>
              change({ category: event.target.value as CategoryId, folderId: null })
            }
            className={SELECT}
          >
            {CATEGORIES.map(({ id: value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-folder`}>Folder</Label>
          <div className="flex gap-2">
            <select
              id={`${id}-folder`}
              value={note.folderId ?? ""}
              onChange={(event) =>
                change({ folderId: event.target.value ? Number(event.target.value) : null })
              }
              className={SELECT}
            >
              <option value="">No folder</option>
              {all
                .filter(({ category }) => category === note.category)
                .map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
            </select>
            <AddFolderButton
              category={note.category}
              onAdded={(folder) => {
                setAdded([...added, folder]);
                change({ folderId: folder.id });
              }}
            />
          </div>
        </div>
      </div>

      {/* It stays in view, so that a problem is never hidden below a long note. */}
      <div className="sticky bottom-0 -mx-4 -mb-4 rounded-b-3xl border-t bg-card px-4 py-3 sm:-mx-5 sm:-mb-5 sm:px-5">
        {saving.state === "stopped" ? (
          <div className="flex flex-col gap-3">
            <FormError>{saving.error}</FormError>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" className="text-sm" onClick={() => saver.keepAsNew()}>
                {saving.code === "limit" ? "Try again" : "Keep as a new note"}
              </Button>
              {saving.code === "changed" && (
                <Button
                  variant="outline"
                  size="lg"
                  className="text-sm"
                  disabled={isLeaving}
                  onClick={onNewest}
                >
                  Drop my words
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {saving.state === "saving" && "Saving…"}
              {saving.state === "saved" && "Saved"}
              {saving.state === "failed" && "Not saved yet. Sage keeps trying."}
              {saving.state === "idle" && "Sage saves as you write."}
            </p>
            <Button size="lg" disabled={isFinishing || isLeaving} onClick={() => void finish()}>
              {isFinishing || isLeaving ? "Saving…" : "Done"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
