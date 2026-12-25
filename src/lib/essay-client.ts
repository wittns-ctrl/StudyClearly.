import type { StudyFailure } from "@/lib/quiz-client";

// What the browser and /api/essays/coach send each other. The essay is saved first; the page
// then reads the result again.

export type CoachRequest = {
  /** plan: questions to find ideas. order: the learner's ideas in an order. */
  action: "plan" | "order" | "feedback";
  essayId: string;
};
export type CoachReply = { ok: true } | StudyFailure;

const BUSY_WAIT_MS = 3_000;
const MAX_BUSY_WAITS = 40;

export async function requestCoach(request: CoachRequest): Promise<CoachReply> {
  for (let waits = 0; ; waits += 1) {
    try {
      const response = await fetch("/api/essays/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const reply: CoachReply = await response.json();
      // Another tab has asked for the same; look again shortly.
      if ("ok" in reply || reply.code !== "busy" || waits === MAX_BUSY_WAITS) return reply;
    } catch {
      return { code: "failed", error: "The connection was lost. Check it and try again." };
    }
    await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
  }
}
