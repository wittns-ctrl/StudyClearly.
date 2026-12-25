import "server-only";
import {
  BlockedError,
  postJson,
  ProviderError,
  streamText,
  type FilePart,
  type Provider,
} from "./provider";
import { BLOCKED_CATEGORIES, fileModerationPrompt, MODERATION_PROMPT } from "./settings";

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
const BLOCKED_PICTURE_REASONS = [
  ...BLOCKED_REASONS,
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT",
  "IMAGE_RECITATION",
  "RECITATION",
];

type GeminiReply = {
  error?: { code?: number };
  promptFeedback?: { blockReason?: string };
  candidates?: {
    finishReason?: string;
    content?: {
      parts?: {
        text?: string;
        thought?: boolean;
        inlineData?: { mimeType?: string; data?: string };
      }[];
    };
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

const fileParts = (files: FilePart[] = []) =>
  files.map(({ mimeType, data }) => ({ inlineData: { mimeType, data } }));

// Gemini has no moderation service, so a small model sorts the content instead.
async function check(
  model: string,
  prompt: string,
  parts: object[],
  signal: AbortSignal,
  timeoutMs: number,
): Promise<Set<string>> {
  const path = `${model}:generateContent`;
  const response = await post(
    path,
    {
      systemInstruction: { parts: [{ text: prompt }] },
      contents: [{ role: "user", parts }],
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
    AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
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
}

export const gemini: Provider = {
  moderate(model, texts, signal) {
    const parts = [{ text: JSON.stringify({ texts }) }];
    return check(model, MODERATION_PROMPT, parts, signal, START_TIMEOUT_MS);
  },

  moderateFiles(model, files, signal) {
    // Files take longer to read than text.
    const prompt = fileModerationPrompt("list");
    return check(model, prompt, fileParts(files), signal, START_TIMEOUT_MS * 2);
  },

  streamChat(model, messages, cancel, schema) {
    const path = `${model}:streamGenerateContent?alt=sse`;
    const system = messages.filter(({ role }) => role === "system");
    const body = {
      systemInstruction: { parts: system.map(({ content }) => ({ text: content })) },
      contents: messages
        .filter(({ role }) => role !== "system")
        .map(({ role, content, files }) => ({
          role: role === "assistant" ? "model" : "user",
          parts: [...fileParts(files), { text: content }],
        })),
      safetySettings: safetySettings("BLOCK_MEDIUM_AND_ABOVE"),
      generationConfig: {
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        thinkingConfig: { thinkingLevel: THINKING_LEVEL },
        ...(schema ? { responseMimeType: "application/json", responseSchema: schema } : {}),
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

  async makePicture(model, prompt, signal) {
    const path = `${model}:generateContent`;
    const response = await post(
      path,
      {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        safetySettings: safetySettings("BLOCK_LOW_AND_ABOVE"),
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: "4:3", imageSize: "1K" },
        },
      },
      signal,
    );
    const reply: GeminiReply = await response.json().catch(() => ({}));
    const candidate = reply.candidates?.[0];
    const picture = candidate?.content?.parts?.find(
      ({ inlineData, thought }) => !thought && inlineData?.mimeType?.startsWith("image/"),
    )?.inlineData;
    if (picture?.mimeType && picture.data) {
      return { mimeType: picture.mimeType, data: picture.data };
    }
    const reason = reply.promptFeedback?.blockReason ?? candidate?.finishReason ?? "nothing";
    if (reply.promptFeedback?.blockReason || BLOCKED_PICTURE_REASONS.includes(reason)) {
      throw new BlockedError(`Gemini blocked the picture: ${reason}`);
    }
    throw new ProviderError(`Gemini ${path}: no picture, stopped with ${reason}`);
  },

  // Speech models take only the recording, so nothing said in it can act as an instruction.
  async transcribe(model, recording, signal) {
    const path = `${model}:generateContent`;
    const body = { contents: [{ role: "user", parts: fileParts([recording]) }] };
    const response = await post(path, body, signal);
    const reply: GeminiReply = await response.json().catch(() => ({}));
    const reason = reply.promptFeedback?.blockReason ?? reply.candidates?.[0]?.finishReason;
    if (reason !== "STOP") throw new ProviderError(`Gemini ${path}: stopped with ${reason}`);
    return visibleText(reply);
  },
};
