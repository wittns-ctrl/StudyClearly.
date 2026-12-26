"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/account";
import { provider } from "@/lib/ai/answer";
import { dailyLimit } from "@/lib/answers";
import {
  addCodeError,
  addQuestion,
  getChat,
  isUuid,
  saveChatPreferences,
  saveFeedback,
} from "@/lib/chats";
import { answerTitle } from "@/lib/files/documents";
import { MAX_NOTES } from "@/lib/note";
import { saveAnswerNote } from "@/lib/notes";
import { toChatPreferences, type ChatPreferences } from "@/lib/preferences";
import { formatCodeError, type CodeError } from "@/lib/code-errors";
import { checkQuestion } from "@/lib/questions";
import { deletePicture, emptyPictureTrash } from "@/lib/pictures";
import { attachUpload, checkUpload } from "@/lib/uploads";

type Result = { error?: string; upgrade?: boolean };

/**
 * Adds a question, with a file sent through prepareFileUpload if there is one. The browser then
 * asks for the answer, and loads the question at the same time.
 */
export async function askInChat(chatId: string, input: string, uploadId?: string): Promise<Result> {
  const user = await requireUser();
  void provider.connect?.();
  const checked = checkQuestion(input);
  if ("error" in checked) return checked;
  const [limit, fileProblem] = await Promise.all([
    dailyLimit(user.id),
    uploadId ? checkUpload(user.id, uploadId) : null,
  ]);
  if (limit) return limit;
  if (fileProblem) return { error: fileProblem };

  const messageId = isUuid(chatId) ? await addQuestion(chatId, checked.question) : null;
  if (messageId === null) return { error: "Could not send your question. Please try again." };
  if (uploadId && !(await attachUpload(user.id, uploadId, messageId))) {
    refresh();
    return { error: "Your file could not be sent. Please attach it again." };
  }
  return {};
}

/** Adds an error from the code canvas, to be explained. Counted as a quick fix. */
export async function explainErrorInChat(chatId: string, input: CodeError): Promise<Result> {
  await requireUser();
  void provider.connect?.();
  const checked = formatCodeError(input);
  if ("error" in checked) return checked;
  if (!isUuid(chatId) || !(await addCodeError(chatId, checked.content))) {
    return { error: "Could not send your error. Please try again." };
  }
  return {};
}

export async function adjustChat(chatId: string, input: ChatPreferences): Promise<Result> {
  await requireUser();
  const preferences = toChatPreferences(input);
  if (!preferences) return { error: "Choose from the options shown." };

  if (!isUuid(chatId) || !(await saveChatPreferences(chatId, preferences))) {
    return { error: "Could not save your choices. Please try again." };
  }
  refresh();
  return {};
}

/** Marks whether an answer was usable. Can be changed later. */
export async function markAnswer(messageId: number, usable: boolean): Promise<Result> {
  await requireUser();
  if (!Number.isSafeInteger(messageId) || typeof usable !== "boolean") {
    return { error: "Could not save your answer. Please try again." };
  }
  if (!(await saveFeedback(messageId, usable))) {
    return { error: "Could not save your answer. Please try again." };
  }
  return {};
}

/** Deletes an AI picture. It stays counted for today. */
export async function removePicture(id: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isUuid(id) || !(await deletePicture(id))) {
    return { error: "Could not delete the picture. Please try again." };
  }
  after(emptyPictureTrash);
  refresh();
  return {};
}

/** Keeps a copy of an answer in the learner's notes. */
export async function saveToNotes(
  chatId: string,
  messageId: number,
): Promise<{ noteId: string } | { error: string }> {
  const user = await requireUser();
  const failed = { error: "Could not save the note. Please try again." };
  const chat = await getChat(chatId);
  const title = chat && answerTitle(chat.messages, messageId);
  if (!title) return failed;
  try {
    const saved = await saveAnswerNote(user.id, messageId, title);
    if (saved.status === "none") return failed;
    if (saved.status === "limit") {
      return {
        error: `You have ${MAX_NOTES} notes, which is the most. Delete some old ones first.`,
      };
    }
    refresh();
    return { noteId: saved.id };
  } catch (error) {
    console.error("Could not save an answer as a note:", error);
    return failed;
  }
}
