import type { MockLength } from "@/lib/mock-exam";
import type { QuizAnswer } from "@/lib/quiz";
import type { StudyFailure } from "@/lib/quiz-client";

// What the browser and /api/mock send each other.

export type MockRequest =
  /** The browser chooses the id, so asking again finds the same exam. */
  | { action: "create"; mockId: string; category: string; length: MockLength; topicIds: number[] }
  /** Begins the exam, or turns its clock off. */
  | { action: "clock"; mockId: string; timed: boolean }
  | { action: "save"; mockId: string; answers: QuizAnswer[] }
  /** `unmarked` leaves out what the AI would have to read. */
  | { action: "finish"; mockId: string; answers: QuizAnswer[]; unmarked?: boolean }
  | { action: "own"; mockId: string; index: number; on: boolean };

export type MockReply = { ok: true } | StudyFailure;

export async function requestMock(request: MockRequest, keepalive = false): Promise<MockReply> {
  try {
    const response = await fetch("/api/mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      // Lets the last answers arrive after the page is closed.
      keepalive,
    });
    return await response.json();
  } catch {
    return { code: "failed", error: "The connection was lost. Check it and try again." };
  }
}
