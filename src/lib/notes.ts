import "server-only";
import { cache } from "react";
import { call, callRepeatable } from "@/lib/answers";
import { findCategory, type CategoryId } from "@/lib/categories";
import { isUuid } from "@/lib/chats";
import { MAX_FOLDERS, MAX_NOTES, plainSnippet, type NoteText } from "@/lib/note";
import { PLANS, type PlanId } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

// Saved notes. Row level security limits reading and deleting to the user's own notes; the rest
// goes through database functions that need the secret key and check the owner. See
// 20270111090000_notes.sql.

/** A row in a list of notes. */
export type NoteSummary = {
  id: string;
  title: string;
  category: string;
  folder: string | null;
  updatedAt: string;
  snippet: string;
};

/** Notes, the last changed first: those with all the words, or those of a subject or folder. */
export async function listNotes(
  where: { query?: string; category?: CategoryId; folderId?: number | null },
  limit: number,
): Promise<NoteSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_notes", {
    p_query: where.query ?? "",
    p_category: where.category ?? null,
    p_folder_id: where.folderId ?? null,
    p_limit: limit,
  });
  if (error) throw new Error("Could not load notes", { cause: error });
  const rows: (Omit<NoteSummary, "updatedAt"> & { updated_at: string })[] = data;
  return rows.map(({ updated_at, snippet, ...note }) => ({
    ...note,
    updatedAt: updated_at,
    snippet: plainSnippet(snippet),
  }));
}

export type NoteFolder = { id: number; name: string; category: CategoryId; notes: number };
export type NoteShelf = {
  folders: NoteFolder[];
  /** How many notes each subject has, in folders or not. */
  subjects: Partial<Record<CategoryId, number>>;
};

/** The user's folders by name, and how full everything is. */
export const getShelf = cache(async (): Promise<NoteShelf> => {
  const supabase = await createClient();
  const [folders, counts] = await Promise.all([
    supabase.from("note_folders").select("id, name, category").order("name"),
    supabase.rpc("note_counts"),
  ]);
  const error = folders.error ?? counts.error;
  if (error) throw new Error("Could not load folders", { cause: error });
  const rows: { category: string; folder_id: number | null; notes: number }[] = counts.data;
  const subjects: NoteShelf["subjects"] = {};
  for (const { category, notes } of rows) {
    const id = findCategory(category)?.id ?? "general";
    subjects[id] = (subjects[id] ?? 0) + notes;
  }
  return {
    folders: (folders.data ?? []).map(({ id, name, category }) => ({
      id,
      name,
      category: findCategory(category)?.id ?? "general",
      notes: rows.find(({ folder_id }) => folder_id === id)?.notes ?? 0,
    })),
    subjects,
  };
});

export type Note = NoteText & {
  id: string;
  version: string;
  updatedAt: string;
  links: string[];
  folder: string | null;
  /** The chat that it was saved from, if that still exists. */
  chatId: string | null;
};

/** One of the user's own notes. */
export async function getNote(noteId: unknown): Promise<Note | null> {
  if (!isUuid(noteId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notes")
    .select(
      "title, content, category, folder_id, version, updated_at, links, note_folders(name), messages(chat_id)",
    )
    .eq("id", noteId)
    .maybeSingle<{
      title: string;
      content: string;
      category: string;
      folder_id: number | null;
      version: string;
      updated_at: string;
      links: string[];
      note_folders: { name: string } | null;
      messages: { chat_id: string } | null;
    }>();
  if (error) throw new Error("Could not load the note", { cause: error });
  if (!data) return null;
  return {
    id: noteId,
    title: data.title,
    content: data.content,
    category: findCategory(data.category)?.id ?? "general",
    folderId: data.folder_id,
    version: data.version,
    updatedAt: data.updated_at,
    links: data.links,
    folder: data.note_folders?.name ?? null,
    chatId: data.messages?.chat_id ?? null,
  };
}

/** Saves a note as it is being written. Safe to repeat with the same version. */
export function saveNote(
  userId: string,
  note: NoteText & { id: string; isNew: boolean; version: string; known: string[] },
) {
  return call<"ok" | "changed" | "gone" | "limit">("save_note", {
    p_user_id: userId,
    p_note_id: note.id,
    p_is_new: note.isNew,
    p_known: note.known,
    p_version: note.version,
    p_category: note.category,
    p_folder_id: note.folderId,
    p_title: note.title,
    p_content: note.content,
    p_limit: MAX_NOTES,
  });
}

/** Copies one of the user's answers into a note, once. */
export function saveAnswerNote(userId: string, messageId: number, title: string) {
  return call<{ status: "ok"; id: string } | { status: "limit" } | { status: "none" }>(
    "save_answer_note",
    { p_user_id: userId, p_message_id: messageId, p_title: title, p_limit: MAX_NOTES },
  );
}

export async function deleteNote(noteId: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("notes").delete().eq("id", noteId);
  if (error) console.error("Could not delete a note:", error.message);
  return !error;
}

export function addFolder(userId: string, category: CategoryId, name: string) {
  return call<{ status: "ok" | "exists"; id: number } | { status: "limit" }>("add_note_folder", {
    p_user_id: userId,
    p_category: category,
    p_name: name,
    p_limit: MAX_FOLDERS,
  });
}

const DUPLICATE = "23505";

export async function renameFolder(
  folderId: number,
  name: string,
): Promise<"ok" | "exists" | "failed"> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("note_folders")
    .update({ name })
    .eq("id", folderId)
    .select("id")
    .single();
  if (!error) return "ok";
  if (error.code === DUPLICATE) return "exists";
  console.error("Could not rename a folder:", error.message);
  return "failed";
}

/** Its notes stay, outside any folder. */
export async function deleteFolder(folderId: number): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("note_folders").delete().eq("id", folderId);
  if (error) console.error("Could not delete a folder:", error.message);
  return !error;
}

type Begun = { status: "busy" } | { status: "limit" } | { status: "none" };

/** Counts a new quiz as one question. It is free while the note's text stays the same. */
export function beginNoteQuiz(userId: string, plan: PlanId, noteId: string) {
  return call<Begun | { status: "ok" | "ready"; id: string }>("begin_note_quiz", {
    p_user_id: userId,
    p_note_id: noteId,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

/** The same for flashcards. */
export function beginNoteCards(userId: string, plan: PlanId, noteId: string) {
  return call<Begun | { status: "ok"; id: string } | { status: "ready"; topic: number }>(
    "begin_note_card_set",
    {
      p_user_id: userId,
      p_note_id: noteId,
      p_question_limit: PLANS[plan].questionsPerDay,
    },
  );
}

/** Forgets a quiz or card set whose note was refused. It stays counted, like a refused question. */
export function dropNoteStudy(userId: string, noteId: string) {
  return callRepeatable("drop_note_study", { p_user_id: userId, p_note_id: noteId });
}
