"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { CategoryId } from "@/lib/categories";
import type { NoteFolder } from "@/lib/notes";
import { newId } from "@/lib/quiz-client";
import { NoteEditor } from "../note-editor";

type Props = { category: CategoryId; folderId: number | null; folders: NoteFolder[] };

export function NewNote(props: Props) {
  const [round, setRound] = useState(0);
  return <Editor key={round} {...props} onFinished={() => setRound((count) => count + 1)} />;
}

function Editor({ category, folderId, folders, onFinished }: Props & { onFinished: () => void }) {
  const router = useRouter();
  const [id] = useState(newId);
  const [isLeaving, startLeaving] = useTransition();

  // The page stays mounted but hidden once the note opens. The next new note starts empty.
  const isDone = useRef(false);
  const clear = useRef(onFinished);
  useEffect(
    () => () => {
      if (isDone.current) clear.current();
    },
    [],
  );

  return (
    <NoteEditor
      id={id}
      version={null}
      start={{ title: "", content: "", category, folderId }}
      folders={folders}
      isLeaving={isLeaving}
      onNewest={() => router.push(`/notes/${id}`)}
      onDone={(noteId) => {
        isDone.current = true;
        startLeaving(() => router.replace(noteId ? `/notes/${noteId}` : "/notes"));
      }}
    />
  );
}
