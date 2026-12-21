import "server-only";
import type { CategoryId } from "@/lib/categories";
import type { Preferences } from "@/lib/preferences";
import type { QuickFixId } from "@/lib/quick-fixes";
import { createClient } from "@/lib/supabase/server";

export type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  /** For answers: the question answered, or the answer a quick fix rewrote. */
  sourceId: number | null;
  quickFix: QuickFixId | null;
  links: string[];
};
export type Chat = { id: string; category: string; preferences: Preferences; messages: Message[] };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

// Row level security limits every query here to the signed-in user's own chats.

/** A chat with its messages, or null if it does not exist or is someone else's. */
export async function getChat(chatId: string): Promise<Chat | null> {
  if (!isUuid(chatId)) return null;
  const supabase = await createClient();
  const [chat, messages] = await Promise.all([
    supabase
      .from("chats")
      .select("category, education_level, learning_styles")
      .eq("id", chatId)
      .maybeSingle(),
    supabase
      .from("messages")
      .select("id, role, content, source_id, quick_fix, links")
      .eq("chat_id", chatId)
      .order("id"),
  ]);
  const error = chat.error ?? messages.error;
  if (error) throw new Error("Could not load the chat", { cause: error });
  if (!chat.data) return null;
  return {
    id: chatId,
    category: chat.data.category,
    preferences: {
      educationLevel: chat.data.education_level,
      learningStyles: chat.data.learning_styles,
    },
    messages: (messages.data ?? []).map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      sourceId: message.source_id,
      quickFix: message.quick_fix,
      links: message.links,
    })),
  };
}

/** Creates a chat with its first question. Returns its id, or null on failure. */
export async function createChat(
  category: CategoryId,
  question: string,
  preferences: Preferences,
): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_chat", {
    p_category: category,
    p_question: question,
    p_education_level: preferences.educationLevel,
    p_learning_styles: preferences.learningStyles,
  });
  if (error) console.error("Could not start chat:", error.message);
  return error ? null : data;
}

export async function addQuestion(chatId: string, question: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("messages")
    .insert({ chat_id: chatId, role: "user", content: question });
  if (error) console.error("Could not save question:", error.message);
  return !error;
}

export async function saveChatPreferences(
  chatId: string,
  preferences: Preferences,
): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("chats")
    .update({
      education_level: preferences.educationLevel,
      learning_styles: preferences.learningStyles,
    })
    .eq("id", chatId)
    .select("id")
    .single();
  if (error) console.error("Could not adjust chat:", error.message);
  return !error;
}
