import { afterEach, describe, expect, it, vi } from "vitest";
import { transcribe } from "@/lib/ai/speech";
import { recordingType } from "@/lib/recording";

afterEach(() => vi.unstubAllGlobals());

const RECORDING = { mimeType: "audio/webm", data: "AAAA" };
/** Answers one request after the other, and keeps what was sent. */
function replyWith(...replies: [status: number, body: unknown][]) {
  const sent: { url: string; body: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, { body }: RequestInit) => {
      sent.push({ url: String(url), body: String(body) });
      const [status, reply] = replies[sent.length - 1];
      return Response.json(reply, { status });
    }),
  );
  return sent;
}
const said = (text: string) => ({
  candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
});

describe("turning speech into text", () => {
  it("sends only the recording, and returns its words", async () => {
    const sent = replyWith([200, said(" What is\n a valley? ")]);
    expect(await transcribe(RECORDING)).toBe("What is a valley?");
    expect(JSON.parse(sent[0].body)).toEqual({
      contents: [{ role: "user", parts: [{ inlineData: RECORDING }] }],
    });
  });
  it("knows silence from a failure", async () => {
    replyWith([200, { candidates: [{ finishReason: "STOP" }] }]);
    expect(await transcribe(RECORDING)).toBe("");
  });
  it("tries another model, and then gives up", async () => {
    const sent = replyWith([429, {}], [200, said("Hello")]);
    expect(await transcribe(RECORDING)).toBe("Hello");
    expect(sent[0].url).not.toBe(sent[1].url);
    replyWith([503, {}], [200, {}]);
    await expect(transcribe(RECORDING)).rejects.toThrow("stopped with");
  });
});

it("knows a recording by its first bytes, whatever it is called", () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  const text = (value: string) => new TextEncoder().encode(value);
  expect(recordingType(bytes(0x1a, 0x45, 0xdf, 0xa3, 1))).toBe("audio/webm");
  expect(recordingType(text("OggS..."))).toBe("audio/ogg");
  expect(recordingType(text("\0\0\0 ftypiso5"))).toBe("audio/mp4");
  expect(recordingType(text("%PDF-1.7"))).toBeNull();
  expect(recordingType(bytes())).toBeNull();
});
