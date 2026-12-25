import type { CategoryId } from "@/lib/categories";
import type { QuizQuestion } from "@/lib/quiz";

// "Download", shared by the browser and the server.

export type FileFormat = "pdf" | "word" | "csv";

export type FileSource =
  | { type: "answer"; chatId: string; messageId: number }
  | { type: "chat"; chatId: string }
  | { type: "quiz"; quizId: string }
  | { type: "plan"; planId: string }
  | { type: "cards"; topicId: number }
  | { type: "note"; noteId: string }
  | { type: "essay"; essayId: string }
  // Guest chats and quizzes are not saved, so the browser sends what goes in the file.
  | { type: "guest-chat"; category: CategoryId; messages: GuestMessage[]; messageId: number | null }
  | { type: "guest-quiz"; topic: string; questions: QuizQuestion[] };

export type GuestMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  sourceId: number | null;
  quickFix: string | null;
  links: string[];
  hint?: number | null;
  kind?: "code_error" | null;
};

export type FileRequest = {
  source: FileSource;
  format: FileFormat;
  /** Quizzes: also the answers, on a page of their own. */
  answers?: boolean;
  /** Only a look at it. */
  preview?: boolean;
};

export type FilePreview =
  /** The first page, in base64. */
  | { name: string; pages: number; png: string }
  | { name: string; count: number; cards: { front: string; back: string }[] };

const FAILED = "Your file could not be made. Check your connection and try again.";

/** The file, a preview, or an error for the learner. */
async function send(request: FileRequest): Promise<Response | { error: string }> {
  try {
    const response = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (response.ok) return response;
    const body = await response.json().catch(() => null);
    return { error: typeof body?.error === "string" ? body.error : FAILED };
  } catch {
    return { error: FAILED };
  }
}

export async function previewFile(request: FileRequest): Promise<FilePreview | { error: string }> {
  const response = await send({ ...request, preview: true });
  return "error" in response
    ? response
    : response.json().catch(() => ({ error: FAILED }) as { error: string });
}

/** Saves the file on the learner's device. */
export async function saveFile(request: FileRequest, name: string): Promise<{ error?: string }> {
  const response = await send(request);
  if ("error" in response) return response;
  const blob = await response.blob().catch(() => null);
  if (!blob) return { error: FAILED };
  saveBlob(blob, name);
  return {};
}

/** Hands a file to the browser's downloads. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some phones start reading the file a little later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const MAX_NAME = 60;

/** A title that can be used in a file's name on every device. */
export function cleanName(title: string): string {
  const name = title
    .normalize("NFC")
    // Not allowed in names on Windows, or hidden signs that can disguise a name.
    .replace(/[\\/:*?"<>|\p{C}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME)
    .replace(/[\ud800-\udbff]$/, "")
    .replace(/[. …]+$/, "");
  return name || "Study notes";
}

const MAX_ASK_LENGTH = 90;
const WANTS =
  /^(?:(?:please|can you|could you|can i|i want(?: to)?|i need(?: to)?|now|ok|s'il te plaît|stp|peux-tu|je veux)[ ,]+)*(?:give|send|make|turn|download|save|export|convert|get|put|have|create|télécharger?|télécharge|donne|enregistre|exporte|mets|fais)\b/i;
/** What is on the screen already, so not "make a PDF about volcanoes". */
const THIS =
  /\b(?:this|that|it|these|the (?:last |whole |full )?(?:answer|chat|conversation|notes?)|ça|cela|cette (?:réponse|discussion)|la (?:réponse|discussion)|-(?:le|la|moi ça))\b/i;
const KINDS: [RegExp, "pdf" | "word"][] = [
  [/\bpdf\b/i, "pdf"],
  // Not "give me a word for this".
  [
    /\bdocx?\b|\bword (?:file|doc(?:ument)?)\b|\b(?:as|in|to|into|en) (?:microsoft |ms )?word\b/i,
    "word",
  ],
];
const WHOLE = /\b(?:chat|conversation|discussion|everything|all of it)\b/i;

/**
 * Whether a message only asks for what is on the screen as a file, such as "give me this as a
 * PDF". Sage can do that at once, without the AI. Anything else is an ordinary question.
 */
export function asksForFile(message: string): { format: "pdf" | "word"; whole: boolean } | null {
  const ask = message.trim();
  if (ask.length > MAX_ASK_LENGTH || ask.includes("\n")) return null;
  if (!WANTS.test(ask) || !THIS.test(ask)) return null;
  const kind = KINDS.find(([words]) => words.test(ask))?.[1];
  return kind ? { format: kind, whole: WHOLE.test(ask) } : null;
}
