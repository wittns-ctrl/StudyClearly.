import { describe, expect, it } from "vitest";
import {
  CODE_LENGTH,
  CODE_LETTERS,
  itemText,
  readCode,
  readSharedCheck,
  readSharedItem,
  showCode,
} from "./group";
import { hasContactDetails } from "./shared-text";

describe("codes", () => {
  it("accepts the ways that people type them", () => {
    for (const typed of ["ABCD2345", "abcd-2345", " ABCD 2345 "]) {
      expect(readCode(typed)).toBe("ABCD2345");
    }
    expect(readCode(showCode("ABCD2345"))).toBe("ABCD2345");
    expect(CODE_LETTERS).not.toMatch(/[ILO01]/);
    expect(CODE_LENGTH).toBe(8);
  });

  it("refuses anything else", () => {
    for (const typed of ["", "ABCD234", "ABCD23456", "ABCD-234O", null, undefined, {}, ["A"]]) {
      expect(readCode(typed)).toBeNull();
    }
  });
});

const choice = {
  type: "choice",
  question: "What do leaves need?",
  choices: ["Light", "Sand", "Salt", "Iron"],
  answer: 0,
  explanation: "They make sugar with it.",
};
const short = {
  type: "short",
  question: "Which gas do they take in?",
  answer: "Carbon dioxide",
  accept: ["CO2"],
  explanation: "It holds the carbon.",
};

const questions = [choice, choice, choice, short, short];

describe("shared items", () => {
  it("reads quizzes, flashcards and notes", () => {
    expect(readSharedItem("quiz", { questions })).toEqual({
      kind: "quiz",
      content: { questions },
    });
    expect(readSharedItem("cards", { cards: [{ front: " a ", back: "b", extra: 1 }] })).toEqual({
      kind: "cards",
      content: { cards: [{ front: "a", back: "b" }] },
    });
    expect(readSharedItem("note", { text: "Hello" })).toEqual({
      kind: "note",
      content: { text: "Hello" },
    });
  });

  it("refuses broken ones", () => {
    expect(readSharedItem("quiz", { questions: [{ ...choice, choices: [] }] })).toBeNull();
    expect(readSharedItem("quiz", null)).toBeNull();
    expect(readSharedItem("cards", { cards: [] })).toBeNull();
    expect(readSharedItem("cards", { cards: [{ front: "", back: "b" }] })).toBeNull();
    expect(readSharedItem("note", { text: 5 })).toBeNull();
    expect(readSharedItem("photo", { text: "a" })).toBeNull();
  });

  it("lists every word for the safety check", () => {
    const quiz = readSharedItem("quiz", { questions })!;
    const text = itemText("Leaves", quiz);
    for (const words of ["Leaves", ...choice.choices, choice.explanation, short.answer, "CO2"]) {
      expect(text).toContain(words);
    }
    const cards = readSharedItem("cards", {
      cards: [{ front: "Call me", back: "on 0788 123 456" }],
    })!;
    expect(hasContactDetails(itemText("Leaves", cards))).toBe(true);
  });
});

describe("the safety check's reply", () => {
  it("is read strictly", () => {
    expect(readSharedCheck({ problem: "none" })).toEqual({ problem: null });
    expect(readSharedCheck({ problem: "unkind" })?.problem).toMatch(/hurt someone/);
    for (const reply of [{}, null, { problem: "toString" }, { problem: "fine" }, "none"]) {
      expect(readSharedCheck(reply)).toBeNull();
    }
  });
});
