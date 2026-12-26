import { afterEach, describe, expect, it, vi } from "vitest";
import { startAnswer, takeEarlyAnswer, type AnswerEvent } from "./answer-stream";

describe("an answer that starts before its page is ready", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A server that sends events when told to. */
  function serve() {
    let send!: (event: AnswerEvent) => void;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        send = (event) =>
          controller.enqueue(new TextEncoder().encode(`${JSON.stringify(event)}\n`));
      },
    });
    const fetch = vi.fn(async (...args: [string, RequestInit]) => {
      void args;
      return new Response(body);
    });
    vi.stubGlobal("fetch", fetch);
    return { fetch, send };
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("gives the page the text so far, and then the rest", async () => {
    const { fetch, send } = serve();
    startAnswer("chat-1");
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({
      chatId: "chat-1",
      sourceId: null,
      quickFix: null,
    });
    await settle();
    send({ type: "text", text: "Plants " });
    await settle();

    const seen: string[] = [];
    const outcome = takeEarlyAnswer("chat-1", (text) => seen.push(text));
    expect(seen).toEqual(["Plants "]);
    send({ type: "text", text: "need light." });
    await settle();
    send({ type: "done", content: "Plants need light.", links: [], hint: null });
    expect(await outcome).toMatchObject({ ok: true, content: "Plants need light." });
    expect(seen).toEqual(["Plants ", "Plants need light."]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("is used once, and only for its own chat", async () => {
    const { send } = serve();
    startAnswer("chat-2");
    expect(takeEarlyAnswer("chat-3", () => {})).toBeNull();
    const outcome = takeEarlyAnswer("chat-2", () => {});
    expect(takeEarlyAnswer("chat-2", () => {})).toBeNull();
    await settle();
    send({ type: "error", message: "Busy" });
    expect(await outcome).toEqual({ ok: false, code: "failed", message: "Busy" });
  });
});
