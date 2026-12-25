import { hasContactDetails } from "@/lib/shared-text";
import { isObject, type QuizAnswer, type QuizQuestion } from "@/lib/quiz";

// The rules of classes, shared by the browser and the server. Codes work as in group.ts.

export const MAX_LEARNERS = 60;
/** For a teacher, and for a learner. */
export const MAX_CLASSES = 10;
export const MAX_CLASS_NAME = 40;
export const MAX_SCHOOL = 80;
export const MAX_CLASS_QUIZZES = 100;

/** Why the name of a class or a school cannot be used, or null. The safety check comes after this. */
export function titleProblem(text: string, most: number): string | null {
  if (!text) return "Type a name.";
  if (text.length > most) return `Use at most ${most} letters.`;
  return hasContactDetails(text) ? "Leave out phone numbers, email addresses and links." : null;
}

/** A learner's first try at a quiz. `correct` is null for an answer that could not be marked. */
export type ClassResult = {
  score: number;
  total: number;
  answers: { answer: QuizAnswer; correct: boolean | null }[];
};
export type ClassLearner = { id: string; name: string; result: ClassResult | null };

/** Reads the stored results, which older code may have written. A broken one counts as not done. */
export function readResult(value: unknown, questions: QuizQuestion[]): ClassResult | null {
  if (!isObject(value) || !Array.isArray(value.answers)) return null;
  const { score, total, answers } = value;
  if (typeof score !== "number" || typeof total !== "number") return null;
  if (answers.length !== questions.length) return null;
  return {
    score,
    total,
    answers: answers.map((item: unknown) => {
      const { answer, correct } = isObject(item) ? item : {};
      return {
        answer: typeof answer === "string" || typeof answer === "number" ? answer : null,
        correct: typeof correct === "boolean" ? correct : null,
      };
    }),
  };
}

/** How many learners had each question right, of those who finished. */
export function rightCounts(questions: QuizQuestion[], learners: ClassLearner[]): number[] {
  return questions.map(
    (_, index) => learners.filter(({ result }) => result?.answers[index].correct).length,
  );
}
