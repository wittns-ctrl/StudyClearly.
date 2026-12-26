import "server-only";
import type { CategoryId } from "@/lib/categories";
import type { AnswerPicture } from "@/lib/picture-client";
import type { ChatPreferences } from "@/lib/preferences";
import type { QuickFixId } from "@/lib/quick-fixes";
export { MAX_TITLE_LENGTH } from "@/lib/chat-limits";
import { createClient } from "@/lib/supabase/server";
import type { AttachmentKind } from "@/lib/upload-rules";

export type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  /** For answers: the question answered, or the answer a quick fix rewrote. */
  sourceId: number | null;
  quickFix: QuickFixId | null;
  links: string[];
  /** The number of a hint. Null for an answer. */
  hint?: number | null;
  /** For questions: "code_error" when it asks to explain an error from the code canvas. */
  kind?: "code_error" | null;
  /** For questions: the file that was attached. The file itself is deleted after the answer. */
  attachment?: { name: string; kind: AttachmentKind } | null;
};
export type Chat = {
  id: string;
  title: string;
  category: string;
  preferences: ChatPreferences;
  messages: Message[];
  /** Whether each marked answer was usable, by message id. */
  feedback: Record<number, boolean>;
  /** AI pictures, by the message id of their answer. */
  pictures: Record<number, AnswerPicture[]>;
  /** The note that holds a copy of an answer, by the answer's message id. */
  notes: Record<number, string>;
};

/** A row in the list of past chats. */
export type ChatSummary = {
  id: string;
  title: string;
  category: string;
  lastUsedAt: string;
  /** The matching text, for search results. */
  snippet?: string;
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

// Row level security limits every query here to the signed-in user's own chats.

/** A chat with its messages, or null if it does not exist or is someone else's. */
export async function getChat(chatId: string): Promise<Chat | null> {
  if (!isUuid(chatId)) return null;
  const supabase = await createClient();
  const [chat, messages, feedback, pictures, notes] = await Promise.all([
    supabase
      .from("chats")
      .select("title, category, education_level, learning_styles, hints_first")
      .eq("id", chatId)
      .maybeSingle(),
    supabase
      .from("messages")
      .select(
        "id, role, content, source_id, quick_fix, links, hint, kind, attachment_name, attachment_kind",
      )
      .eq("chat_id", chatId)
      .order("id"),
    supabase
      .from("answer_feedback")
      .select("message_id, usable, messages!inner(chat_id)")
      .eq("messages.chat_id", chatId),
    supabase
      .from("pictures")
      .select("id, message_id, about, messages!inner(chat_id)")
      .eq("messages.chat_id", chatId)
      .order("started_at"),
    supabase
      .from("notes")
      .select("id, message_id, messages!inner(chat_id)")
      .eq("messages.chat_id", chatId),
  ]);
  // A chat is still useful without these.
  if (pictures.error) console.error("Could not load pictures:", pictures.error.message);
  if (notes.error) console.error("Could not load saved notes:", notes.error.message);
  const byAnswer: Chat["pictures"] = {};
  for (const { id, message_id, about } of pictures.data ?? []) {
    (byAnswer[message_id] ??= []).push({ id, about });
  }
  const error = chat.error ?? messages.error ?? feedback.error;
  if (error) throw new Error("Could not load the chat", { cause: error });
  if (!chat.data) return null;
  return {
    id: chatId,
    title: chat.data.title,
    category: chat.data.category,
    preferences: {
      educationLevel: chat.data.education_level,
      learningStyles: chat.data.learning_styles,
      hintsFirst: chat.data.hints_first,
    },
    messages: (messages.data ?? []).map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      sourceId: message.source_id,
      quickFix: message.quick_fix,
      links: message.links,
      hint: message.hint,
      kind: message.kind,
      attachment: message.attachment_name
        ? { name: message.attachment_name, kind: message.attachment_kind }
        : null,
    })),
    feedback: Object.fromEntries(
      (feedback.data ?? []).map(({ message_id, usable }) => [message_id, usable]),
    ),
    pictures: byAnswer,
    notes: Object.fromEntries((notes.data ?? []).map((note) => [note.message_id, note.id])),
  };
}

/** The user's chats, most recently used first. One extra is read to tell if there are more. */
export async function listChats(limit: number): Promise<ChatSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chats")
    .select("id, title, category, last_used_at")
    .order("last_used_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw new Error("Could not load chats", { cause: error });
  return data.map(({ id, title, category, last_used_at }) => ({
    id,
    title,
    category,
    lastUsedAt: last_used_at,
  }));
}

/** Chats whose title or messages contain the text, ignoring capitals. */
export async function searchChats(query: string, limit: number): Promise<ChatSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_chats", { p_query: query, p_limit: limit });
  if (error) throw new Error("Could not search chats", { cause: error });
  const rows: {
    id: string;
    title: string;
    category: string;
    last_used_at: string;
    snippet: string | null;
  }[] = data;
  return rows.map(({ id, title, category, last_used_at, snippet }) => ({
    id,
    title,
    category,
    lastUsedAt: last_used_at,
    snippet: snippet ?? undefined,
  }));
}

export async function renameChat(chatId: string, title: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("chats")
    .update({ title })
    .eq("id", chatId)
    .select("id")
    .single();
  if (error) console.error("Could not rename chat:", error.message);
  return !error;
}

/** Deletes a chat with its messages and feedback. */
export async function deleteChat(chatId: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("chats").delete().eq("id", chatId).select("id").single();
  if (error) console.error("Could not delete chat:", error.message);
  return !error;
}

/** Marks whether an answer was usable. The database allows only the user's own answers. */
export async function saveFeedback(messageId: number, usable: boolean): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_answer_feedback", {
    p_message_id: messageId,
    p_usable: usable,
  });
  if (error) console.error("Could not save feedback:", error.message);
  return !error;
}

/** Creates a chat with its first question. Returns its id, or null on failure. */
export async function createChat(
  category: CategoryId,
  question: string,
  preferences: ChatPreferences,
): Promise<string | null> {
  const supabase = await createClient();
  const { data: chatId, error } = await supabase.rpc("start_chat", {
    p_category: category,
    p_question: question,
    p_education_level: preferences.educationLevel,
    p_learning_styles: preferences.learningStyles,
    p_hints_first: preferences.hintsFirst,
  });
  if (error) {
    console.error("Could not start chat:", error.message);
    return null;
  }
  return chatId;
}

/** The id of the first question in a chat, or null on failure. */
export async function getFirstQuestionId(chatId: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("id")
    .eq("chat_id", chatId)
    .order("id")
    .limit(1)
    .single();
  if (error) console.error("Could not read the new question:", error.message);
  return data?.id ?? null;
}

/** Adds a question to a chat. Returns its id, or null on failure. */
export async function addQuestion(chatId: string, question: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({ chat_id: chatId, role: "user", content: question })
    .select("id")
    .single();
  if (error) console.error("Could not save question:", error.message);
  return data?.id ?? null;
}

/** Adds an "Explain my error" request, already checked by formatCodeError. */
export async function addCodeError(chatId: string, content: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_code_error", {
    p_chat_id: chatId,
    p_content: content,
  });
  if (error) console.error("Could not save the error to explain:", error.message);
  return !error;
}

export async function saveChatPreferences(
  chatId: string,
  preferences: ChatPreferences,
): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("chats")
    .update({
      education_level: preferences.educationLevel,
      learning_styles: preferences.learningStyles,
      hints_first: preferences.hintsFirst,
    })
    .eq("id", chatId)
    .select("id")
    .single();
  if (error) console.error("Could not adjust chat:", error.message);
  return !error;
}
