"use server";

import { requireUser } from "@/lib/account";
import { dailyLimitMessage } from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { createChat } from "@/lib/chats";
import { toPreferences, type Preferences } from "@/lib/preferences";
import { checkQuestion } from "@/lib/questions";

/** Starts a saved chat for a signed-in user. The chat page then asks for the answer. */
export async function startChat(input: {
  question: string;
  category: string;
  preferences: Preferences;
}): Promise<{ chatId: string } | { error: string }> {
  const user = await requireUser();
  const checked = checkQuestion(input.question);
  if ("error" in checked) return checked;
  const category = findCategory(input.category);
  const preferences = toPreferences(
    input.preferences?.educationLevel,
    input.preferences?.learningStyles,
  );
  if (!category || !preferences) return { error: "Choose from the options shown." };
  const limitMessage = await dailyLimitMessage(user.id);
  if (limitMessage) return { error: limitMessage };

  const chatId = await createChat(category.id, checked.question, preferences);
  return chatId ? { chatId } : { error: "Something went wrong. Please try again." };
}
