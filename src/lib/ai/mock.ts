import "server-only";
import type { EducationLevel } from "@/lib/preferences";
import {
  planSlots,
  readAiMarks,
  readAiMock,
  type MockLength,
  type MockQuestion,
} from "@/lib/mock-exam";
import { parseAiJson, rightAnswer } from "@/lib/quiz";
import { generate, levelPrompt, RefusedError, screened } from "./generate";
import { MOCK_MARK_SCHEMA, MOCK_SCHEMA, mockMarkPrompt, mockPrompt } from "./settings";

export type MockTopic = {
  id: number;
  name: string;
  /** Questions from the learner's quizzes, written by the AI earlier. */
  seen: string[];
};

/** Writes a mock exam. The topic names must have passed the safety check. */
export async function writeMock(
  subject: string,
  topics: MockTopic[],
  length: MockLength,
  level: EducationLevel | null,
): Promise<MockQuestion[]> {
  const slots = planSlots(
    length,
    topics.map(({ id }) => id),
  );
  const nameOf = new Map(topics.map(({ id, name }) => [id, name]));
  const wanted = JSON.stringify({
    subject,
    topics: topics.map(({ name, seen }) => ({ name, seen })),
    questions: slots.map(({ number, topicId, type }) => ({
      number,
      topic: nameOf.get(topicId),
      type,
    })),
  });
  return generate(
    mockPrompt(levelPrompt(level)),
    wanted,
    (text) => readAiMock(parseAiJson(text), slots, length),
    new AbortController().signal,
    MOCK_SCHEMA,
  );
}

export type WrittenAnswer = { number: number; question: MockQuestion; answer: string };
type Marks = Map<number, { correct: boolean; note: string }>;

/**
 * Marks written answers in one go. Answers that the safety check refuses are left out of the
 * result, without stopping the others.
 */
export async function markWritten(
  written: WrittenAnswer[],
  level: EducationLevel | null,
): Promise<Marks> {
  if (written.length === 0) return new Map();
  try {
    return await markTogether(written, level);
  } catch (error) {
    if (!(error instanceof RefusedError)) throw error;
    if (written.length === 1) return new Map();
    // Find the refused ones by halves, so that one of them costs only a few checks.
    const middle = Math.ceil(written.length / 2);
    const halves = await Promise.all([
      markWritten(written.slice(0, middle), level),
      markWritten(written.slice(middle), level),
    ]);
    return new Map(halves.flatMap((marks) => [...marks]));
  }
}

function markTogether(written: WrittenAnswer[], level: EducationLevel | null): Promise<Marks> {
  const data = JSON.stringify(
    written.map(({ number, question, answer }) => ({
      number,
      question: question.question,
      rightAnswer: rightAnswer(question),
      alsoRight: question.type === "short" ? question.accept : [],
      learnerAnswer: answer,
    })),
  );
  const numbers = written.map(({ number }) => number);
  return screened(
    written.map(({ answer }) => answer),
    (cancel) =>
      generate(
        mockMarkPrompt(levelPrompt(level)),
        data,
        (text) => readAiMarks(parseAiJson(text), numbers),
        cancel,
        MOCK_MARK_SCHEMA,
      ),
  );
}
