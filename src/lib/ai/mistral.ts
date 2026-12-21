import "server-only";
import { postJson, ProviderError, streamText, type Provider } from "./provider";

// The only file that knows Mistral's API.

const API_URL = process.env.MISTRAL_API_URL ?? "https://api.mistral.ai/v1";
const START_TIMEOUT_MS = 12_000;

function post(path: string, body: unknown, signal: AbortSignal) {
  const headers = { Authorization: `Bearer ${process.env.MISTRAL_API_KEY}` };
  return postJson(`Mistral ${path}`, `${API_URL}${path}`, headers, body, signal);
}

export const mistral: Provider = {
  async moderate(model, texts, signal) {
    const response = await post(
      "/moderations",
      { model, input: texts },
      AbortSignal.any([signal, AbortSignal.timeout(START_TIMEOUT_MS)]),
    );
    const data: { results?: { categories: Record<string, boolean> }[] } = await response
      .json()
      .catch(() => ({}));
    if (!data.results?.length) throw new ProviderError("Mistral /moderations: no results");

    const flagged = new Set<string>();
    for (const { categories } of data.results) {
      for (const [name, applies] of Object.entries(categories)) {
        if (applies) flagged.add(name);
      }
    }
    return flagged;
  },

  streamChat(model, messages, cancel) {
    const path = "/chat/completions";
    const body = { model, messages, stream: true, temperature: 0.3, max_tokens: 3000 };
    return streamText(
      `Mistral ${path}`,
      START_TIMEOUT_MS,
      cancel,
      (signal) => post(path, body, signal),
      (data) =>
        data === "[DONE]" ? { text: "", done: true } : { text: readDelta(data), done: false },
    );
  },
};

function readDelta(data: string): string {
  const content = JSON.parse(data).choices?.[0]?.delta?.content;
  if (typeof content === "string") return content;
  // Content can also arrive as a list of parts; keep only the visible text.
  if (Array.isArray(content)) {
    return content.map((part) => (part.type === "text" ? part.text : "")).join("");
  }
  return "";
}
