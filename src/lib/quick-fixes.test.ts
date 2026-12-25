import { describe, expect, it } from "vitest";
import { toChatPreferences } from "@/lib/preferences";
import { answerLabel, canFollow, findQuickFix, hintToWrite, historyUpTo } from "@/lib/quick-fixes";
import { SUMMARY_QUESTION } from "@/lib/upload-rules";

const links = ["https://example.org"];

describe("what can follow an answer", () => {
  it("offers quick fixes after an answer, and hint steps after a hint", () => {
    expect(canFollow("simpler", { hint: null, links })).toBe(true);
    expect(canFollow("full_answer", { hint: null, links })).toBe(false);
    expect(canFollow("next_hint", { hint: 1, links: [] })).toBe(true);
    expect(canFollow("simpler", { hint: 1, links: [] })).toBe(false);
  });
  it("offers nothing after a refusal", () => {
    expect(canFollow("simpler", { links: [] })).toBe(false);
    expect(canFollow("full_answer", { links: [] })).toBe(false);
  });
  it("leaves only the answer after the last hint", () => {
    expect(canFollow("next_hint", { hint: 3, links: [] })).toBe(false);
    expect(canFollow("full_answer", { hint: 3, links: [] })).toBe(true);
  });
});

describe("when to write a hint", () => {
  const question = { content: "Solve 2x = 6" };
  it("only when it is switched on", () => {
    expect(hintToWrite(false, null, question)).toBeNull();
    expect(hintToWrite(true, null, question)).toBe(1);
  });
  it("counts up, and stops for the answer and for quick fixes", () => {
    expect(hintToWrite(true, "next_hint", { content: "", hint: 1 })).toBe(2);
    // Switched off meanwhile: a hint can still be followed.
    expect(hintToWrite(false, "next_hint", { content: "", hint: 2 })).toBe(3);
    expect(hintToWrite(true, "full_answer", { content: "", hint: 1 })).toBeNull();
    expect(hintToWrite(true, "simpler", { content: "" })).toBeNull();
  });
  it("never for an error from the canvas or a summary", () => {
    expect(hintToWrite(true, null, { content: "x", kind: "code_error" })).toBeNull();
    expect(hintToWrite(true, null, { content: `${SUMMARY_QUESTION} notes.pdf` })).toBeNull();
  });
});

it("follows a hint back to its own question, not to one asked in between", () => {
  const message = (id: number, sourceId: number | null = null, hint: number | null = null) => ({
    id,
    role: sourceId ? ("assistant" as const) : ("user" as const),
    sourceId,
    hint,
  });
  const messages = [
    message(1),
    message(2, 1),
    message(3),
    message(4, 3, 1),
    message(5),
    message(6, 5, 1),
    message(7, 4, 2),
    message(8, 7),
  ];
  const ids = (id: number) => historyUpTo(messages, id).map((item) => item.id);
  expect(ids(4)).toEqual([1, 2, 3, 4]);
  expect(ids(7)).toEqual([1, 2, 3, 4, 7]);
  expect(ids(5)).toEqual([1, 2, 3, 4, 5]);
  // An answer keeps everything before it, as for the other quick fixes.
  expect(ids(8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});

it("names hints and answers", () => {
  expect(answerLabel(null, 1)).toBe("Hint 1");
  expect(answerLabel("next_hint", 2)).toBe("Hint 2");
  expect(answerLabel("full_answer", null)).toBe("The answer");
  expect(answerLabel("shorter")).toBe("Shorter");
  expect(answerLabel(null)).toBeNull();
  expect(findQuickFix("other")).toBeUndefined();
});

it("reads the choices for a chat, and trusts only true", () => {
  const chosen = { educationLevel: "primary", learningStyles: [] };
  expect(toChatPreferences({ ...chosen, hintsFirst: true })?.hintsFirst).toBe(true);
  expect(toChatPreferences({ ...chosen, hintsFirst: "yes" })?.hintsFirst).toBe(false);
  expect(toChatPreferences(chosen)?.hintsFirst).toBe(false);
  expect(toChatPreferences({ ...chosen, educationLevel: "king" })).toBeNull();
  expect(toChatPreferences(null)).toBeNull();
});
