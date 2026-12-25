import type { Preferences } from "@/lib/preferences";
import type { Quiz, QuizAnswer, QuizQuestion } from "@/lib/quiz";

// What the browser and /api/quiz send each other.

/** A saved quiz, or the answer to make one from: a saved one, or a guest's, sent in full. */
export type QuizSource =
  | { quizId: string }
  | { messageId: number }
  | { guest: true; category: string; preferences: Preferences; answer: string };

type GuestExtra = { guest: true; preferences: Preferences };

export type QuizRequest =
  | ({ action: "start" } & QuizSource)
  | { action: "mark"; quizId: string; attemptId: string; index: number; answer: string }
  | ({ action: "mark"; question: QuizQuestion; answer: string } & GuestExtra)
  | { action: "finish"; quizId: string; attemptId: string; answers: QuizAnswer[] }
  | { action: "review"; quizId: string; attemptId: string }
  | ({
      action: "review";
      mistakes: { question: QuizQuestion; answer: QuizAnswer }[];
    } & GuestExtra);

export type QuizResults = {
  /** questionsLeft is null for signed-in learners. */
  start: { quiz: Quiz; questionsLeft: number | null };
  mark: { correct: boolean; note: string };
  finish: { score: number; total: number };
  review: { review: string };
};

/** Why something was not done. Also used for flashcards. */
export type StudyFailure = {
  /** busy: the quiz is already being written, so ask again shortly. */
  code: "busy" | "limit" | "failed";
  error: string;
  /** Where to get more questions, if that would help. */
  offer?: "signup" | "plans";
};

export async function requestQuiz<T extends QuizRequest>(
  request: T,
): Promise<QuizResults[T["action"]] | StudyFailure> {
  try {
    const response = await fetch("/api/quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    return await response.json();
  } catch {
    return { code: "failed", error: "The connection was lost. Check it and try again." };
  }
}

/** A random id. crypto.randomUUID is missing on pages opened without https. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
