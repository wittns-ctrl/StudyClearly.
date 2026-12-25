import type { Rating } from "@/lib/flashcards";
import type { StudyFailure, UploadSource } from "@/lib/quiz-client";

// What the browser and /api/flashcards send each other.

export type CardRequest =
  | { action: "make"; chatId: string }
  | { action: "make"; noteId: string }
  | ({ action: "make" } & UploadSource)
  | { action: "review"; cardId: number; reviews: number; rating: Rating };

export type CardResults = {
  /** count is null when these cards were made earlier. */
  make: { topicId: number; count: number | null };
  review: { saved: true };
};

export async function requestCards<T extends CardRequest>(
  request: T,
): Promise<CardResults[T["action"]] | StudyFailure> {
  try {
    const response = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      // A review still arrives if the learner leaves the page.
      keepalive: request.action === "review",
    });
    return await response.json();
  } catch {
    return { code: "failed", error: "The connection was lost. Check it and try again." };
  }
}
