import { describe, expect, it } from "vitest";
import {
  markLocally,
  parseAiJson,
  readAiQuiz,
  readAnswers,
  readQuestions,
  rightAnswer,
  type QuizQuestion,
} from "./quiz";

const choice = {
  type: "choice",
  question: "What is $2 + 2$?",
  choices: ["3", "4", "5", "6"],
  answer: "4",
  explanation: "Two and two make four.",
};
const short = {
  type: "short",
  question: "What do plants make?",
  answer: "Glucose",
  accept: ["Sugar"],
  explanation: "Plants make glucose.",
};
const quiz = { topic: "Numbers", questions: [choice, choice, choice, short, short] };

describe("readAiQuiz", () => {
  it("keeps the right answer right, however the choices are shuffled", () => {
    for (const value of [0, 0.3, 0.6, 0.99]) {
      const result = readAiQuiz(quiz, () => value)!;
      expect(result.questions).toHaveLength(5);
      expect(rightAnswer(result.questions[0])).toBe("4");
      expect([...(result.questions[0] as { choices: string[] }).choices].sort()).toEqual(
        choice.choices,
      );
    }
  });

  it.each([
    ["nothing", null],
    ["no topic", { ...quiz, topic: " " }],
    ["too few questions", { ...quiz, questions: quiz.questions.slice(1) }],
    ["only one kind", { ...quiz, questions: Array(5).fill(choice) }],
    [
      "an answer that is not a choice",
      { ...quiz, questions: [{ ...choice, answer: "7" }, choice, choice, short, short] },
    ],
    [
      "repeated choices",
      {
        ...quiz,
        questions: [{ ...choice, choices: ["4", "4", "5", "6"] }, choice, choice, short, short],
      },
    ],
    [
      "three choices",
      {
        ...quiz,
        questions: [{ ...choice, choices: ["3", "4", "5"] }, choice, choice, short, short],
      },
    ],
    [
      "no explanation",
      { ...quiz, questions: [{ ...short, explanation: "" }, choice, choice, choice, short] },
    ],
    [
      "a very long question",
      {
        ...quiz,
        questions: [{ ...short, question: "x".repeat(2000) }, choice, choice, choice, short],
      },
    ],
  ])("refuses %s", (_, value) => expect(readAiQuiz(value)).toBeNull());
});

describe("cleaning the AI's text", () => {
  const read = (question: object) =>
    readAiQuiz({ ...quiz, questions: [question, choice, choice, short, short] })!.questions[0];

  it("puts dollar signs around bare formulas, and keeps the right answer", () => {
    const choices = ["ax^2+bx=0", "\\frac{a}{x}", "$x^3$", "No square here, only x^2"];
    const result = read({ ...choice, choices, answer: "ax^2+bx=0" }) as { choices: string[] };
    expect(result.choices.toSorted()).toEqual(
      ["$ax^2+bx=0$", "$\\frac{a}{x}$", "$x^3$", "No square here, only x^2"].toSorted(),
    );
    expect(rightAnswer(result as QuizQuestion)).toBe("$ax^2+bx=0$");
  });

  it("shows HTML tags as code, and accepts them typed without it", () => {
    const result = read({ ...short, answer: "<p>" });
    expect(rightAnswer(result)).toBe("`<p>`");
    expect(markLocally(result, "<P>")).toBe(true);
  });

  it("writes accents as letters, but leaves code alone", () => {
    const result = read({
      ...short,
      question: "O&ugrave; est l&#39;&eacute;cole ?",
      explanation: "`&eacute;` is HTML.",
    });
    expect(result.question).toBe("Où est l'école ?");
    expect(result.explanation).toBe("`&eacute;` is HTML.");
  });
});

const [stored] = readAiQuiz(quiz, () => 0.99)!.questions;
const words = readAiQuiz(quiz)!.questions[4];

describe("marking", () => {
  it("marks choices", () => {
    const right = (stored as Extract<QuizQuestion, { type: "choice" }>).answer;
    expect(markLocally(stored, right)).toBe(true);
    expect(markLocally(stored, (right + 1) % 4)).toBe(false);
  });

  it("accepts short answers that match, and leaves the rest to the AI", () => {
    expect(markLocally(words, " glucose. ")).toBe(true);
    expect(markLocally(words, "SUGAR")).toBe(true);
    expect(markLocally(words, "a kind of sugar")).toBeNull();
    expect(markLocally(words, "...")).toBeNull();
  });

  it("counts a skipped question as not right", () => {
    expect(markLocally(stored, null)).toBe(false);
    expect(markLocally(words, null)).toBe(false);
  });
});

describe("what a browser sends", () => {
  const questions = readAiQuiz(quiz)!.questions;

  it("survives a round trip", () => {
    expect(readQuestions(JSON.parse(JSON.stringify(questions)))).toEqual(questions);
  });

  it("checks answers against the questions", () => {
    expect(readAnswers([0, 3, null, "sugar", null], questions)).not.toBeNull();
    expect(readAnswers([0, 4, null, "sugar", null], questions)).toBeNull();
    expect(readAnswers(["0", 1, 1, "a", "b"], questions)).toBeNull();
    expect(readAnswers([0, 1, 1, 2, "b"], questions)).toBeNull();
    expect(readAnswers([0, 1, 1, "a".repeat(301), "b"], questions)).toBeNull();
    expect(readAnswers([0, 1], questions)).toBeNull();
  });
});

describe("parseAiJson", () => {
  const read = (inside: string) => (parseAiJson(`{"a":"${inside}"}`) as { a: string } | null)?.a;

  it("repairs LaTeX that was not escaped", () => {
    expect(read(String.raw`$\frac{1}{2} \times \theta \neq \sqrt{x}$`)).toBe(
      String.raw`$\frac{1}{2} \times \theta \neq \sqrt{x}$`,
    );
    expect(read(String.raw`\(x\) \alpha \nu \beta`)).toBe(String.raw`\(x\) \alpha \nu \beta`);
  });

  it("leaves correct JSON alone", () => {
    expect(read(String.raw`$\\frac{1}{2}$ \\times \\\\ next`)).toBe(
      String.raw`$\frac{1}{2}$ \times \\ next`,
    );
    expect(read(String.raw`one\ntwo\tthree \"four\" \u00e9`)).toBe('one\ntwo\tthree "four" é');
    expect(read(String.raw`\nnew line\nnext\ntotal`)).toBe("\nnew line\nnext\ntotal");
  });

  it("reads a fenced block, and refuses what is not JSON", () => {
    expect(parseAiJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseAiJson('{"a":')).toBeNull();
  });
});
