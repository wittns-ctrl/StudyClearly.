"use server";

import { requireUser } from "@/lib/account";
import { provider } from "@/lib/ai/answer";
import { dailyLimit } from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { createChat, getFirstQuestionId } from "@/lib/chats";
import { toChatPreferences, type ChatPreferences } from "@/lib/preferences";
import { checkQuestion } from "@/lib/questions";
import { attachUpload, checkUpload } from "@/lib/uploads";

/** Starts a saved chat for a signed-in user. The browser then asks for the answer. */
export async function startChat(input: {
  question: string;
  category: string;
  preferences: ChatPreferences;
  /** A file sent with prepareFileUpload. */
  uploadId?: string;
}): Promise<{ chatId: string } | { error: string; upgrade?: boolean }> {
  const user = await requireUser();
  void provider.connect?.();
  const checked = checkQuestion(input.question);
  if ("error" in checked) return checked;
  const category = findCategory(input.category);
  const preferences = toChatPreferences(input.preferences);
  if (!category || !preferences) return { error: "Choose from the options shown." };
  const [limit, fileProblem] = await Promise.all([
    dailyLimit(user.id),
    input.uploadId ? checkUpload(user.id, input.uploadId) : null,
  ]);
  if (limit) return limit;
  if (fileProblem) return { error: fileProblem };

  const chatId = await createChat(category.id, checked.question, preferences);
  if (!chatId) return { error: "Something went wrong. Please try again." };
  if (input.uploadId) {
    const messageId = await getFirstQuestionId(chatId);
    if (!messageId || !(await attachUpload(user.id, input.uploadId, messageId))) {
      return { error: "Your file could not be sent. Please attach it again." };
    }
  }
  return { chatId };
}
