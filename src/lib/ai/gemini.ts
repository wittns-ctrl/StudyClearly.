import "server-only";
import { BlockedError, postJson, ProviderError, streamText, type Provider } from "./provider";
import { BLOCKED_CATEGORIES, MODERATION_PROMPT } from "./settings";

// The only file that knows Google Gemini's API.

const API_URL =
  process.env.GEMINI_API_URL ?? "https://generativelanguage.googleapis.com/v1beta/models";
const START_TIMEOUT_MS = 12_000;
// "low" delays the first words by about 5 seconds. gemini-3.8-flash does not support "minimal".
const THINKING_LEVEL = "minimal";
// This includes the model's hidden thinking.
const MAX_OUTPUT_TOKENS = 6_000;

const HARM_CATEGORIES = [
  "HARM_CATEGORY_HARASSMENT",
  "HARM_CATEGORY_HATE_SPEECH",
  "HARM_CATEGORY_SEXUALLY_EXPLICIT",
  "HARM_CATEGORY_DANGEROUS_CONTENT",
];
const BLOCKED_REASONS = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"];

type GeminiReply = {
  error?: { code?: number };
  promptFeedback?: { blockReason?: string };
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
};

function post(path: string, body: unknown, signal: AbortSignal) {
  const headers = { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" };
  return postJson(`Gemini ${path}`, `${API_URL}/${path}`, headers, body, signal);
}

const safetySettings = (threshold: string) =>
  HARM_CATEGORIES.map((category) => ({ category, threshold }));

const visibleText = (reply: GeminiReply) =>
  (reply.candidates?.[0]?.content?.parts ?? [])
    .map(({ text, thought }) => (thought ? "" : (text ?? "")))
    .join("");

export const gemini: Provider = {
  // Gemini has no moderation service, so a small model sorts the texts instead.
  async moderate(model, texts, signal) {
    const path = `${model}:generateContent`;
    const response = await post(
      path,
      {
        systemInstruction: { parts: [{ text: MODERATION_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify({ texts }) }] }],
        // The filters would stop the check itself from answering.
        safetySettings: safetySettings("OFF"),
        generationConfig: {
          thinkingConfig: { thinkingLevel: THINKING_LEVEL },
          responseMimeType: "application/json",
          responseSchema: {
            type: "ARRAY",
            items: { type: "STRING", enum: BLOCKED_CATEGORIES },
          },
        },
      },
      AbortSignal.any([signal, AbortSignal.timeout(START_TIMEOUT_MS)]),
    );
    const reply: GeminiReply = await response.json().catch(() => ({}));
    if (reply.promptFeedback?.blockReason) return new Set(["dangerous_and_criminal_content"]);
    try {
      const names: unknown = JSON.parse(visibleText(reply));
      if (Array.isArray(names)) return new Set(names.map(String));
    } catch {
      // Handled below: an unreadable check must never count as safe.
    }
    throw new ProviderError(`Gemini ${path}: unreadable result`);
  },

  streamChat(model, messages, cancel) {
    const path = `${model}:streamGenerateContent?alt=sse`;
    const system = messages.filter(({ role }) => role === "system");
    const body = {
      systemInstruction: { parts: system.map(({ content }) => ({ text: content })) },
      contents: messages
        .filter(({ role }) => role !== "system")
        .map(({ role, content }) => ({
          role: role === "assistant" ? "model" : "user",
          parts: [{ text: content }],
        })),
      safetySettings: safetySettings("BLOCK_MEDIUM_AND_ABOVE"),
      generationConfig: {
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        thinkingConfig: { thinkingLevel: THINKING_LEVEL },
      },
    };
    return streamText(
      `Gemini ${path}`,
      START_TIMEOUT_MS,
      cancel,
      (signal) => post(path, body, signal),
      (data) => {
        const reply: GeminiReply = JSON.parse(data);
        if (reply.error) {
          throw new ProviderError(`Gemini ${path}: stopped by an error`, reply.error.code);
        }
        const reason = reply.promptFeedback?.blockReason ?? reply.candidates?.[0]?.finishReason;
        if (reply.promptFeedback?.blockReason || BLOCKED_REASONS.includes(reason ?? "")) {
          throw new BlockedError(`Gemini blocked the reply: ${reason}`);
        }
        if (reason && reason !== "STOP" && reason !== "MAX_TOKENS") {
          throw new ProviderError(`Gemini ${path}: stopped with ${reason}`);
        }
        return { text: visibleText(reply), done: reason !== undefined };
      },
    );
  },
};
