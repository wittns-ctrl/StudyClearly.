"use server";

import { cookies } from "next/headers";
import { getUser, requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { createChat, isUuid } from "@/lib/chats";
import { toPreferences, type Preferences } from "@/lib/preferences";
import { checkQuestion } from "@/lib/questions";
import { createClient } from "@/lib/supabase/server";

const GUEST_COOKIE = "guest_id";
const ONE_YEAR = 60 * 60 * 24 * 365;
const TRY_AGAIN = "Something went wrong. Please try again.";

/** Starts a saved chat for a signed-in user. */
export async function startChat(input: {
  question: string;
  category: string;
  preferences: Preferences;
}): Promise<{ chatId: string } | { error: string }> {
  await requireUser();
  const checked = checkQuestion(input.question);
  if ("error" in checked) return checked;
  const category = findCategory(input.category);
  const preferences = toPreferences(
    input.preferences?.educationLevel,
    input.preferences?.learningStyles,
  );
  if (!category || !preferences) return { error: "Choose from the options shown." };

  const chatId = await createChat(category.id, checked.question, preferences);
  return chatId ? { chatId } : { error: TRY_AGAIN };
}

/** Counts a guest's question. Nothing the guest types is saved. */
export async function askAsGuest(
  input: string,
): Promise<{ questionsLeft: number } | { limitReached: true } | { error: string }> {
  if (await getUser()) return { error: "You are logged in now. Reload the page to continue." };
  const checked = checkQuestion(input);
  if ("error" in checked) return checked;

  const supabase = await createClient();
  const { data: questionsLeft, error } = await supabase.rpc("consume_guest_question", {
    p_guest_id: await getGuestId(),
  });
  if (error) {
    console.error("Could not count guest question:", error.message);
    return { error: TRY_AGAIN };
  }
  return questionsLeft === null ? { limitReached: true } : { questionsLeft };
}

async function getGuestId() {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE)?.value;
  if (isUuid(existing)) return existing;

  const id = crypto.randomUUID();
  cookieStore.set(GUEST_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ONE_YEAR,
    path: "/",
  });
  return id;
}
