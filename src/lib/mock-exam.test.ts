import { afterEach, describe, expect, it, vi } from "vitest";
import { markWritten } from "@/lib/ai/mock";
import {
  mockTitle,
  planSlots,
  readAiMarks,
  readAiMock,
  readMock,
  topicResults,
  withoutAnswer,
  type MockQuestion,
  type Slot,
} from "@/lib/mock-exam";
import type { MockMark } from "@/lib/mock-exam";

const item = ({ number, type }: Slot) => ({
  number,
  type,
  question: `Question ${number}?`,
  explanation: "Because.",
  answer: "right",
  choices: type === "choice" ? ["right", "a", "b", "c"] : [],
  accept: [],
});

describe("planning the questions", () => {
  it("shares them out, with the first topics getting more, and written ones last", () => {
    const slots = planSlots(10, [7, 8, 9]);
    const exam = slots.slice(0, 10);
    expect(exam.map(({ type }) => type === "short")).toEqual([
      ...Array(6).fill(false),
      ...Array(4).fill(true),
    ]);
    const count = (id: number) => exam.filter(({ topicId }) => topicId === id).length;
    expect([7, 8, 9].map(count)).toEqual([4, 3, 3]);
    expect(slots).toHaveLength(12);
    expect(planSlots(20, [1])).toHaveLength(24);
  });
});

describe("reading the AI's exam", () => {
  const slots = planSlots(10, [7, 8]);

  it("keeps the exam, without the spare questions", () => {
    const exam = readAiMock({ questions: slots.map(item) }, slots, 10)!;
    expect(exam.map(({ question }) => question)).toEqual(
      slots.slice(0, 10).map(({ number }) => `Question ${number}?`),
    );
    expect(exam[1].topicId).toBe(8);
    expect(readMock(exam)).toEqual(exam);
  });

  it("replaces a bad question by a spare on the same topic", () => {
    const questions = slots.map(item);
    // Two right choices look the same, so nobody could tell which one is meant.
    questions[1].choices = ["right", "right", "b", "c"];
    const exam = readAiMock({ questions }, slots, 10)!;
    expect(exam).toHaveLength(10);
    expect(exam.some(({ question }) => question === "Question 2?")).toBe(false);
    expect(exam.find(({ question }) => question === "Question 12?")?.topicId).toBe(8);
    // Written questions stay at the end.
    const types = exam.map(({ type }) => type);
    expect(types).toEqual(types.toSorted());
  });

  it("does not ask the same twice, and gives up when too much is missing", () => {
    const questions = slots.map(item);
    questions[4].question = "QUESTION  1?";
    const exam = readAiMock({ questions }, slots, 10)!;
    expect(new Set(exam.map(({ question }) => question)).size).toBe(10);
    expect(exam.some(({ question }) => question === "QUESTION  1?")).toBe(false);
    expect(readAiMock({ questions: slots.slice(3).map(item) }, slots, 10)).toBeNull();
    expect(readAiMock({ questions: "none" }, slots, 10)).toBeNull();
    expect(readAiMock(null, slots, 10)).toBeNull();
  });
});

it("never sends the answers with the questions", () => {
  const [first] = readAiMock({ questions: planSlots(10, [1]).map(item) }, planSlots(10, [1]), 10)!;
  expect(Object.keys(withoutAnswer(first)).sort()).toEqual(["choices", "question", "type"]);
});

it("needs a mark with a note for every answer", () => {
  const mark = (number: number) => ({ number, correct: true, note: "Good." });
  expect(readAiMarks({ marks: [mark(7), mark(9)] }, [7, 9])?.size).toBe(2);
  expect(readAiMarks({ marks: [mark(7)] }, [7, 9])).toBeNull();
  expect(readAiMarks({ marks: [{ ...mark(7), note: "" }] }, [7])).toBeNull();
  expect(readAiMarks({ marks: [{ ...mark(7), correct: "yes" }] }, [7])).toBeNull();
});

it("counts each topic by itself, without answers that were not marked", () => {
  const questions = [{ topicId: 1 }, { topicId: 2 }, { topicId: 1 }, { topicId: 1 }];
  const marks = [true, false, null, false].map((correct) => ({ correct }));
  expect(topicResults(questions, [0, null, "x", 2], marks)).toEqual([
    { topicId: 1, score: 1, total: 2, answered: 3 },
    { topicId: 2, score: 0, total: 1, answered: 0 },
  ]);
});

it("names an exam by its topics", () => {
  expect(mockTitle(["Cells"])).toBe("Cells");
  expect(mockTitle(["Cells", "Light"])).toBe("Cells and Light");
  expect(mockTitle(["Cells", "Light", "Sound", "Heat"])).toBe("Cells, Light and 2 more");
});

describe("marking written answers", () => {
  afterEach(() => vi.unstubAllGlobals());
  const question: MockQuestion = {
    type: "short",
    question: "Why?",
    answer: "Because",
    accept: [],
    explanation: "So.",
    topicId: 1,
  };
  const written = ["fine", "RUDE", "also fine"].map((answer, index) => ({
    number: index + 7,
    question,
    answer,
  }));

  it("leaves out a refused answer, and still marks the others", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, { body }: RequestInit) => {
        const sent = String(body);
        const isMarking = sent.includes("You mark the written answers");
        const text = isMarking
          ? JSON.stringify({
              marks: [7, 8, 9].map((number) => ({ number, note: "Good.", correct: true })),
            })
          : sent.includes("RUDE")
            ? '["hate_and_discrimination"]'
            : "[]";
        const reply = { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] };
        return isMarking
          ? new Response(`data: ${JSON.stringify(reply)}\n\n`)
          : Response.json(reply);
      }),
    );
    const marks = await markWritten(written, null);
    const shown: (MockMark["correct"] | undefined)[] = [7, 8, 9].map(
      (number) => marks.get(number)?.correct,
    );
    expect(shown[1]).toBeUndefined();
    expect([shown[0], shown[2]]).toEqual([true, true]);
  });
});
