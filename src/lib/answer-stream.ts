import type { HistoryItem } from "@/lib/ai/answer";
import type { Preferences } from "@/lib/preferences";
import type { QuickFixId } from "@/lib/quick-fixes";

// What the browser and /api/answer send each other.

export type AnswerBody =
  | { chatId: string; sourceId: number; quickFix: QuickFixId | null }
  | {
      guest: true;
      category: string;
      preferences: Preferences;
      history: HistoryItem[];
      quickFix: QuickFixId | null;
    };

/** Sent as one JSON object per line. */
export type AnswerEvent =
  | { type: "start"; questionsLeft: number | null }
  | { type: "text"; text: string }
  /** The text so far was cut off, and the answer is being written again. */
  | { type: "restart" }
  | { type: "done"; content: string; links: string[] }
  | { type: "error"; message: string };

/**
 * - done: already answered, so reload the chat
 * - busy: another tab is writing this answer
 * - limit: a daily or guest limit was reached
 */
export type AnswerErrorCode = "done" | "busy" | "limit" | "failed";

export type AnswerOutcome =
  | { ok: true; content: string; links: string[] }
  | { ok: false; code: AnswerErrorCode; message: string };

const CONNECTION_LOST: AnswerOutcome = {
  ok: false,
  code: "failed",
  message: "The connection was lost. Check it and try again.",
};

/** Asks for an answer from the browser and reports it as it arrives. */
export async function requestAnswer(
  body: AnswerBody,
  on: { start?: (questionsLeft: number | null) => void; text: (textSoFar: string) => void },
): Promise<AnswerOutcome> {
  try {
    const response = await fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      const { code, message } = await response.json();
      return { ok: false, code, message };
    }

    let text = "";
    let buffer = "";
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) return CONNECTION_LOST;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      const before = text;
      for (const line of lines) {
        const event: AnswerEvent = JSON.parse(line);
        if (event.type === "start") on.start?.(event.questionsLeft);
        if (event.type === "text") text += event.text;
        if (event.type === "restart") text = "";
        if (event.type === "error") return { ok: false, code: "failed", message: event.message };
        if (event.type === "done") return { ok: true, content: event.content, links: event.links };
      }
      if (text !== before) on.text(text);
    }
  } catch {
    return CONNECTION_LOST;
  }
}
