import { afterEach, describe, expect, it, vi } from "vitest";
import { writeAnswer, type AnswerRequest } from "@/lib/ai/answer";

// The provider is replaced at the network, so everything else is real.

let sent: { contents: { role: string; parts: { text?: string; inlineData?: unknown }[] }[] }[] = [];

const DONE = { candidates: [{ finishReason: "STOP" }] };

/** Answers every request: checks with "nothing found", and writing with this text. */
function replyWith(text: string) {
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      const isWriting = String(url).includes("stream");
      if (isWriting) sent.push(body);
      const reply = (part: string) => ({
        candidates: [{ content: { parts: [{ text: part }] } }],
      });
      return isWriting
        ? new Response(
            // One letter at a time, the hardest case for hiding lines.
            [...text, DONE]
              .map(
                (part) =>
                  `data: ${JSON.stringify(typeof part === "string" ? reply(part) : part)}\n\n`,
              )
              .join(""),
          )
        : Response.json(reply("[]"));
    }),
  );
}
afterEach(() => vi.unstubAllGlobals());

let seen = "";
const ask = (more: Partial<AnswerRequest> = {}) => {
  seen = "";
  return writeAnswer(
    {
      category: "general",
      preferences: { educationLevel: null, learningStyles: [] },
      history: [{ role: "user", content: "Solve 2x = 6" }],
      quickFix: null,
      hint: 1,
      fromBrowser: false,
      ...more,
    },
    { text: (text) => void (seen += text), restart: () => void (seen += "RESTART") },
  );
};

describe("hints first", () => {
  it("marks a hint, and gives it no links", async () => {
    replyWith("What undoes times 2?\n[[LINKS: hint]]");
    expect(await ask()).toEqual({ content: "What undoes times 2?", links: [], hint: 1 });
  });
  it("takes a forgotten line as a hint, so the answer can be asked for", async () => {
    replyWith("What undoes times 2?");
    expect(await ask({ hint: 2 })).toMatchObject({ links: [], hint: 2 });
  });
  it("knows a finished answer and a refusal", async () => {
    replyWith("Yes, x = 3.\n[[LINKS: 1]]");
    const answer = await ask();
    expect(answer.hint).toBeNull();
    expect(answer.links).toHaveLength(1);
    replyWith("I cannot help with that.\n[[LINKS: none]]");
    expect(await ask()).toMatchObject({ links: [], hint: null });
  });
  it("never shows the working, not even while it arrives", async () => {
    const working = "[[WORKING: x = 3, as in the matrix [[1, 2], [3, 4]] | wrong]]";
    for (const start of [
      `${working}\n`,
      `[[SUBJECT: maths | English | in]]\n${working}\n\n`,
      `\n${working} \n`,
    ]) {
      replyWith(`${start}What undoes times 2?\n[[LINKS: hint]]`);
      const { content, hint } = await ask({ category: "mathematics" });
      expect({ content, hint }).toEqual({ content: "What undoes times 2?", hint: 1 });
      expect(seen.trim()).toBe("What undoes times 2?");
    }
  });
  it("shows nothing if the working never ends", async () => {
    replyWith("[[WORKING: x = 3");
    await expect(ask()).rejects.toThrow("empty");
    expect(seen).toBe("");
  });
  it("never marks a hint when hints are off", async () => {
    replyWith("x = 3\n[[LINKS: hint]]");
    expect((await ask({ hint: null })).hint).toBeNull();
  });
  it("sends the file again with its question, not with the hint", async () => {
    replyWith("x = 3\n[[LINKS: 1]]");
    await ask({
      hint: null,
      quickFix: "full_answer",
      history: [
        { role: "user", content: "Help with this", attachmentName: "page.jpg" },
        { role: "assistant", content: "Look at the first line." },
      ],
      attachment: { kind: "image", name: "page.jpg", mimeType: "image/jpeg", data: "AAAA" },
    });
    const withFile = sent[0].contents.map(({ parts }) => parts.some((part) => part.inlineData));
    expect(withFile).toEqual([true, false, false]);
  });
});
