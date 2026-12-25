"use client";

import { useEffect, useState } from "react";
import { AutoSaver, sendTo, type Saving } from "@/lib/auto-save";

/** Saves a text a moment after each change, and when the page is left. */
export function useAutoSave<T extends object>(path: string, id: string, version: string | null) {
  const [saving, setSaving] = useState<Saving>({ state: "idle" });
  const [saver] = useState(() => new AutoSaver<T>({ id, version }, sendTo<T>(path), setSaving));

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
