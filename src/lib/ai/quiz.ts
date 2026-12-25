import "server-only";
import type { EducationLevel } from "@/lib/preferences";
import {
  givenAnswer,
  parseAiJson,
  plainLetters,
  readAiQuiz,
  rightAnswer,
  type Quiz,
  type QuizAnswer,
  type QuizQuestion,
} from "@/lib/quiz";
import type { Attachment } from "@/lib/uploads";
import { screen } from "./answer";
import { generate, generateFromFile, levelPrompt, screened, withTopics } from "./generate";
import { MARK_SCHEMA, markPrompt, QUIZ_SCHEMA, quizPrompt, reviewPrompt } from "./settings";

const MAX_NOTE_LENGTH = 600;
const MAX_REVIEW_LENGTH = 8_000;

/** Writes a quiz about an answer. Screen it if the answer came from a browser. */
export async function writeQuiz(
  answer: string,
  level: EducationLevel | null,
  fromBrowser: boolean,
  /** The learner's topics so far, to use again if one fits. */
  topics: string[] = [],
): Promise<Omit<Quiz, "id">> {
  return screened(fromBrowser ? [answer] : [], (cancel) =>
    generate(
      withTopics(quizPrompt(levelPrompt(level)), topics),
      answer,
      (text) => readAiQuiz(parseAiJson(text)),
      cancel,
      QUIZ_SCHEMA,
    ),
  );
}

/** Writes a quiz about a learner's file. */
export function writeFileQuiz(
  attachment: Attachment,
  level: EducationLevel | null,
  topics: string[],
): Promise<Omit<Quiz, "id">> {
  return generateFromFile(
    withTopics(quizPrompt(levelPrompt(level)), topics),
    attachment,
    (value) => readAiQuiz(value),
    QUIZ_SCHEMA,
  );
}

/** Marks a short answer that did not match word for word. */
export async function markShortAnswer(
  question: QuizQuestion,
  given: string,
  level: EducationLevel | null,
  fromBrowser: boolean,
): Promise<{ correct: boolean; note: string }> {
  const data = JSON.stringify({
    question: question.question,
    rightAnswer: rightAnswer(question),
    alsoRight: question.type === "short" ? question.accept : [],
    learnerAnswer: given,
  });
  return screened([fromBrowser ? data : given], (cancel) =>
    generate(markPrompt(levelPrompt(level)), data, readMark, cancel, MARK_SCHEMA),
  );
}

function readMark(text: string) {
  const value = parseAiJson(text) as { correct?: unknown; note?: unknown } | null;
  const note = typeof value?.note === "string" ? String(plainLetters(value.note)).trim() : "";
  if (typeof value?.correct !== "boolean" || !note || note.length > MAX_NOTE_LENGTH) return null;
  return { correct: value.correct, note };
}

export type Mistake = { question: QuizQuestion; answer: QuizAnswer };

/** Writes "Explain what I got wrong", in Markdown. */
export async function explainMistakes(
  mistakes: Mistake[],
  level: EducationLevel | null,
  fromBrowser: boolean,
): Promise<string> {
  const typed = mistakes.flatMap(({ question, answer }) =>
    question.type === "short" && answer !== null ? [String(answer)] : [],
  );
  // One refused answer should not stop the explanation of the others, so leave it out.
  const hideTyped = !fromBrowser && typed.length > 0 && (await screen(typed)) !== null;
  const data = JSON.stringify(
    mistakes.map(({ question, answer }) => ({
      question: question.question,
      rightAnswer: rightAnswer(question),
      learnerAnswer:
        hideTyped && question.type === "short"
          ? "(no answer)"
          : (givenAnswer(question, answer) ?? "(no answer)"),
    })),
  );
  return screened(fromBrowser ? [data] : [], (cancel) =>
    generate(
      reviewPrompt(levelPrompt(level)),
      data,
      (text) => (text.trim() && text.length <= MAX_REVIEW_LENGTH ? text.trim() : null),
      cancel,
    ),
  );
}
