"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/account";
import { dailyLimitMessage } from "@/lib/answers";
import { addCodeError, addQuestion, isUuid, saveChatPreferences, saveFeedback } from "@/lib/chats";
import { toPreferences, type Preferences } from "@/lib/preferences";
import { formatCodeError, type CodeError } from "@/lib/code-errors";
import { checkQuestion } from "@/lib/questions";

type Result = { error?: string };

export async function askInChat(chatId: string, input: string): Promise<Result> {
  const user = await requireUser();
  const checked = checkQuestion(input);
  if ("error" in checked) return checked;
  const limitMessage = await dailyLimitMessage(user.id);
  if (limitMessage) return { error: limitMessage };

  if (!isUuid(chatId) || !(await addQuestion(chatId, checked.question))) {
    return { error: "Could not send your question. Please try again." };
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
