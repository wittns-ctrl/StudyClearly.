import "server-only";
import {
  postJson,
  ProviderError,
  streamText,
  type ChatMessage,
  type FilePart,
  type Provider,
} from "./provider";
import { fileModerationPrompt } from "./settings";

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

  // Mistral's moderation service reads only text, so a chat model that can see files checks them.
  async moderateFiles(model, files, signal) {
    const path = "/chat/completions";
    const response = await post(
      path,
      {
        model,
        messages: [
          { role: "system", content: fileModerationPrompt("object") },
          {
            role: "user",
            content: [{ type: "text", text: "Check this file." }, ...fileParts(files)],
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0,
        max_tokens: 200,
      },
      AbortSignal.any([signal, AbortSignal.timeout(START_TIMEOUT_MS * 2)]),
    );
    const data = await response.json().catch(() => ({}));
    try {
      const names: unknown = JSON.parse(data.choices?.[0]?.message?.content ?? "").categories;
      if (Array.isArray(names)) return new Set(names.map(String));
    } catch {
      // Handled below: an unreadable check must never count as safe.
    }
    throw new ProviderError(`Mistral ${path}: unreadable file check`);
  },

  streamChat(model, messages, cancel, schema) {
    const path = "/chat/completions";
    const body = {
      model,
      messages: messages.map(toMistral),
      stream: true,
      temperature: 0.3,
      max_tokens: 3000,
      // The prompts describe the JSON, too.
      ...(schema ? { response_format: { type: "json_object" } } : {}),
    };
    return streamText(
      `Mistral ${path}`,
      START_TIMEOUT_MS,
      cancel,
      (signal) => post(path, body, signal),
      (data) =>
        data === "[DONE]" ? { text: "", done: true } : { text: readDelta(data), done: false },
    );
  },

  // MODELS.pictures is empty for Mistral, so the button for it is not shown.
  makePicture() {
    throw new ProviderError("Mistral makes no pictures here");
  },

  // MODELS.speech is empty for Mistral, so this is never called.
  transcribe() {
    throw new ProviderError("Mistral reads no recordings here");
  },
};

function fileParts(files: FilePart[]) {
  return files.map(({ mimeType, data }) => {
    const url = `data:${mimeType};base64,${data}`;
    return mimeType === "application/pdf"
      ? { type: "document_url", document_url: url }
      : { type: "image_url", image_url: url };
  });
}

function toMistral({ role, content, files }: ChatMessage) {
  if (!files?.length) return { role, content };
  return { role, content: [...fileParts(files), { type: "text", text: content }] };
}

function readDelta(data: string): string {
  const content = JSON.parse(data).choices?.[0]?.delta?.content;
  if (typeof content === "string") return content;
  // Content can also arrive as a list of parts; keep only the visible text.
  if (Array.isArray(content)) {
    return content.map((part) => (part.type === "text" ? part.text : "")).join("");
  }
  return "";
}
