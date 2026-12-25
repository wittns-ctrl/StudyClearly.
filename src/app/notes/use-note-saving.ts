"use client";

import { useEffect, useState } from "react";
import { requestSaveNote } from "@/lib/note-client";
import { NoteSaver, type NoteSaving } from "@/lib/note-saver";

/** Saves a note a moment after each change, and when the page is left. */
export function useNoteSaving(id: string, version: string | null) {
  const [saving, setSaving] = useState<NoteSaving>({ state: "idle" });
  const [saver] = useState(() => new NoteSaver({ id, version }, requestSaveNote, setSaving));

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") saver.leave();
    };
    // Asks before closing only while something is not saved.
    const warn = (event: BeforeUnloadEvent) => {
      if (saver.hasUnsaved) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", warn);
      saver.leave();
    };
  }, [saver]);

  return { saver, saving };
}
