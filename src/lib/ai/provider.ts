import "server-only";

// What every AI provider shares. Each provider has its own file beside this one.

const TOTAL_TIMEOUT_MS = 90_000;

/** A photo or PDF, base64 encoded. */
export type FilePart = { mimeType: string; data: string };

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  /** Photos or PDFs attached to a user message. */
  files?: FilePart[];
};

/** The shape of a JSON reply, as an OpenAPI schema. */
export type JsonSchema = Record<string, unknown>;

export type Provider = {
  /** Opens connections, so that the next requests start sooner. Costs nothing and never throws. */
  connect?(): Promise<void>;
  /** Returns the blocked categories (see settings.ts) that apply to any of the texts. */
  moderate(model: string, texts: string[], signal: AbortSignal): Promise<Set<string>>;
  /** The same for photos and PDFs. */
  moderateFiles(model: string, files: FilePart[], signal: AbortSignal): Promise<Set<string>>;
  /**
   * Streams the text of a reply. With a schema, the reply is JSON of that shape; it can still
   * be wrong or cut off, so check it.
   */
  streamChat(
    model: string,
    messages: ChatMessage[],
    signal: AbortSignal,
    schema?: JsonSchema,
  ): AsyncGenerator<string, void>;
  /** Makes one picture from a description. Throws BlockedError if the provider refuses. */
  makePicture(model: string, prompt: string, signal: AbortSignal): Promise<FilePart>;
  /** The words of a recording, or "" if nobody speaks. */
  transcribe(model: string, recording: FilePart, signal: AbortSignal): Promise<string>;
};

/** The provider failed, timed out or is rate limited. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** The provider's own safety filter stopped the reply. */
export class BlockedError extends Error {}

/** What went wrong with a request. Node puts the real reason, such as ECONNRESET, inside. */
function describe(error: unknown) {
  const { cause } = error as { cause?: { code?: string } };
  return cause?.code ? `${String(error)} (${cause.code})` : String(error);
}

export async function postJson(
  label: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
    });
  } catch (cause) {
    throw new ProviderError(`${label}: ${describe(cause)}`);
  }
  if (!response.ok) {
    // The body can echo what the learner wrote, so only the status is kept.
    await response.body?.cancel();
    throw new ProviderError(`${label}: HTTP ${response.status}`, response.status);
  }
  return response;
}

/**
 * Streams text from server-sent events. `read` turns one event into text and
 * says whether the reply is complete.
 */
export async function* streamText(
  label: string,
  startTimeoutMs: number,
  cancel: AbortSignal,
  open: (signal: AbortSignal) => Promise<Response>,
  read: (data: string) => { text: string; done: boolean },
): AsyncGenerator<string, void> {
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), startTimeoutMs);
  try {
    const response = await open(AbortSignal.any([controller.signal, cancel]));
    if (!response.body) throw new ProviderError(`${label}: empty response`);

    let started = false;
    let buffer = "";
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    while (true) {
      const { done, value } = await reader.read();
      // The last line can arrive without a line break after it.
      buffer += done ? "\n" : value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : "";
        if (!data) continue;
        const event = read(data);
        if (event.text) {
          if (!started) {
            started = true;
            clearTimeout(timer);
            timer = setTimeout(() => controller.abort(), TOTAL_TIMEOUT_MS);
          }
          yield event.text;
        }
        if (event.done) return;
      }
      // Without a final event, the connection was cut and the answer is incomplete.
      if (done) throw new ProviderError(`${label}: stream ended early`);
    }
  } catch (cause) {
    if (cause instanceof ProviderError || cause instanceof BlockedError) throw cause;
    throw new ProviderError(`${label}: ${describe(cause)}`);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
