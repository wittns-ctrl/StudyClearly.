"use server";

import { requireUser } from "@/lib/account";
import { dailyLimit } from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { createChat } from "@/lib/chats";
import { toPreferences, type Preferences } from "@/lib/preferences";
import { checkQuestion } from "@/lib/questions";
import { attachUpload, checkUpload } from "@/lib/uploads";

/** Starts a saved chat for a signed-in user. The chat page then asks for the answer. */
export async function startChat(input: {
  question: string;
  category: string;
  preferences: Preferences;
  /** A file sent with prepareFileUpload. */
  uploadId?: string;
}): Promise<{ chatId: string } | { error: string; upgrade?: boolean }> {
  const user = await requireUser();
  const checked = checkQuestion(input.question);
  if ("error" in checked) return checked;
  const category = findCategory(input.category);
  const preferences = toPreferences(
    input.preferences?.educationLevel,
    input.preferences?.learningStyles,
  );
  if (!category || !preferences) return { error: "Choose from the options shown." };
  const [limit, fileProblem] = await Promise.all([
    dailyLimit(user.id),
    input.uploadId ? checkUpload(user.id, input.uploadId) : null,
  ]);
  if (limit) return limit;
  if (fileProblem) return { error: fileProblem };

  const created = await createChat(category.id, checked.question, preferences);
  if (!created) return { error: "Something went wrong. Please try again." };
  if (input.uploadId && !(await attachUpload(user.id, input.uploadId, created.messageId))) {
    return { error: "Your file could not be sent. Please attach it again." };
  }
  return { chatId: created.chatId };
}
