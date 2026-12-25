"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { isUuid } from "@/lib/chats";
import { checkFolderName, MAX_FOLDERS } from "@/lib/note";
import { addFolder, deleteFolder, deleteNote, getNote, getShelf, renameFolder } from "@/lib/notes";

type Result = { error?: string };

const EXISTS = "You already have a folder with this name in this subject.";

export async function addFolderAction(
  category: string,
  input: string,
): Promise<{ folderId: number } | { error: string }> {
  const user = await requireUser();
  const checked = checkFolderName(input);
  if ("error" in checked) return checked;
  const failed = { error: "Could not make the folder. Please try again." };
  const subject = findCategory(category)?.id;
  if (!subject) return failed;
  try {
    const added = await addFolder(user.id, subject, checked.name);
    if (added.status === "exists") return { error: EXISTS };
    if (added.status === "limit") {
      return { error: `You have ${MAX_FOLDERS} folders, which is the most. Delete one first.` };
    }
    refresh();
    return { folderId: added.id };
  } catch (error) {
    console.error("Could not add a folder:", error);
    return failed;
  }
}

export async function renameFolderAction(folderId: number, input: string): Promise<Result> {
  await requireUser();
  const checked = checkFolderName(input);
  if ("error" in checked) return checked;
  const status = Number.isSafeInteger(folderId)
    ? await renameFolder(folderId, checked.name)
    : "failed";
  if (status !== "ok") {
    return {
      error: status === "exists" ? EXISTS : "Could not rename the folder. Please try again.",
    };
  }
  refresh();
  return {};
}

/** Its notes stay in the subject. */
export async function deleteFolderAction(folderId: number): Promise<Result> {
  await requireUser();
  const folder = (await getShelf()).folders.find(({ id }) => id === folderId);
  if (folder && !(await deleteFolder(folder.id))) {
    return { error: "Could not delete the folder. Please try again." };
  }
  redirect(folder ? `/notes/subject/${folder.category}` : "/notes", RedirectType.replace);
}

export async function deleteNoteAction(noteId: string): Promise<Result> {
  await requireUser();
  const note = isUuid(noteId) ? await getNote(noteId) : null;
  if (note && !(await deleteNote(note.id))) {
    return { error: "Could not delete the note. Please try again." };
  }
  redirect(note ? placeOf(note) : "/notes", RedirectType.replace);
}

const placeOf = ({ folderId, category }: { folderId: number | null; category: string }) =>
  folderId === null ? `/notes/subject/${category}` : `/notes/folder/${folderId}`;
