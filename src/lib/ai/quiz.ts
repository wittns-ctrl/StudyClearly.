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
import { provider, screen } from "./answer";
import { ProviderError, type JsonSchema } from "./provider";
import { firstToAnswer } from "./race";
import {
  LEVEL_PROMPTS,
  MARK_SCHEMA,
  markPrompt,
  MODELS,
  QUIZ_SCHEMA,
  quizPrompt,
  reviewPrompt,
  SCREEN_WHILE_ANSWERING,
} from "./settings";

/** Bad output is asked for once more. */
const MAX_BAD_REPLIES = 2;
/** Busy services sometimes stop halfway, so allow for that too. */
const MAX_ATTEMPTS = 3;
const MAX_NOTE_LENGTH = 600;
const MAX_REVIEW_LENGTH = 8_000;

/** The text was refused by the safety check. The message is for the learner. */
export class RefusedError extends Error {}

const levelPrompt = (level: EducationLevel | null) => LEVEL_PROMPTS[level ?? "not_sure"];

/** Writes a quiz about an answer. Screen it if the answer came from a browser. */
export async function writeQuiz(
  answer: string,
  level: EducationLevel | null,
  fromBrowser: boolean,
): Promise<Omit<Quiz, "id">> {
  return screened(fromBrowser ? [answer] : [], (cancel) =>
    generate(
      quizPrompt(levelPrompt(level)),
      answer,
      (text) => readAiQuiz(parseAiJson(text)),
      cancel,
      QUIZ_SCHEMA,
    ),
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

/**
 * Checks the texts, then writes. With some providers both start at once to save time, and the
 * result is dropped if the check fails; see SCREEN_WHILE_ANSWERING.
 */
async function screened<T>(
  texts: string[],
  write: (cancel: AbortSignal) => Promise<T>,
): Promise<T> {
  const cancel = new AbortController();
  if (texts.length === 0) return write(cancel.signal);
  const early = SCREEN_WHILE_ANSWERING ? write(cancel.signal) : null;
  // A failure is dealt with below, once the screening has finished.
  early?.catch(() => {});
  try {
    const refusal = await screen(texts);
    if (refusal) throw new RefusedError(refusal);
  } catch (error) {
    cancel.abort();
    throw error;
  }
  return early ?? write(cancel.signal);
}

/** The reply was complete, but not what was asked for. */
class BadReplyError extends ProviderError {}

/** Asks for a whole reply and checks it with `read`, which returns null for bad output. */
async function generate<T>(
  prompt: string,
  content: string,
  read: (text: string) => T | null,
  cancel: AbortSignal,
  schema?: JsonSchema,
): Promise<T> {
  const messages = [
    { role: "system" as const, content: prompt },
    { role: "user" as const, content },
  ];
  let badReplies = 0;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const { firstText, rest } = await firstToAnswer(MODELS.normal, async (model, signal) => {
        cancel.throwIfAborted();
        const stream = provider.streamChat(
          model,
          messages,
          AbortSignal.any([signal, cancel]),
          schema,
        );
        const first = await stream.next();
        cancel.throwIfAborted();
        if (first.done) throw new ProviderError(`${model} returned an empty reply`);
        return { firstText: first.value, rest: stream };
      });
      let text = firstText;
      for await (const more of rest) text += more;
      const result = read(text);
      if (result === null) throw new BadReplyError("The model's reply did not have the right form");
      return result;
    } catch (error) {
      cancel.throwIfAborted();
      if (!(error instanceof ProviderError)) throw error;
      if (error instanceof BadReplyError) badReplies += 1;
      if (badReplies === MAX_BAD_REPLIES || attempt === MAX_ATTEMPTS) throw error;
      console.warn("Asking the AI again:", error.message);
    }
  }
}
