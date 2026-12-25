"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/account";
import { dailyLimit } from "@/lib/answers";
import { addCodeError, addQuestion, isUuid, saveChatPreferences, saveFeedback } from "@/lib/chats";
import { toPreferences, type Preferences } from "@/lib/preferences";
import { formatCodeError, type CodeError } from "@/lib/code-errors";
import { checkQuestion } from "@/lib/questions";
import { deletePicture, emptyPictureTrash } from "@/lib/pictures";
import { attachUpload, checkUpload } from "@/lib/uploads";

type Result = { error?: string; upgrade?: boolean };

/** Adds a question, with a file sent through prepareFileUpload if there is one. */
export async function askInChat(chatId: string, input: string, uploadId?: string): Promise<Result> {
  const user = await requireUser();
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
  refresh();
  return {};
}

/** Asks the AI to explain an error from the code canvas. Counted as a quick fix. */
export async function explainErrorInChat(chatId: string, input: CodeError): Promise<Result> {
  await requireUser();
  const checked = formatCodeError(input);
  if ("error" in checked) return checked;
  if (!isUuid(chatId) || !(await addCodeError(chatId, checked.content))) {
    return { error: "Could not send your error. Please try again." };
  }
  refresh();
  return {};
}

export async function adjustChat(chatId: string, input: Preferences): Promise<Result> {
  await requireUser();
  const preferences = toPreferences(input?.educationLevel, input?.learningStyles);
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
