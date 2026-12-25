import type { NoteText } from "@/lib/note";

// What the browser and /api/notes send each other.

export type SaveNoteRequest = NoteText & {
  noteId: string;
  /** Not saved yet, as far as this screen knows. */
  isNew: boolean;
  /** A new id for this save. */
  version: string;
  /** The versions this screen knows; see save_note() in 20270111090000_notes.sql. */
  known: string[];
};

export type SaveNoteReply =
  | { ok: true }
  /**
   * changed: another screen saved something newer. gone: the note was deleted.
   * failed: trying again may help.
   */
  | { code: "changed" | "gone" | "limit" | "failed"; error: string };

export const MAX_KNOWN_VERSIONS = 60;

export async function requestSaveNote(
  request: SaveNoteRequest,
  keepalive: boolean,
): Promise<SaveNoteReply> {
  try {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      // Lets the last words arrive after the page is closed.
      keepalive,
    });
    return await response.json();
  } catch {
    return { code: "failed", error: "The connection was lost." };
  }
}
