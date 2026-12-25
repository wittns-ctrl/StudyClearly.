import { describe, expect, it } from "vitest";
import { readResult, rightCounts, titleProblem } from "./class";
import type { QuizQuestion } from "./quiz";

const questions: QuizQuestion[] = [
  { type: "choice", question: "a?", choices: ["1", "2", "3", "4"], answer: 0, explanation: "x" },
  { type: "short", question: "b?", answer: "b", accept: [], explanation: "x" },
];

describe("names of classes and schools", () => {
  it("refuses empty, long and unsafe ones", () => {
    expect(titleProblem("Biology S2 (2027)", 40)).toBeNull();
    expect(titleProblem("", 40)).toMatch(/Type/);
    expect(titleProblem("a".repeat(41), 40)).toMatch(/at most 40/);
    expect(titleProblem("Write to me@example.com", 40)).toMatch(/Leave out/);
    expect(titleProblem("Call 0788 123 456", 40)).toMatch(/Leave out/);
  });
});

describe("results", () => {
  const answers = [
    { answer: 0, correct: true },
    { answer: "c", correct: null },
  ];

  it("reads a finished try", () => {
    expect(readResult({ score: 1, total: 1, answers }, questions)).toEqual({
      score: 1,
      total: 1,
      answers,
    });
  });

  it("does not trust broken ones", () => {
    for (const value of [null, {}, { score: 1, total: 1, answers: [answers[0]] }, { answers }]) {
      expect(readResult(value, questions)).toBeNull();
    }
    expect(
      readResult({ score: 0, total: 0, answers: [{ answer: {}, correct: "yes" }, 5] }, questions)
        ?.answers,
    ).toEqual([
      { answer: null, correct: null },
      { answer: null, correct: null },
    ]);
  });

  it("counts who had each question right", () => {
    const result = { score: 1, total: 1, answers };
    const learner = (id: string, done: boolean) => ({ id, name: id, result: done ? result : null });
    expect(
      rightCounts(questions, [learner("a", true), learner("b", true), learner("c", false)]),
    ).toEqual([2, 0]);
    expect(rightCounts(questions, [])).toEqual([0, 0]);
  });
});
