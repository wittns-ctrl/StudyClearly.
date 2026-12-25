import { rank } from "@/lib/exam-plan";
import type { TopicProgress } from "@/lib/progress";
import {
  isObject,
  readAiQuestion,
  readQuestion,
  readText,
  scoreOf,
  type QuizAnswer,
  type QuizQuestion,
} from "@/lib/quiz";

// The rules of mock exams, shared by the browser and the server. Questions have the form of quiz
// questions, so they are read and marked with the same code; see quiz.ts.

/** `cost` is how many of today's questions a new exam uses. The interface mentions these too. */
export const MOCK_SIZES = [
  { length: 10, minutes: 15, cost: 2, maxTopics: 5 },
  { length: 20, minutes: 30, cost: 4, maxTopics: 10 },
] as const;
export type MockSize = (typeof MOCK_SIZES)[number];
export type MockLength = MockSize["length"];

export const findSize = (length: unknown) => MOCK_SIZES.find((size) => size.length === length);

export type MockQuestion = QuizQuestion & { topicId: number };
/** What the learner's browser gets before the exam is marked: no answers. */
export type OpenQuestion =
  { type: "choice"; question: string; choices: string[] } | { type: "short"; question: string };
/** `byAi` when a model read the answer. Correct is null if it could not be marked. */
export type MockMark = { correct: boolean | null; note: string; byAi: boolean };

/** Written answers come last, and are 4 of every 10. */
const SHORT_SHARE = 0.4;

/** A question to be written. */
export type Slot = { number: number; topicId: number; type: QuizQuestion["type"] };

/**
 * What to ask the AI for: each topic in turn, the first ones once more if it does not come out
 * even. After the exam itself come some spare questions, because now and then one is unusable.
 */
export function planSlots(length: MockLength, topicIds: number[]): Slot[] {
  const spares = length / 5;
  const choices = length * (1 - SHORT_SHARE);
  return Array.from({ length: length + spares }, (_, index) => ({
    number: index + 1,
    topicId: topicIds[index % topicIds.length],
    type:
      index < length
        ? index < choices
          ? ("choice" as const)
          : ("short" as const)
        : index % 2 === 0
          ? ("choice" as const)
          : ("short" as const),
  }));
}

/**
 * Reads the AI's exam. A question that is missing, badly formed, repeated, or in `wrong` is
 * replaced by a spare, on the same topic if there is one. Null if there are not enough.
 */
export function readAiMock(
  value: unknown,
  slots: Slot[],
  length: MockLength,
  random: () => number = Math.random,
): MockQuestion[] | null {
  if (!isObject(value) || !Array.isArray(value.questions)) return null;
  const items: unknown[] = value.questions;
  const asked = new Set<string>();
  const written = slots.map(({ number, topicId, type }): MockQuestion | null => {
    const item = items.find((other) => isObject(other) && other.number === number);
    const question = readAiQuestion(item, random);
    if (question?.type !== type) return null;
    const words = question.question.toLowerCase().replace(/\s+/g, " ");
    if (asked.has(words)) return null;
    asked.add(words);
    return { ...question, topicId };
  });
  return fillGaps(written.slice(0, length), written.slice(length), slots);
}

function fillGaps(
  exam: (MockQuestion | null)[],
  spares: (MockQuestion | null)[],
  slots: Slot[],
): MockQuestion[] | null {
  const left = spares.filter((spare) => spare !== null);
  const full = exam.map((question, index) => {
    if (question) return question;
    const same = left.findIndex(({ topicId }) => topicId === slots[index].topicId);
    return left.splice(Math.max(same, 0), 1)[0] ?? null;
  });
  if (!full.every((question) => question !== null)) return null;
  return [
    ...full.filter(({ type }) => type === "choice"),
    ...full.filter(({ type }) => type === "short"),
  ];
}

/** Reads a stored exam. Null if anything in it is wrong. */
export function readMock(value: unknown): MockQuestion[] | null {
  if (!Array.isArray(value) || !findSize(value.length)) return null;
  const questions = value.map((item) => {
    const question = readQuestion(item);
    const topicId = isObject(item) ? item.topicId : null;
    return question && typeof topicId === "number" ? { ...question, topicId } : null;
  });
  return questions.every((question) => question !== null) ? questions : null;
}

export const withoutAnswer = (question: MockQuestion): OpenQuestion =>
  question.type === "choice"
    ? { type: "choice", question: question.question, choices: question.choices }
    : { type: "short", question: question.question };

const MAX_NOTE_LENGTH = 600;

/** Reads the AI's marks for the given question numbers. Null unless every one is there. */
export function readAiMarks(
  value: unknown,
  numbers: number[],
): Map<number, { correct: boolean; note: string }> | null {
  if (!isObject(value) || !Array.isArray(value.marks)) return null;
  const marks = new Map<number, { correct: boolean; note: string }>();
  for (const mark of value.marks) {
    if (!isObject(mark) || typeof mark.correct !== "boolean") return null;
    const note = readText(mark.note, MAX_NOTE_LENGTH);
    if (!note || typeof mark.number !== "number") return null;
    // Never one that was not asked for, such as an answer that was refused.
    if (numbers.includes(mark.number)) marks.set(mark.number, { correct: mark.correct, note });
  }
  return numbers.every((number) => marks.has(number)) ? marks : null;
}

export type TopicResult = {
  topicId: number;
  score: number;
  /** Without the answers that could not be marked. */
  total: number;
  answered: number;
};

/** The result of each topic, for the progress map. */
export function topicResults(
  questions: Pick<MockQuestion, "topicId">[],
  answers: QuizAnswer[],
  marks: Pick<MockMark, "correct">[],
): TopicResult[] {
  return [...new Set(questions.map(({ topicId }) => topicId))].map((topicId) => {
    const places = questions.flatMap((question, index) =>
      question.topicId === topicId ? [index] : [],
    );
    return {
      topicId,
      ...scoreOf(places.map((index) => marks[index])),
      answered: places.filter((index) => answers[index] !== null).length,
    };
  });
}

/** The topics that need practice most come first. */
export const byNeed = (a: TopicProgress, b: TopicProgress) =>
  rank(a) - rank(b) ||
  (a.quizScore ?? 100) - (b.quizScore ?? 100) ||
  (a.lastStudied ?? "").localeCompare(b.lastStudied ?? "") ||
  a.name.localeCompare(b.name);

/** "Photosynthesis, Cells and 3 more". */
export function mockTitle(topics: string[]): string {
  if (topics.length <= 2) return topics.join(" and ");
  return `${topics.slice(0, 2).join(", ")} and ${topics.length - 2} more`;
}

/** Kind at every score. */
export function mockMessage(score: number, total: number): string {
  if (score === total) return "Excellent! You are ready for this one.";
  if (score >= total * 0.6) return "Good work. You are nearly there.";
  if (score > 0) return "Good start. See below what to practise next.";
  return "This one was hard. See below where to start.";
}

/** "14:05". */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
