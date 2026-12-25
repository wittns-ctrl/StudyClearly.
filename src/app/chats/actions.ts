"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/account";
import { deleteChat, isUuid, MAX_TITLE_LENGTH, renameChat } from "@/lib/chats";
import { emptyPictureTrash } from "@/lib/pictures";

type Result = { error?: string };

export async function renameChatAction(chatId: string, input: string): Promise<Result> {
  await requireUser();
  const title = typeof input === "string" ? input.replace(/\s+/g, " ").trim() : "";
  if (!title) return { error: "Type a name first." };
  if (title.length > MAX_TITLE_LENGTH) {
    return { error: `Use at most ${MAX_TITLE_LENGTH} characters.` };
  }
  if (!isUuid(chatId) || !(await renameChat(chatId, title))) {
    return { error: "Could not rename the chat. Please try again." };
  }
  refresh();
  return {};
}

export async function deleteChatAction(chatId: string): Promise<Result> {
  await requireUser();
  if (!isUuid(chatId) || !(await deleteChat(chatId))) {
    return { error: "Could not delete the chat. Please try again." };
  }
  after(emptyPictureTrash);
  refresh();
  return {};
}
