import "server-only";
import type { EducationLevel } from "@/lib/preferences";
import { provider, screen } from "./answer";
import { ProviderError, type JsonSchema } from "./provider";
import { firstToAnswer } from "./race";
import { knownTopicsPrompt, LEVEL_PROMPTS, MODELS, SCREEN_WHILE_ANSWERING } from "./settings";

// Whole replies that are checked before anyone sees them, for quizzes and flashcards.

/** Bad output is asked for once more. */
const MAX_BAD_REPLIES = 2;
/** Busy services sometimes stop halfway, so allow for that too. */
const MAX_ATTEMPTS = 3;

/** The text was refused by the safety check. The message is for the learner. */
export class RefusedError extends Error {}

/** Adds the learner's topic names to a prompt that names a topic. */
export const withTopics = (prompt: string, names: string[]) =>
  names.length > 0 ? `${prompt}\n\n${knownTopicsPrompt(names)}` : prompt;

export const levelPrompt = (level: EducationLevel | null) => LEVEL_PROMPTS[level ?? "not_sure"];

/**
 * Checks the texts, then writes. With some providers both start at once to save time, and the
 * result is dropped if the check fails; see SCREEN_WHILE_ANSWERING.
 */
export async function screened<T>(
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
export async function generate<T>(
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
